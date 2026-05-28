/**
 * Redis publisher for streaming worker metrics and status updates.
 * Uses a RedisClient interface to avoid hard dependency on ioredis.
 */

export type RedisClient = {
  xadd(stream: string, id: string, ...fields: string[]): Promise<string>;
  publish(channel: string, message: string): Promise<number>;
  subscribe(channel: string, callback: (message: string) => void): Promise<void>;
  quit(): Promise<void>;
};

export type RedisPublisherConfig = {
  redisUrl: string;
  streamKey: string;
  workerId: string;
};

export type MetricBucketData = {
  requestCount: number;
  errorCount: number;
  avgMs: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  activeVus: number;
  timestamp: number;
};

/**
 * Publishes worker metrics to a Redis Stream and status updates to pub/sub channels.
 */
export class RedisPublisher {
  private readonly streamKey: string;
  private readonly workerId: string;
  private client: RedisClient | null = null;
  private readonly redisUrl: string;

  constructor(config: RedisPublisherConfig) {
    this.redisUrl = config.redisUrl;
    this.streamKey = config.streamKey;
    this.workerId = config.workerId;
  }

  /**
   * Set the Redis client instance. Allows injection for testing.
   */
  setClient(client: RedisClient): void {
    this.client = client;
  }

  /**
   * Publish a metrics snapshot to the Redis Stream via XADD.
   */
  async publishMetrics(metrics: MetricBucketData): Promise<void> {
    if (!this.client) {
      throw new Error('RedisPublisher: client not connected');
    }

    await this.client.xadd(
      this.streamKey,
      '*',
      'workerId', this.workerId,
      'requestCount', String(metrics.requestCount),
      'errorCount', String(metrics.errorCount),
      'avgMs', String(metrics.avgMs),
      'p50Ms', String(metrics.p50Ms),
      'p90Ms', String(metrics.p90Ms),
      'p95Ms', String(metrics.p95Ms),
      'p99Ms', String(metrics.p99Ms),
      'maxMs', String(metrics.maxMs),
      'activeVus', String(metrics.activeVus),
      'timestamp', String(metrics.timestamp),
    );
  }

  /**
   * Publish a worker status update to the status channel.
   */
  async publishStatus(status: 'ready' | 'running' | 'completed' | 'failed'): Promise<void> {
    if (!this.client) {
      throw new Error('RedisPublisher: client not connected');
    }

    const channel = `${this.streamKey}:status`;
    const message = JSON.stringify({
      workerId: this.workerId,
      status,
      timestamp: Date.now(),
    });

    await this.client.publish(channel, message);
  }

  /**
   * Close the Redis connection and clean up resources.
   */
  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }
}
