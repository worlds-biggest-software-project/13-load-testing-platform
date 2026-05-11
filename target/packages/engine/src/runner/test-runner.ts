import type { Stage, SummaryMetrics } from '@loadtest/core';
import { VUManager } from './vu-manager.js';
import { evaluate, type ThresholdEvaluation } from './threshold-evaluator.js';
import { loadScript } from './script-sandbox.js';

/**
 * Configuration for the TestRunner.
 */
export type TestRunnerConfig = {
  script: string;
  stages: Stage[];
  thresholds?: Record<string, string[]>;
  env?: Record<string, string>;
};

/**
 * The result of a completed test run.
 */
export type TestResult = {
  status: 'passed' | 'failed' | 'error';
  summary: SummaryMetrics;
  thresholds: ThresholdEvaluation[];
  startedAt: Date;
  completedAt: Date;
  error?: string;
};

/**
 * Progress callback data emitted periodically during a test run.
 */
export type ProgressData = {
  activeVUs: number;
  iterationCount: number;
  elapsedSeconds: number;
};

/**
 * Orchestrates VUManager + threshold evaluation for a complete test run.
 */
export class TestRunner {
  private config: TestRunnerConfig;
  private vuManager: VUManager | null = null;
  private startedAt: Date | null = null;
  private aborted = false;
  private progressCallbacks: Array<(data: ProgressData) => void> = [];
  private progressTimer: ReturnType<typeof setInterval> | null = null;

  // Lightweight in-memory metric tracking for the runner
  private requestCount = 0;
  private errorCount = 0;
  private latencies: number[] = [];
  private peakVUs = 0;

  constructor(config: TestRunnerConfig) {
    this.config = config;
  }

  /**
   * Main execution method.
   */
  async run(): Promise<TestResult> {
    this.startedAt = new Date();

    try {
      // 1. Load script via sandbox
      const { options, iterationFn } = await loadScript(this.config.script);

      // Merge script options with config (config takes precedence)
      const stages = this.config.stages.length > 0
        ? this.config.stages
        : options.stages ?? [{ duration: 10, target: 1 }];
      const thresholds = this.config.thresholds ?? options.thresholds ?? {};

      // 2. Set environment variables if specified
      if (this.config.env) {
        for (const [key, value] of Object.entries(this.config.env)) {
          process.env[key] = value;
        }
      }

      // 3. Create VUManager with stages
      this.vuManager = new VUManager(stages);

      // Track peak VUs
      this.vuManager.on('vu:start', () => {
        const active = this.vuManager!.getActiveVUs();
        if (active > this.peakVUs) this.peakVUs = active;
      });

      // Wrap the iteration function to track metrics
      const wrappedIterationFn = async () => {
        const start = performance.now();
        try {
          await iterationFn();
          const duration = performance.now() - start;
          this.requestCount++;
          this.latencies.push(duration);
        } catch (error) {
          const duration = performance.now() - start;
          this.requestCount++;
          this.errorCount++;
          this.latencies.push(duration);
          throw error; // Re-throw so VUInstance can emit the error
        }
      };

      // 4. Start progress reporting
      this.startProgressReporting();

      // 5. Run until all stages complete or abort
      await this.vuManager.start(wrappedIterationFn);

      // 6. Build summary metrics
      const completedAt = new Date();
      const summary = this.buildSummary(completedAt);

      // 7. Evaluate thresholds
      const thresholdResults = Object.keys(thresholds).length > 0
        ? evaluate(thresholds, summary)
        : [];

      const allThresholdsPassed = thresholdResults.every((t) => t.passed);

      this.stopProgressReporting();

      return {
        status: allThresholdsPassed ? 'passed' : 'failed',
        summary,
        thresholds: thresholdResults,
        startedAt: this.startedAt,
        completedAt,
      };
    } catch (error) {
      this.stopProgressReporting();
      const completedAt = new Date();
      return {
        status: 'error',
        summary: this.buildSummary(completedAt),
        thresholds: [],
        startedAt: this.startedAt,
        completedAt,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Stops the test early. Sets status to stopping then completed.
   */
  async abort(): Promise<void> {
    this.aborted = true;
    if (this.vuManager) {
      await this.vuManager.stop();
    }
    this.stopProgressReporting();
  }

  /**
   * Register a callback for periodic progress updates.
   */
  onProgress(callback: (data: ProgressData) => void): void {
    this.progressCallbacks.push(callback);
  }

  private startProgressReporting(): void {
    this.progressTimer = setInterval(() => {
      if (!this.vuManager || !this.startedAt) return;
      const data: ProgressData = {
        activeVUs: this.vuManager.getActiveVUs(),
        iterationCount: this.vuManager.getIterationCount(),
        elapsedSeconds: (Date.now() - this.startedAt.getTime()) / 1000,
      };
      for (const cb of this.progressCallbacks) {
        cb(data);
      }
    }, 1000);
  }

  private stopProgressReporting(): void {
    if (this.progressTimer) {
      clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private buildSummary(completedAt: Date): SummaryMetrics {
    const durationSeconds = this.startedAt
      ? (completedAt.getTime() - this.startedAt.getTime()) / 1000
      : 0;

    if (this.latencies.length === 0) {
      return {
        total_requests: 0,
        total_errors: 0,
        error_rate: 0,
        rps: 0,
        avg_ms: 0,
        p50_ms: 0,
        p90_ms: 0,
        p95_ms: 0,
        p99_ms: 0,
        max_ms: 0,
        duration_actual_seconds: durationSeconds,
        peak_vus: this.peakVUs,
      };
    }

    // Sort latencies for percentile calculation
    const sorted = [...this.latencies].sort((a, b) => a - b);
    const len = sorted.length;

    const percentile = (p: number): number => {
      const index = Math.ceil((p / 100) * len) - 1;
      return sorted[Math.max(0, index)];
    };

    const sum = sorted.reduce((a, b) => a + b, 0);

    return {
      total_requests: this.requestCount,
      total_errors: this.errorCount,
      error_rate: this.requestCount > 0 ? this.errorCount / this.requestCount : 0,
      rps: durationSeconds > 0 ? this.requestCount / durationSeconds : 0,
      avg_ms: sum / len,
      p50_ms: percentile(50),
      p90_ms: percentile(90),
      p95_ms: percentile(95),
      p99_ms: percentile(99),
      max_ms: sorted[len - 1],
      duration_actual_seconds: durationSeconds,
      peak_vus: this.peakVUs,
    };
  }
}
