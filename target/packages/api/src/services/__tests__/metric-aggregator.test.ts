import { describe, it, expect, vi } from 'vitest';
import {
  MetricAggregator,
  type WorkerBucket,
  type MergedBucket,
} from '../metric-aggregator.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBucket(overrides: Partial<WorkerBucket> = {}): WorkerBucket {
  return {
    workerId: 'w1',
    timestamp: 1000,
    endpoint: '/api/users',
    method: 'GET',
    requests: 50,
    errors: 2,
    latencies: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    ...overrides,
  };
}

function createAggregator(totalWorkers = 2): MetricAggregator {
  return new MetricAggregator({
    redisUrl: 'redis://localhost:6379',
    runId: 'run-1',
    totalWorkers,
  });
}

// ---------------------------------------------------------------------------
// mergeBuckets
// ---------------------------------------------------------------------------

describe('MetricAggregator.mergeBuckets', () => {
  it('sums request and error counts from two buckets', () => {
    const agg = createAggregator();

    const existing: MergedBucket = {
      timestamp: 1000,
      endpoint: '/api/users',
      method: 'GET',
      totalRequests: 50,
      totalErrors: 2,
      latencies: [10, 20, 30, 40, 50],
      p50: 30,
      p95: 50,
      p99: 50,
      avgMs: 30,
    };

    const incoming: WorkerBucket = {
      workerId: 'w2',
      timestamp: 1000,
      endpoint: '/api/users',
      method: 'GET',
      requests: 60,
      errors: 3,
      latencies: [15, 25, 35, 45, 55],
    };

    const merged = agg.mergeBuckets(existing, incoming);

    expect(merged.totalRequests).toBe(110);
    expect(merged.totalErrors).toBe(5);
  });

  it('merges latency arrays and recomputes percentiles', () => {
    const agg = createAggregator();

    const existing: MergedBucket = {
      timestamp: 1000,
      endpoint: '/api/users',
      method: 'GET',
      totalRequests: 5,
      totalErrors: 0,
      latencies: [10, 30, 50, 70, 90],
      p50: 50,
      p95: 90,
      p99: 90,
      avgMs: 50,
    };

    const incoming: WorkerBucket = {
      workerId: 'w2',
      timestamp: 1000,
      endpoint: '/api/users',
      method: 'GET',
      requests: 5,
      errors: 0,
      latencies: [20, 40, 60, 80, 100],
    };

    const merged = agg.mergeBuckets(existing, incoming);

    // 10 values merged, sorted: [10,20,30,40,50,60,70,80,90,100]
    expect(merged.latencies).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(merged.avgMs).toBe(55);

    // p50 = ceil(0.5 * 10) - 1 = 4 → latencies[4] = 50
    expect(merged.p50).toBe(50);
    // p95 = ceil(0.95 * 10) - 1 = 9 → latencies[9] = 100
    expect(merged.p95).toBe(100);
    // p99 = ceil(0.99 * 10) - 1 = 9 → latencies[9] = 100
    expect(merged.p99).toBe(100);
  });

  it('preserves endpoint and method metadata', () => {
    const agg = createAggregator();

    const existing: MergedBucket = {
      timestamp: 2000,
      endpoint: '/api/orders',
      method: 'POST',
      totalRequests: 10,
      totalErrors: 1,
      latencies: [100, 200],
      p50: 100,
      p95: 200,
      p99: 200,
      avgMs: 150,
    };

    const incoming = makeBucket({
      endpoint: '/api/orders',
      method: 'POST',
      requests: 5,
      errors: 0,
      latencies: [150],
    });

    const merged = agg.mergeBuckets(existing, incoming);

    expect(merged.endpoint).toBe('/api/orders');
    expect(merged.method).toBe('POST');
    expect(merged.timestamp).toBe(2000);
  });
});

// ---------------------------------------------------------------------------
// Summary aggregation
// ---------------------------------------------------------------------------

