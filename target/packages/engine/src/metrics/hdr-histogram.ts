import { build } from 'hdr-histogram-js';
import type Histogram from 'hdr-histogram-js/dist/Histogram';

/**
 * Wrapper around hdr-histogram-js that provides a simplified API
 * for recording and querying latency values in milliseconds.
 */
export class HdrHistogramWrapper {
  private histogram: Histogram;

  constructor() {
    this.histogram = build({
      bitBucketSize: 64,
      autoResize: true,
      lowestDiscernibleValue: 1,
      highestTrackableValue: 3_600_000, // 1 hour in ms
      numberOfSignificantValueDigits: 3,
    });
  }

  /**
   * Record a latency value in milliseconds.
   * Values are rounded to the nearest integer since hdr-histogram works with integer values.
   */
  record(valueMs: number): void {
    const rounded = Math.max(1, Math.round(valueMs));
    this.histogram.recordValue(rounded);
  }

  /**
   * Get the value at a given percentile (e.g. 50, 90, 95, 99).
   */
  getPercentile(p: number): number {
    return this.histogram.getValueAtPercentile(p);
  }

  /**
   * Get the mean of all recorded values.
   */
  getMean(): number {
    return this.histogram.mean;
  }

  /**
   * Get the minimum recorded value.
   * Returns 0 if no values have been recorded.
   */
  getMin(): number {
    if (this.histogram.totalCount === 0) return 0;
    return this.histogram.minNonZeroValue;
  }

  /**
   * Get the maximum recorded value.
   * Returns 0 if no values have been recorded.
   */
  getMax(): number {
    if (this.histogram.totalCount === 0) return 0;
    return this.histogram.maxValue;
  }

  /**
   * Get total number of recorded values.
   */
  getCount(): number {
    return this.histogram.totalCount;
  }

  /**
   * Reset the histogram, clearing all recorded values.
   */
  reset(): void {
    this.histogram.reset();
  }

  /**
   * Clean up resources. Call when done with this histogram.
   */
  destroy(): void {
    this.histogram.destroy();
  }
}
