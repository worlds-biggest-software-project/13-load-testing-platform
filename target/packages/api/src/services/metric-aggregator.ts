import { EventEmitter } from 'node:events';

// ---------------------------------------------------------------------------
// Redis client interface (type-only — no hard ioredis dependency)
// ---------------------------------------------------------------------------

export type RedisStreamEntry = { id: string; fields: Record<string, string> };

export type AggregatorRedisClient = {
  xread(stream: string, lastId: string, count: number): Promise<RedisStreamEntry[]>;
  subscribe(channel: string, callback: (message: string) => void): Promise<void>;
  quit(): Promise<void>;
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type WorkerBucket = {
  workerId: string;
  timestamp: number;
  endpoint: string;
  method: string;
  requests: number;
  errors: number;
  latencies: number[];
};

export type MergedBucket = {
  timestamp: number;
  endpoint: string;
  method: string;
  totalRequests: number;
  totalErrors: number;
  latencies: number[];
  p50: number;
  p95: number;
  p99: number;
  avgMs: number;
};

export type AggregatedSummary = {
  runId: string;
  totalRequests: number;
  totalErrors: number;
  errorRate: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  endpoints: MergedBucket[];
  workersCompleted: number;
  totalWorkers: number;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Compute the value at a given percentile from a **sorted** array of numbers.
 * Uses nearest-rank method.
 */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

// ---------------------------------------------------------------------------
// MetricAggregator
// ---------------------------------------------------------------------------

export type MetricAggregatorConfig = {
  redisUrl: string;
  runId: string;
  totalWorkers: number;
};

export class MetricAggregator extends EventEmitter {
  private readonly runId: string;
  private readonly totalWorkers: number;
  private readonly redisUrl: string;

  /** key = `${timestamp}:${method}:${endpoint}` */
  private mergedBuckets = new Map<string, MergedBucket>();
  private completedWorkers = new Set<string>();

  private redis: AggregatorRedisClient | null = null;
  private running = false;
  private lastStreamId = '0-0';

  constructor(config: MetricAggregatorConfig) {
    super();
    this.runId = config.runId;
    this.totalWorkers = config.totalWorkers;
    this.redisUrl = config.redisUrl;
  }

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  /**
   * Start consuming the Redis Stream `loadtest:{runId}:metrics`.
   * The caller must inject the redis client by calling `setRedisClient`
   * before starting, or the aggregator will emit an 'error' event.
   */
  async start(): Promise<void> {
    if (!this.redis) {
      this.emit('error', new Error('Redis client not set — call setRedisClient() before start()'));
      return;
    }

    this.running = true;
    const streamKey = `loadtest:${this.runId}:metrics`;

    // Subscribe to worker-complete notifications
    const completeChannel = `loadtest:${this.runId}:worker-complete`;
    await this.redis.subscribe(completeChannel, (message: string) => {
      try {
        const data = JSON.parse(message) as { workerId: string };
        this.onWorkerComplete(data.workerId);
      } catch {
        // Ignore malformed messages
      }
    });

    // Poll the stream
    this.consumeLoop(streamKey).catch((err: unknown) => {
      this.emit('error', err);
    });
  }

  /**
   * Inject the Redis client (allows tests to provide a mock).
   */
  setRedisClient(client: AggregatorRedisClient): void {
    this.redis = client;
  }

  /**
   * Stop consuming and close the Redis connection.
   */
  async stop(): Promise<void> {
    this.running = false;
    if (this.redis) {
      await this.redis.quit();
      this.redis = null;
    }
  }

  /**
   * Merge an incoming worker bucket into the aggregated state.
   */
  mergeBuckets(existing: MergedBucket, incoming: WorkerBucket): MergedBucket {
    const totalRequests = existing.totalRequests + incoming.requests;
    const totalErrors = existing.totalErrors + incoming.errors;

    // Merge latency arrays and sort for percentile calculation
    const latencies = [...existing.latencies, ...incoming.latencies].sort(
      (a, b) => a - b,
    );

    return {
      timestamp: existing.timestamp,
      endpoint: existing.endpoint,
      method: existing.method,
      totalRequests,
      totalErrors,
      latencies,
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      avgMs: average(latencies),
    };
  }

  /**
   * Track worker completion. When all workers are done, emit 'complete'.
   */
  async onWorkerComplete(workerId: string): Promise<void> {
    this.completedWorkers.add(workerId);

    if (this.completedWorkers.size >= this.totalWorkers) {
      this.running = false;
      this.emit('complete', this.getSummary());
    }
  }

  /**
   * Return the current aggregated summary.
   */
  getSummary(): AggregatedSummary {
    const endpoints = Array.from(this.mergedBuckets.values());

    const totalRequests = endpoints.reduce((s, b) => s + b.totalRequests, 0);
    const totalErrors = endpoints.reduce((s, b) => s + b.totalErrors, 0);

    // Combine all latencies across all endpoints for global percentiles
    const allLatencies = endpoints
      .flatMap((b) => b.latencies)
      .sort((a, b) => a - b);

    return {
      runId: this.runId,
      totalRequests,
      totalErrors,
      errorRate: totalRequests > 0 ? totalErrors / totalRequests : 0,
      avgLatencyMs: average(allLatencies),
      p95LatencyMs: percentile(allLatencies, 95),
      p99LatencyMs: percentile(allLatencies, 99),
      endpoints,
      workersCompleted: this.completedWorkers.size,
      totalWorkers: this.totalWorkers,
    };
  }

  // -----------------------------------------------------------------------
  // Ingest a single worker bucket
  // -----------------------------------------------------------------------

  ingestBucket(bucket: WorkerBucket): void {
    const key = `${bucket.timestamp}:${bucket.method}:${bucket.endpoint}`;
    const existing = this.mergedBuckets.get(key);

    if (existing) {
      const merged = this.mergeBuckets(existing, bucket);
      this.mergedBuckets.set(key, merged);
      this.emit('bucket', merged);
    } else {
      const sorted = [...bucket.latencies].sort((a, b) => a - b);
      const fresh: MergedBucket = {
        timestamp: bucket.timestamp,
        endpoint: bucket.endpoint,
        method: bucket.method,
        totalRequests: bucket.requests,
        totalErrors: bucket.errors,
        latencies: sorted,
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        p99: percentile(sorted, 99),
        avgMs: average(sorted),
      };
      this.mergedBuckets.set(key, fresh);
      this.emit('bucket', fresh);
    }
  }

  // -----------------------------------------------------------------------
  // Private
  // -----------------------------------------------------------------------

  private async consumeLoop(streamKey: string): Promise<void> {
    while (this.running && this.redis) {
      try {
        const entries = await this.redis.xread(streamKey, this.lastStreamId, 100);

        for (const entry of entries) {
          this.lastStreamId = entry.id;

          try {
            const bucket = this.parseStreamEntry(entry.fields);
            if (bucket) {
              this.ingestBucket(bucket);
            }
          } catch {
            // Skip malformed entries
          }
        }
      } catch (err: unknown) {
        if (this.running) {
          this.emit('error', err);
        }
        break;
      }
    }
  }

  private parseStreamEntry(fields: Record<string, string>): WorkerBucket | null {
    const workerId = fields['workerId'];
    const timestamp = Number(fields['timestamp']);
    const endpoint = fields['endpoint'];
    const method = fields['method'];
    const requests = Number(fields['requests']);
    const errors = Number(fields['errors']);

    if (!workerId || !endpoint || !method || isNaN(timestamp) || isNaN(requests)) {
      return null;
    }

    let latencies: number[] = [];
    if (fields['latencies']) {
      try {
        latencies = JSON.parse(fields['latencies']) as number[];
      } catch {
        latencies = [];
      }
    }

    return { workerId, timestamp, endpoint, method, requests, errors: isNaN(errors) ? 0 : errors, latencies };
  }
}
