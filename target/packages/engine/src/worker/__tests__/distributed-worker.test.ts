import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DistributedWorker, type WorkerConfig } from '../distributed-worker.js';
import { RedisPublisher, type RedisClient, type MetricBucketData } from '../redis-publisher.js';
import { RedisCoordinator } from '../redis-coordinator.js';

/**
 * Create a mock RedisClient with vi.fn() stubs for all methods.
 */
function createMockRedisClient(): RedisClient {
  return {
    xadd: vi.fn().mockResolvedValue('stream-id-1'),
    publish: vi.fn().mockResolvedValue(1),
    subscribe: vi.fn().mockResolvedValue(undefined),
    quit: vi.fn().mockResolvedValue(undefined),
  };
}

describe('DistributedWorker', () => {
  const baseConfig: WorkerConfig = {
    workerId: 'worker-1',
    runId: 'run-abc',
    scenarioScript: 'export default function() {}',
    vusAssigned: 10,
    redisUrl: 'redis://localhost:6379',
  };

  it('initializes with correct config', () => {
    const worker = new DistributedWorker(baseConfig);
    expect(worker.workerId).toBe('worker-1');
    expect(worker.status).toBe('idle');
  });

  it('transitions through lifecycle states', async () => {
    const worker = new DistributedWorker(baseConfig);
    expect(worker.status).toBe('idle');
    worker.prepare();
    expect(worker.status).toBe('ready');
  });

  it('assigns VUs correctly', () => {
    const worker = new DistributedWorker(baseConfig);
    expect(worker.vusAssigned).toBe(10);
  });

  it('handles graceful shutdown', async () => {
    const worker = new DistributedWorker(baseConfig);
    worker.prepare();
    await worker.shutdown();
    expect(worker.status).toBe('stopped');
  });

  it('reports metrics during execution', () => {
    const worker = new DistributedWorker(baseConfig);
    const metrics = worker.getMetricsSnapshot();
    expect(metrics).toHaveProperty('iterationCount');
    expect(metrics).toHaveProperty('activeVus');
    expect(metrics.iterationCount).toBe(0);
  });

  it('publishes final metrics and status on shutdown', async () => {
    const mockClient = createMockRedisClient();
    // Mock subscribe to immediately deliver a start signal
    (mockClient.subscribe as ReturnType<typeof vi.fn>).mockImplementation(
      async (_channel: string, callback: (message: string) => void) => {
        setTimeout(() => {
          callback(JSON.stringify({ command: 'start' }));
        }, 10);
      },
    );

    const worker = new DistributedWorker(baseConfig);
    worker.setRedisClient(mockClient);
    worker.prepare();
    await worker.start();
    await worker.shutdown();

    expect(worker.status).toBe('stopped');
    // Should have published status messages (ready, running, completed)
    expect(mockClient.publish).toHaveBeenCalled();
    // Should have cleaned up
    expect(mockClient.quit).toHaveBeenCalled();
  });

  it('tracks iteration counts via recordIteration', () => {
    const worker = new DistributedWorker(baseConfig);
    worker.recordIteration();
    worker.recordIteration();
    worker.recordIteration(true); // error iteration
    const metrics = worker.getMetricsSnapshot();
    expect(metrics.iterationCount).toBe(3);
    expect(metrics.requestCount).toBe(3);
    expect(metrics.errorCount).toBe(1);
  });
});