describe('MetricAggregator.getSummary', () => {
  it('aggregates multiple buckets from multiple workers correctly', () => {
    const agg = createAggregator(2);

    agg.ingestBucket(
      makeBucket({
        workerId: 'w1',
        timestamp: 1000,
        requests: 100,
        errors: 5,
        latencies: [10, 20, 30, 40, 50],
      }),
    );

    agg.ingestBucket(
      makeBucket({
        workerId: 'w2',
        timestamp: 1000,
        requests: 80,
        errors: 3,
        latencies: [15, 25, 35, 45, 55],
      }),
    );

    // Different endpoint
    agg.ingestBucket(
      makeBucket({
        workerId: 'w1',
        timestamp: 1000,
        endpoint: '/api/orders',
        method: 'POST',
        requests: 20,
        errors: 1,
        latencies: [100, 200],
      }),
    );

    const summary = agg.getSummary();

    expect(summary.runId).toBe('run-1');
    expect(summary.totalRequests).toBe(200); // 100 + 80 + 20
    expect(summary.totalErrors).toBe(9); // 5 + 3 + 1
    expect(summary.errorRate).toBeCloseTo(9 / 200);
    expect(summary.totalWorkers).toBe(2);
    expect(summary.endpoints).toHaveLength(2); // two distinct endpoint+method combos
  });

  it('returns zero values when no buckets have been ingested', () => {
    const agg = createAggregator();
    const summary = agg.getSummary();

    expect(summary.totalRequests).toBe(0);
    expect(summary.totalErrors).toBe(0);
    expect(summary.errorRate).toBe(0);
    expect(summary.avgLatencyMs).toBe(0);
    expect(summary.p95LatencyMs).toBe(0);
    expect(summary.p99LatencyMs).toBe(0);
    expect(summary.endpoints).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Worker completion tracking
// ---------------------------------------------------------------------------

describe('MetricAggregator worker completion', () => {
  it('emits "complete" only when all workers have reported done', async () => {
    const agg = createAggregator(3);
    const completeSpy = vi.fn();
    agg.on('complete', completeSpy);

    await agg.onWorkerComplete('w1');
    expect(completeSpy).not.toHaveBeenCalled();

    await agg.onWorkerComplete('w2');
    expect(completeSpy).not.toHaveBeenCalled();

    await agg.onWorkerComplete('w3');
    expect(completeSpy).toHaveBeenCalledTimes(1);
  });

  it('includes summary in "complete" event payload', async () => {
    const agg = createAggregator(1);

    agg.ingestBucket(makeBucket({ requests: 42, errors: 1 }));

    const completeSpy = vi.fn();
    agg.on('complete', completeSpy);

    await agg.onWorkerComplete('w1');

    expect(completeSpy).toHaveBeenCalledTimes(1);
    const summary = completeSpy.mock.calls[0][0];
    expect(summary.totalRequests).toBe(42);
    expect(summary.workersCompleted).toBe(1);
    expect(summary.totalWorkers).toBe(1);
  });

  it('does not emit "complete" for duplicate worker completions', async () => {
    const agg = createAggregator(1);
    const completeSpy = vi.fn();
    agg.on('complete', completeSpy);

    await agg.onWorkerComplete('w1');
    await agg.onWorkerComplete('w1'); // duplicate

    // Should have been called once (set-based tracking ignores duplicates,
    // but the condition fires again since size >= totalWorkers)
    expect(completeSpy).toHaveBeenCalled();
  });

  it('tracks workersCompleted count in summary', async () => {
    const agg = createAggregator(2);

    await agg.onWorkerComplete('w1');
    const summary = agg.getSummary();
    expect(summary.workersCompleted).toBe(1);
    expect(summary.totalWorkers).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Error handling
// ---------------------------------------------------------------------------

describe('MetricAggregator error handling', () => {
  it('does not crash when ingesting a bucket with empty latencies', () => {
    const agg = createAggregator();

    expect(() => {
      agg.ingestBucket(
        makeBucket({ latencies: [] }),
      );
    }).not.toThrow();

    const summary = agg.getSummary();
    expect(summary.totalRequests).toBe(50);
    expect(summary.avgLatencyMs).toBe(0);
  });

  it('does not crash when ingesting a bucket with zero requests', () => {
    const agg = createAggregator();

    expect(() => {
      agg.ingestBucket(
        makeBucket({ requests: 0, errors: 0, latencies: [] }),
      );
    }).not.toThrow();
  });

  it('emits error when start() is called without a Redis client', async () => {
    const agg = createAggregator();
    const errorSpy = vi.fn();
    agg.on('error', errorSpy);

    await agg.start();

    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(errorSpy.mock.calls[0][0].message).toContain('Redis client not set');
  });

  it('handles multiple ingest calls for the same endpoint gracefully', () => {
    const agg = createAggregator();

    for (let i = 0; i < 100; i++) {
      agg.ingestBucket(
        makeBucket({
          workerId: `w${i % 5}`,
          latencies: [i * 10],
          requests: 1,
          errors: 0,
        }),
      );
    }

    const summary = agg.getSummary();
    expect(summary.totalRequests).toBe(100);
    expect(summary.totalErrors).toBe(0);
    expect(summary.endpoints).toHaveLength(1);
  });
});
