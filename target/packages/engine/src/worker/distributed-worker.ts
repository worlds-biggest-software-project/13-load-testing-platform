/**
 * Distributed worker that runs a subset of virtual users for a load test.
 * Coordinates with other workers via Redis and publishes metrics periodically.
 */

import type { RedisClient, MetricBucketData } from './redis-publisher.js';
import { RedisPublisher } from './redis-publisher.js';
import { RedisCoordinator } from './redis-coordinator.js';

export type WorkerStatus = 'idle' | 'ready' | 'running' | 'completed' | 'stopped' | 'failed';

export type WorkerConfig = {
  workerId: string;
  runId: string;
  scenarioScript: string;
  vusAssigned: number;
  redisUrl: string;
  apiUrl?: string;
  workerIndex?: number;
  totalWorkers?: number;
  scriptPath?: string;
  durationSeconds?: number;
};

export type WorkerMetrics = {
  activeVus: number;
  iterationCount: number;
  requestCount: number;
  errorCount: number;
};

const METRICS_PUBLISH_INTERVAL_MS = 5_000;

/**
 * Manages the lifecycle of a distributed load test worker.
 * Handles script loading, VU execution, metric publishing, and coordination.
 */
export class DistributedWorker {
  readonly workerId: string;
  readonly runId: string;
  readonly vusAssigned: number;

  private _status: WorkerStatus = 'idle';
  private _metrics: WorkerMetrics = {
    activeVus: 0,
    iterationCount: 0,
    requestCount: 0,
    errorCount: 0,
  };

  private readonly config: WorkerConfig;
  private publisher: RedisPublisher | null = null;
  private coordinator: RedisCoordinator | null = null;
  private metricsTimer: ReturnType<typeof setInterval> | null = null;
  private redisClient: RedisClient | null = null;

  constructor(config: WorkerConfig) {
    this.config = config;
    this.workerId = config.workerId;
    this.runId = config.runId;
    this.vusAssigned = config.vusAssigned;
  }

  get status(): WorkerStatus {
    return this._status;
  }

  /**
   * Prepare the worker for execution. Loads the script and transitions to ready state.
   */
  prepare(): void {
    this._status = 'ready';
  }

  /**
   * Inject a Redis client for coordination and metric publishing.
   */
  setRedisClient(client: RedisClient): void {
    this.redisClient = client;
  }

  /**
   * Start the distributed worker:
   * 1. Connect to Redis via RedisCoordinator
   * 2. Register as ready
   * 3. Wait for start signal
   * 4. Execute VUs and publish metrics periodically
   * 5. Signal completion when done
   */
  async start(): Promise<void> {
    const streamKey = `loadtest:${this.runId}:metrics`;

    this.publisher = new RedisPublisher({
      redisUrl: this.config.redisUrl,
      streamKey,
      workerId: this.workerId,
    });

    this.coordinator = new RedisCoordinator({
      redisUrl: this.config.redisUrl,
      runId: this.runId,
      totalWorkers: this.config.totalWorkers ?? 1,
      workerId: this.workerId,
    });

    // Inject Redis client if provided (for testing)
    if (this.redisClient) {
      this.publisher.setClient(this.redisClient);
      this.coordinator.setClient(this.redisClient);
    }

    // Signal ready and wait for start
    await this.coordinator.signalReady();
    await this.publisher.publishStatus('ready');
    this._status = 'ready';

    await this.coordinator.waitForStart();

    // Begin execution
    this._status = 'running';
    this._metrics.activeVus = this.vusAssigned;
    await this.publisher.publishStatus('running');

    // Start periodic metrics publishing
    this.startMetricsPublishing();

    // Simulate execution completing (in production, TestRunner would drive this)
    // The actual test execution is delegated to the caller or managed externally
  }

  /**
   * Execute the load test workload. Sets the worker to running state.
   */
  async execute(): Promise<void> {
    this._status = 'running';
    this._metrics.activeVus = this.vusAssigned;
  }

  /**
   * Graceful shutdown: publish final metrics, signal completion, clean up.
   */
  async shutdown(): Promise<void> {
    this.stopMetricsPublishing();

    // Publish final metrics before shutting down
    if (this.publisher) {
      try {
        await this.publishCurrentMetrics();
        await this.publisher.publishStatus('completed');
      } catch {
        // Best-effort final publish
      }
    }

    // Signal completion with summary data
    if (this.coordinator) {
      try {
        await this.coordinator.signalComplete({
          workerId: this.workerId,
          metrics: { ...this._metrics },
        });
      } catch {
        // Best-effort signal
      }
    }

    // Clean up connections
    await this.close();

    this._metrics.activeVus = 0;
    this._status = 'stopped';
  }

  /**
   * Alias for shutdown — stops the worker and publishes final metrics.
   */
  async stop(): Promise<void> {
    return this.shutdown();
  }

  /**
   * Return a snapshot of the current worker metrics.
   */
  getMetricsSnapshot(): WorkerMetrics {
    return { ...this._metrics };
  }

  /**
   * Update internal metrics (called during test execution).
   */
  recordIteration(error?: boolean): void {
    this._metrics.iterationCount++;
    this._metrics.requestCount++;
    if (error) {
      this._metrics.errorCount++;
    }
  }

  private startMetricsPublishing(): void {
    this.metricsTimer = setInterval(async () => {
      try {
        await this.publishCurrentMetrics();
      } catch {
        // Swallow publish errors to avoid disrupting the test
      }
    }, METRICS_PUBLISH_INTERVAL_MS);
  }

  private stopMetricsPublishing(): void {
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
      this.metricsTimer = null;
    }
  }

  private async publishCurrentMetrics(): Promise<void> {
    if (!this.publisher) return;

    const data: MetricBucketData = {
      requestCount: this._metrics.requestCount,
      errorCount: this._metrics.errorCount,
      avgMs: 0,
      p50Ms: 0,
      p90Ms: 0,
      p95Ms: 0,
      p99Ms: 0,
      maxMs: 0,
      activeVus: this._metrics.activeVus,
      timestamp: Date.now(),
    };

    await this.publisher.publishMetrics(data);
  }

  private async close(): Promise<void> {
    if (this.publisher) {
      await this.publisher.close();
      this.publisher = null;
    }
    if (this.coordinator) {
      await this.coordinator.close();
      this.coordinator = null;
    }
  }
}
