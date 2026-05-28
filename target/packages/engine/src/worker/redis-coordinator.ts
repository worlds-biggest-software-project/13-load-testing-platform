/**
 * Coordinates distributed workers for a load test run via Redis pub/sub.
 * Uses the RedisClient interface from redis-publisher to avoid hard ioredis dependency.
 */

import type { RedisClient } from './redis-publisher.js';

export type CoordinatorConfig = {
  redisUrl: string;
  runId: string;
  totalWorkers: number;
  workerId: string;
};

/**
 * Manages cross-worker coordination through Redis channels.
 * Workers subscribe to a control channel and publish status updates.
 */
export class RedisCoordinator {
  private readonly runId: string;
  private readonly totalWorkers: number;
  private readonly workerId: string;
  private readonly redisUrl: string;
  private client: RedisClient | null = null;
  private readonly controlChannel: string;
  private readonly statusChannel: string;

  constructor(config: CoordinatorConfig) {
    this.redisUrl = config.redisUrl;
    this.runId = config.runId;
    this.totalWorkers = config.totalWorkers;
    this.workerId = config.workerId;
    this.controlChannel = `loadtest:${config.runId}:control`;
    this.statusChannel = `loadtest:${config.runId}:status`;
  }

  /**
   * Set the Redis client instance. Allows injection for testing.
   */
  setClient(client: RedisClient): void {
    this.client = client;
  }

  /**
   * Subscribe to the control channel and wait until a "start" message is received.
   * Resolves once the orchestrator broadcasts the start signal.
   */
  async waitForStart(): Promise<void> {
    if (!this.client) {
      throw new Error('RedisCoordinator: client not connected');
    }

    return new Promise<void>((resolve) => {
      this.client!.subscribe(this.controlChannel, (message: string) => {
        try {
          const parsed = JSON.parse(message);
          if (parsed.command === 'start') {
            resolve();
          }
        } catch {
          // If the message is a plain string
          if (message === 'start') {
            resolve();
          }
        }
      });
    });
  }

  /**
   * Publish that this worker is ready to begin the test.
   */
  async signalReady(): Promise<void> {
    if (!this.client) {
      throw new Error('RedisCoordinator: client not connected');
    }

    const message = JSON.stringify({
      workerId: this.workerId,
      status: 'ready',
      timestamp: Date.now(),
    });

    await this.client.publish(this.statusChannel, message);
  }

  /**
   * Publish that this worker has completed the test with summary data.
   */
  async signalComplete(summary: unknown): Promise<void> {
    if (!this.client) {
      throw new Error('RedisCoordinator: client not connected');
    }

    const message = JSON.stringify({
      workerId: this.workerId,
      status: 'completed',
      summary,
      timestamp: Date.now(),
    });

    await this.client.publish(this.statusChannel, message);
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
