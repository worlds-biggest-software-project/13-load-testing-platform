import { EventEmitter } from 'node:events';

/**
 * Represents a single virtual user that repeatedly executes the test function.
 * Each VU runs its own async iteration loop and isolates errors so that
 * one VU's failure does not affect others.
 */
export class VUInstance extends EventEmitter {
  readonly id: number;
  private iterationFn: () => Promise<void>;
  private running = false;
  private iterationCount = 0;
  private loopPromise: Promise<void> | null = null;

  constructor(id: number, iterationFn: () => Promise<void>) {
    super();
    this.id = id;
    this.iterationFn = iterationFn;
  }

  /**
   * Begins the async iteration loop. The VU will repeatedly call the
   * iteration function until stop() is called.
   */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.loopPromise = this.runLoop();
  }

  /**
   * Signals the VU to stop and waits for the current iteration to complete.
   */
  async stop(): Promise<void> {
    this.running = false;
    if (this.loopPromise) {
      await this.loopPromise;
      this.loopPromise = null;
    }
  }

  /**
   * Returns the number of iterations completed by this VU.
   */
  getIterationCount(): number {
    return this.iterationCount;
  }

  /**
   * Returns whether this VU is currently running.
   */
  isRunning(): boolean {
    return this.running;
  }

  private async runLoop(): Promise<void> {
    while (this.running) {
      try {
        await this.iterationFn();
        this.iterationCount++;
        this.emit('iteration:complete', { vuId: this.id, count: this.iterationCount });
      } catch (error) {
        this.emit('iteration:error', { vuId: this.id, error });
        // Error is isolated — continue to next iteration
      }
    }
  }
}
