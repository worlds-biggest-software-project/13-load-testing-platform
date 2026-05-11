import { EventEmitter } from 'node:events';
import type { Stage } from '@loadtest/core';
import { VUInstance } from './vu-instance.js';

const TICK_INTERVAL_MS = 100;
const STOP_TIMEOUT_MS = 10_000;

/**
 * Manages spawning and draining virtual users based on stage definitions.
 * Uses linear interpolation between stages for smooth ramp-up/down.
 */
export class VUManager extends EventEmitter {
  private stages: Stage[];
  private vus: Map<number, VUInstance> = new Map();
  private nextVuId = 1;
  private iterationFn: (() => Promise<void>) | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private startTime = 0;
  private totalIterations = 0;
  private running = false;
  private resolveRun: (() => void) | null = null;

  constructor(stages: Stage[]) {
    super();
    this.stages = stages;
  }

  /**
   * Begins the execution loop. Resolves when all stages have completed.
   */
  async start(iterationFn: () => Promise<void>): Promise<void> {
    this.iterationFn = iterationFn;
    this.running = true;
    this.startTime = Date.now();

    return new Promise<void>((resolve) => {
      this.resolveRun = resolve;
      this.tickTimer = setInterval(() => this.tick(), TICK_INTERVAL_MS);
      // Fire immediately on start
      this.tick();
    });
  }

  /**
   * Gracefully stops all VUs, waiting for active iterations to complete
   * (with timeout).
   */
  async stop(): Promise<void> {
    this.running = false;
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }

    // Stop all VUs concurrently with a timeout
    const stopPromises = Array.from(this.vus.values()).map((vu) => vu.stop());
    await Promise.race([
      Promise.all(stopPromises),
      new Promise<void>((resolve) => setTimeout(resolve, STOP_TIMEOUT_MS)),
    ]);

    // Collect final iteration counts
    this.collectIterationCounts();

    // Clean up remaining VUs
    for (const [id, vu] of this.vus) {
      this.emit('vu:stop', { vuId: id });
      vu.removeAllListeners();
    }
    this.vus.clear();

    if (this.resolveRun) {
      this.resolveRun();
      this.resolveRun = null;
    }
  }

  /**
   * Returns the current number of active VUs.
   */
  getActiveVUs(): number {
    return this.vus.size;
  }

  /**
   * Returns the total number of completed iterations across all VUs.
   */
  getIterationCount(): number {
    // Sum current VU counts plus any already-collected counts from drained VUs
    let count = this.totalIterations;
    for (const vu of this.vus.values()) {
      count += vu.getIterationCount();
    }
    return count;
  }

  /**
   * Compute the interpolated VU target at a given elapsed time (in seconds).
   */
  getTargetVUs(elapsedSeconds: number): number {
    let stageStartTime = 0;
    let prevTarget = 0;

    for (let i = 0; i < this.stages.length; i++) {
      const stage = this.stages[i];
      const stageEndTime = stageStartTime + stage.duration;

      if (elapsedSeconds <= stageEndTime) {
        // We're in this stage — linearly interpolate
        const stageElapsed = elapsedSeconds - stageStartTime;
        const stageDuration = stage.duration;
        if (stageDuration === 0) return stage.target;
        const progress = stageElapsed / stageDuration;
        return Math.round(prevTarget + (stage.target - prevTarget) * progress);
      }

      prevTarget = stage.target;
      stageStartTime = stageEndTime;
    }

    // Past all stages — return 0 (stages are done)
    return 0;
  }

  private currentStageIndex = -1;

  private tick(): void {
    if (!this.running || !this.iterationFn) return;

    const elapsedMs = Date.now() - this.startTime;
    const elapsedSeconds = elapsedMs / 1000;
    const totalDuration = this.stages.reduce((sum, s) => sum + s.duration, 0);

    // Determine current stage index and emit stage:change if needed
    let stageStartTime = 0;
    for (let i = 0; i < this.stages.length; i++) {
      const stageEndTime = stageStartTime + this.stages[i].duration;
      if (elapsedSeconds < stageEndTime || i === this.stages.length - 1) {
        if (i !== this.currentStageIndex) {
          this.currentStageIndex = i;
          this.emit('stage:change', { stageIndex: i, stage: this.stages[i] });
        }
        break;
      }
      stageStartTime = stageEndTime;
    }

    // Check if all stages are done
    if (elapsedSeconds >= totalDuration) {
      this.stop();
      return;
    }

    const target = this.getTargetVUs(elapsedSeconds);
    const current = this.vus.size;

    if (target > current) {
      // Spawn new VUs
      for (let i = 0; i < target - current; i++) {
        this.spawnVU();
      }
    } else if (target < current) {
      // Drain excess VUs
      this.drainVUs(current - target);
    }
  }

  private spawnVU(): void {
    if (!this.iterationFn) return;
    const id = this.nextVuId++;
    const vu = new VUInstance(id, this.iterationFn);
    vu.on('iteration:error', (data) => {
      this.emit('vu:error', data);
    });
    this.vus.set(id, vu);
    vu.start();
    this.emit('vu:start', { vuId: id });
  }

  private drainVUs(count: number): void {
    const ids = Array.from(this.vus.keys()).slice(0, count);
    for (const id of ids) {
      const vu = this.vus.get(id);
      if (vu) {
        this.totalIterations += vu.getIterationCount();
        vu.stop();
        vu.removeAllListeners();
        this.vus.delete(id);
        this.emit('vu:stop', { vuId: id });
      }
    }
  }

  private collectIterationCounts(): void {
    for (const vu of this.vus.values()) {
      this.totalIterations += vu.getIterationCount();
    }
  }
}