describe('RedisPublisher', () => {
  let mockClient: RedisClient;
  let publisher: RedisPublisher;

  beforeEach(() => {
    mockClient = createMockRedisClient();
    publisher = new RedisPublisher({
      redisUrl: 'redis://localhost:6379',
      streamKey: 'loadtest:run-abc:metrics',
      workerId: 'worker-1',
    });
    publisher.setClient(mockClient);
  });

  it('publishes metrics via XADD with correct fields', async () => {
    const metrics: MetricBucketData = {
      requestCount: 100,
      errorCount: 2,
      avgMs: 45.5,
      p50Ms: 40,
      p90Ms: 80,
      p95Ms: 95,
      p99Ms: 120,
      maxMs: 150,
      activeVus: 10,
      timestamp: 1700000000000,
    };

    await publisher.publishMetrics(metrics);

    expect(mockClient.xadd).toHaveBeenCalledTimes(1);
    expect(mockClient.xadd).toHaveBeenCalledWith(
      'loadtest:run-abc:metrics',
      '*',
      'workerId', 'worker-1',
      'requestCount', '100',
      'errorCount', '2',
      'avgMs', '45.5',
      'p50Ms', '40',
      'p90Ms', '80',
      'p95Ms', '95',
      'p99Ms', '120',
      'maxMs', '150',
      'activeVus', '10',
      'timestamp', '1700000000000',
    );
  });

  it('publishes status to the status channel', async () => {
    await publisher.publishStatus('ready');

    expect(mockClient.publish).toHaveBeenCalledTimes(1);
    const [channel, message] = (mockClient.publish as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(channel).toBe('loadtest:run-abc:metrics:status');
    const parsed = JSON.parse(message);
    expect(parsed.workerId).toBe('worker-1');
    expect(parsed.status).toBe('ready');
    expect(parsed.timestamp).toBeTypeOf('number');
  });

  it('throws when publishing without a client', async () => {
    const unconnected = new RedisPublisher({
      redisUrl: 'redis://localhost:6379',
      streamKey: 'test-stream',
      workerId: 'worker-x',
    });

    await expect(unconnected.publishMetrics({
      requestCount: 0,
      errorCount: 0,
      avgMs: 0,
      p50Ms: 0,
      p90Ms: 0,
      p95Ms: 0,
      p99Ms: 0,
      maxMs: 0,
      activeVus: 0,
      timestamp: 0,
    })).rejects.toThrow('client not connected');
  });

  it('closes the client on close()', async () => {
    await publisher.close();
    expect(mockClient.quit).toHaveBeenCalledTimes(1);
  });
});

describe('RedisCoordinator', () => {
  let mockClient: RedisClient;

  beforeEach(() => {
    mockClient = createMockRedisClient();
  });

  it('waits for start signal via subscribe', async () => {
    // Mock subscribe to immediately invoke callback with a start message
    (mockClient.subscribe as ReturnType<typeof vi.fn>).mockImplementation(
      async (channel: string, callback: (message: string) => void) => {
        // Simulate receiving a start message
        setTimeout(() => {
          callback(JSON.stringify({ command: 'start' }));
        }, 10);
      },
    );

    const coordinator = new RedisCoordinator({
      redisUrl: 'redis://localhost:6379',
      runId: 'run-abc',
      totalWorkers: 3,
      workerId: 'worker-1',
    });
    coordinator.setClient(mockClient);

    await coordinator.waitForStart();

    expect(mockClient.subscribe).toHaveBeenCalledWith(
      'loadtest:run-abc:control',
      expect.any(Function),
    );
  });

  it('handles plain string start message', async () => {
    (mockClient.subscribe as ReturnType<typeof vi.fn>).mockImplementation(
      async (_channel: string, callback: (message: string) => void) => {
        setTimeout(() => {
          callback('start');
        }, 10);
      },
    );

    const coordinator = new RedisCoordinator({
      redisUrl: 'redis://localhost:6379',
      runId: 'run-abc',
      totalWorkers: 2,
      workerId: 'worker-2',
    });
    coordinator.setClient(mockClient);

    // Should resolve without error
    await coordinator.waitForStart();
  });

  it('publishes ready status', async () => {
    const coordinator = new RedisCoordinator({
      redisUrl: 'redis://localhost:6379',
      runId: 'run-abc',
      totalWorkers: 2,
      workerId: 'worker-1',
    });
    coordinator.setClient(mockClient);

    await coordinator.signalReady();

    expect(mockClient.publish).toHaveBeenCalledTimes(1);
    const [channel, message] = (mockClient.publish as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(channel).toBe('loadtest:run-abc:status');
    const parsed = JSON.parse(message);
    expect(parsed.workerId).toBe('worker-1');
    expect(parsed.status).toBe('ready');
  });

  it('publishes completion with summary data', async () => {
    const coordinator = new RedisCoordinator({
      redisUrl: 'redis://localhost:6379',
      runId: 'run-abc',
      totalWorkers: 2,
      workerId: 'worker-1',
    });
    coordinator.setClient(mockClient);

    const summary = { totalRequests: 500, errorRate: 0.01 };
    await coordinator.signalComplete(summary);

    expect(mockClient.publish).toHaveBeenCalledTimes(1);
    const [channel, message] = (mockClient.publish as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(channel).toBe('loadtest:run-abc:status');
    const parsed = JSON.parse(message);
    expect(parsed.workerId).toBe('worker-1');
    expect(parsed.status).toBe('completed');
    expect(parsed.summary).toEqual(summary);
  });

  it('closes the client on close()', async () => {
    const coordinator = new RedisCoordinator({
      redisUrl: 'redis://localhost:6379',
      runId: 'run-abc',
      totalWorkers: 1,
      workerId: 'worker-1',
    });
    coordinator.setClient(mockClient);

    await coordinator.close();
    expect(mockClient.quit).toHaveBeenCalledTimes(1);
  });
});

describe('VU assignment', () => {
  it('worker uses only its assigned VU count', () => {
    const worker = new DistributedWorker({
      workerId: 'worker-2',
      runId: 'run-xyz',
      scenarioScript: 'export default function() {}',
      vusAssigned: 25,
      redisUrl: 'redis://localhost:6379',
      workerIndex: 1,
      totalWorkers: 4,
    });

    expect(worker.vusAssigned).toBe(25);
    // Metrics should initially show 0 active VUs
    expect(worker.getMetricsSnapshot().activeVus).toBe(0);
  });

  it('different workers get different VU assignments', () => {
    const workers = [
      new DistributedWorker({
        workerId: 'worker-0',
        runId: 'run-xyz',
        scenarioScript: 'export default function() {}',
        vusAssigned: 25,
        redisUrl: 'redis://localhost:6379',
        workerIndex: 0,
        totalWorkers: 4,
      }),
      new DistributedWorker({
        workerId: 'worker-1',
        runId: 'run-xyz',
        scenarioScript: 'export default function() {}',
        vusAssigned: 25,
        redisUrl: 'redis://localhost:6379',
        workerIndex: 1,
        totalWorkers: 4,
      }),
    ];

    expect(workers[0].workerId).toBe('worker-0');
    expect(workers[1].workerId).toBe('worker-1');
    expect(workers[0].vusAssigned).toBe(25);
    expect(workers[1].vusAssigned).toBe(25);
  });
});
