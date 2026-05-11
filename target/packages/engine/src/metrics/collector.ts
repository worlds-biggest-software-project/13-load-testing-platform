import type { MetricBucket } from '@loadtest/core';
import type { SummaryMetrics } from '@loadtest/core';
import { HdrHistogramWrapper } from './hdr-histogram.js';

type BucketState = {
  key: string;
  method: string;
  urlPattern: string;
  bucketStartMs: number;
  histogram: HdrHistogramWrapper;
  requestCount: number;
  errorCount: number;
  statusCodes: Map<number, number>;
  activeVus: number;
};

/**
 * Manages a collection of per-endpoint metric buckets.
 * Buckets are time-windowed and keyed by method:urlPattern:bucketStartMs.
 */
export class MetricCollector {
  private readonly bucketSeconds: number;
  private readonly buckets: Map<string, BucketState> = new Map();
  private readonly globalHistogram: HdrHistogramWrapper = new HdrHistogramWrapper();
  private currentActiveVus = 0;
  private peakVus = 0;
  private totalRequests = 0;
  private totalErrors = 0;
  private startTimeMs: number | null = null;

  constructor(bucketSeconds = 10) {
    this.bucketSeconds = bucketSeconds;
  }

  /**
   * Record a single request metric.
   */
  record(
    method: string,
    urlPattern: string,
    statusCode: number,
    responseTimeMs: number,
  ): void {
    const now = Date.now();
    if (this.startTimeMs === null) {
      this.startTimeMs = now;
    }

    const bucketStartMs = this.getBucketStart(now);
    const key = `${method}:${urlPattern}:${bucketStartMs}`;

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        method,
        urlPattern,
        bucketStartMs,
        histogram: new HdrHistogramWrapper(),
        requestCount: 0,
        errorCount: 0,
        statusCodes: new Map(),
        activeVus: this.currentActiveVus,
      };
      this.buckets.set(key, bucket);
    }

    bucket.histogram.record(responseTimeMs);
    bucket.requestCount++;
    bucket.activeVus = this.currentActiveVus;

    const count = bucket.statusCodes.get(statusCode) ?? 0;
    bucket.statusCodes.set(statusCode, count + 1);

    // Track global metrics
    this.globalHistogram.record(responseTimeMs);
    this.totalRequests++;
  }

  /**
   * Record an error for a given method + URL pattern.
   */
  recordError(method: string, urlPattern: string): void {
    const now = Date.now();
    if (this.startTimeMs === null) {
      this.startTimeMs = now;
    }

    const bucketStartMs = this.getBucketStart(now);
    const key = `${method}:${urlPattern}:${bucketStartMs}`;

    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        method,
        urlPattern,
        bucketStartMs,
        histogram: new HdrHistogramWrapper(),
        requestCount: 0,
        errorCount: 0,
        statusCodes: new Map(),
        activeVus: this.currentActiveVus,
      };
      this.buckets.set(key, bucket);
    }

    bucket.errorCount++;
    bucket.activeVus = this.currentActiveVus;
    this.totalErrors++;
  }

  /**
   * Set the current active virtual user count.
   */
  setActiveVus(count: number): void {
    this.currentActiveVus = count;
    if (count > this.peakVus) {
      this.peakVus = count;
    }
  }

  /**
   * Return all completed buckets (i.e. whose time window has elapsed) and remove them.
   * The current (incomplete) bucket is retained.
   */
  flush(): MetricBucket[] {
    const now = Date.now();
    const currentBucketStart = this.getBucketStart(now);
    const completed: MetricBucket[] = [];

    for (const [key, bucket] of this.buckets) {
      if (bucket.bucketStartMs < currentBucketStart) {
        completed.push(this.bucketStateToMetricBucket(bucket));
        bucket.histogram.destroy();
        this.buckets.delete(key);
      }
    }

    // Sort by bucket start time
    completed.sort((a, b) => a.bucket_start.localeCompare(b.bucket_start));
    return completed;
  }

  /**
   * Compute aggregate summary across all recorded data.
   */
  getSummary(): SummaryMetrics {
    const now = Date.now();
    const durationSeconds =
      this.startTimeMs !== null
        ? Math.max(1, (now - this.startTimeMs) / 1000)
        : 0;

    const totalCount = this.globalHistogram.getCount();

    return {
      total_requests: this.totalRequests,
      total_errors: this.totalErrors,
      error_rate:
        this.totalRequests > 0 ? this.totalErrors / this.totalRequests : 0,
      rps: durationSeconds > 0 ? this.totalRequests / durationSeconds : 0,
      avg_ms: totalCount > 0 ? this.globalHistogram.getMean() : 0,
      p50_ms: totalCount > 0 ? this.globalHistogram.getPercentile(50) : 0,
      p90_ms: totalCount > 0 ? this.globalHistogram.getPercentile(90) : 0,
      p95_ms: totalCount > 0 ? this.globalHistogram.getPercentile(95) : 0,
      p99_ms: totalCount > 0 ? this.globalHistogram.getPercentile(99) : 0,
      max_ms: totalCount > 0 ? this.globalHistogram.getMax() : 0,
      duration_actual_seconds: durationSeconds,
      peak_vus: this.peakVus,
    };
  }

  /**
   * Destroy all histograms and clean up resources.
   */
  destroy(): void {
    for (const bucket of this.buckets.values()) {
      bucket.histogram.destroy();
    }
    this.buckets.clear();
    this.globalHistogram.destroy();
  }

  private getBucketStart(timestampMs: number): number {
    const bucketMs = this.bucketSeconds * 1000;
    return Math.floor(timestampMs / bucketMs) * bucketMs;
  }

  private bucketStateToMetricBucket(state: BucketState): MetricBucket {
    const count = state.histogram.getCount();
    return {
      id: state.key,
      test_run_id: '',
      bucket_start: new Date(state.bucketStartMs).toISOString(),
      bucket_seconds: this.bucketSeconds,
      method: state.method,
      url_pattern: state.urlPattern,
      protocol: 'http',
      request_count: state.requestCount,
      error_count: state.errorCount,
      avg_ms: count > 0 ? state.histogram.getMean() : undefined,
      p50_ms: count > 0 ? state.histogram.getPercentile(50) : undefined,
      p90_ms: count > 0 ? state.histogram.getPercentile(90) : undefined,
      p95_ms: count > 0 ? state.histogram.getPercentile(95) : undefined,
      p99_ms: count > 0 ? state.histogram.getPercentile(99) : undefined,
      min_ms: count > 0 ? state.histogram.getMin() : undefined,
      max_ms: count > 0 ? state.histogram.getMax() : undefined,
      active_vus: state.activeVus,
      created_at: new Date().toISOString(),
    };
  }
}
