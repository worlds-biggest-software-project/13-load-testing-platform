import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MetricCollector } from '../collector.js';
import { HdrHistogramWrapper } from '../hdr-histogram.js';

describe('HdrHistogramWrapper', () => {
  let histogram: HdrHistogramWrapper;

  beforeEach(() => {
    histogram = new HdrHistogramWrapper();
  });

  afterEach(() => {
    histogram.destroy();
  });

  it('should record values and return correct count', () => {
    histogram.record(10);
    histogram.record(20);
    histogram.record(30);
    expect(histogram.getCount()).toBe(3);
  });

  it('should return correct min and max', () => {
    histogram.record(10);
    histogram.record(50);
    histogram.record(100);
    expect(histogram.getMin()).toBe(10);
    expect(histogram.getMax()).toBe(100);
  });

  it('should return 0 for min/max when empty', () => {
    expect(histogram.getMin()).toBe(0);
    expect(histogram.getMax()).toBe(0);
  });

  it('should reset correctly', () => {
    histogram.record(10);
    histogram.record(20);
    histogram.reset();
    expect(histogram.getCount()).toBe(0);
    expect(histogram.getMin()).toBe(0);
    expect(histogram.getMax()).toBe(0);
  });
});

describe('MetricCollector - percentile accuracy (T053)', () => {
  let collector: MetricCollector;

  beforeEach(() => {
    collector = new MetricCollector(10);
  });

  afterEach(() => {
    collector.destroy();
  });

  it('should compute percentiles within 1% of expected for uniform distribution', () => {
    // Record 1000 samples from 1 to 1000
    for (let i = 1; i <= 1000; i++) {
      collector.record('GET', '/api/test', 200, i);
    }

    const summary = collector.getSummary();

    // For a uniform distribution from 1 to 1000:
    // p50 should be ~500, p90 ~900, p95 ~950, p99 ~990
    expect(summary.p50_ms).toBeGreaterThanOrEqual(500 * 0.99);
    expect(summary.p50_ms).toBeLessThanOrEqual(500 * 1.01);

    expect(summary.p90_ms).toBeGreaterThanOrEqual(900 * 0.99);
    expect(summary.p90_ms).toBeLessThanOrEqual(900 * 1.01);

    expect(summary.p95_ms).toBeGreaterThanOrEqual(950 * 0.99);
    expect(summary.p95_ms).toBeLessThanOrEqual(950 * 1.01);

    expect(summary.p99_ms).toBeGreaterThanOrEqual(990 * 0.99);
    expect(summary.p99_ms).toBeLessThanOrEqual(990 * 1.01);
  });
});

describe('MetricCollector - bucket aggregation (T054)', () => {
  let collector: MetricCollector;

  beforeEach(() => {
    collector = new MetricCollector(10);
  });

  afterEach(() => {
    collector.destroy();
  });

  it('should produce 2 complete + 1 partial bucket over 25 seconds', () => {
    // We mock Date.now() to control bucket boundaries
    const baseTime = 1_000_000_000_000; // a round number

    // Align base to a 10-second boundary
    const alignedBase = Math.floor(baseTime / 10000) * 10000;

    let mockNow = alignedBase + 1000; // 1 second into first bucket
    vi.spyOn(Date, 'now').mockImplementation(() => mockNow);

    // Record in first bucket (0-10s window)
    for (let i = 0; i < 5; i++) {
      collector.record('GET', '/api/items', 200, 100);
      mockNow += 1000; // advance 1 second each
    }
    // mockNow is now at alignedBase + 6000

    // Advance to second bucket (10-20s window)
    mockNow = alignedBase + 11000;
    for (let i = 0; i < 5; i++) {
      collector.record('GET', '/api/items', 200, 200);
      mockNow += 1000;
    }
    // mockNow is now at alignedBase + 16000

    // Advance to third bucket (20-30s window) -- this is the partial one
    mockNow = alignedBase + 21000;
    for (let i = 0; i < 3; i++) {
      collector.record('GET', '/api/items', 200, 300);
      mockNow += 1000;
    }
    // mockNow is now at alignedBase + 24000

    // Flush at 25 seconds: bucket 1 (0-10s) and bucket 2 (10-20s) are complete
    // Bucket 3 (20-30s) is still in progress
    mockNow = alignedBase + 25000;
    const flushed = collector.flush();

    expect(flushed.length).toBe(2); // 2 complete buckets

    // Verify first bucket
    expect(flushed[0].request_count).toBe(5);
    // Verify second bucket
    expect(flushed[1].request_count).toBe(5);

    // The partial bucket should still be retained
    // If we advance past the third bucket and flush again, we get it
    mockNow = alignedBase + 31000;
    const flushed2 = collector.flush();
    expect(flushed2.length).toBe(1);
    expect(flushed2[0].request_count).toBe(3);

    vi.restoreAllMocks();
  });
});

describe('MetricCollector - endpoint separation (T055)', () => {
  let collector: MetricCollector;

  beforeEach(() => {
    collector = new MetricCollector(10);
  });

  afterEach(() => {
    collector.destroy();
  });

  it('should produce separate bucket entries for different method+url combos', () => {
    const baseTime = 1_000_000_000_000;
    const alignedBase = Math.floor(baseTime / 10000) * 10000;
    let mockNow = alignedBase + 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => mockNow);

    // Record requests to different endpoints in the same time bucket
    collector.record('GET', '/api/users', 200, 50);
    collector.record('POST', '/api/users', 201, 100);
    collector.record('GET', '/api/items', 200, 75);
    collector.record('GET', '/api/users', 200, 60);
    collector.record('POST', '/api/users', 201, 110);

    // Move past this bucket to flush
    mockNow = alignedBase + 11000;
    const flushed = collector.flush();

    // Should have 3 separate entries:
    // GET:/api/users, POST:/api/users, GET:/api/items
    expect(flushed.length).toBe(3);

    const getUsers = flushed.find(
      (b) => b.method === 'GET' && b.url_pattern === '/api/users',
    );
    const postUsers = flushed.find(
      (b) => b.method === 'POST' && b.url_pattern === '/api/users',
    );
    const getItems = flushed.find(
      (b) => b.method === 'GET' && b.url_pattern === '/api/items',
    );

    expect(getUsers).toBeDefined();
    expect(getUsers!.request_count).toBe(2);

    expect(postUsers).toBeDefined();
    expect(postUsers!.request_count).toBe(2);

    expect(getItems).toBeDefined();
    expect(getItems!.request_count).toBe(1);

    vi.restoreAllMocks();
  });
});

describe('MetricCollector - getSummary()', () => {
  let collector: MetricCollector;

  beforeEach(() => {
    collector = new MetricCollector(10);
  });

  afterEach(() => {
    collector.destroy();
  });

  it('should return correct aggregate summary', () => {
    const baseTime = 1_000_000_000_000;
    let mockNow = baseTime;
    vi.spyOn(Date, 'now').mockImplementation(() => mockNow);

    // Record 10 requests
    for (let i = 0; i < 10; i++) {
      collector.record('GET', '/api/test', 200, 100);
    }

    // Record 2 errors
    collector.recordError('GET', '/api/test');
    collector.recordError('GET', '/api/test');

    mockNow = baseTime + 5000; // 5 seconds elapsed

    const summary = collector.getSummary();

    expect(summary.total_requests).toBe(10);
    expect(summary.total_errors).toBe(2);
    expect(summary.error_rate).toBeCloseTo(0.2, 2);
    expect(summary.rps).toBeCloseTo(2, 0); // 10 requests / 5 seconds
    expect(summary.avg_ms).toBeGreaterThan(0);
    expect(summary.p50_ms).toBeGreaterThan(0);
    expect(summary.max_ms).toBeGreaterThan(0);
    expect(summary.duration_actual_seconds).toBeCloseTo(5, 0);

    vi.restoreAllMocks();
  });

  it('should return zeros when no data is recorded', () => {
    const summary = collector.getSummary();
    expect(summary.total_requests).toBe(0);
    expect(summary.total_errors).toBe(0);
    expect(summary.error_rate).toBe(0);
    expect(summary.avg_ms).toBe(0);
    expect(summary.p50_ms).toBe(0);
  });
});

describe('MetricCollector - setActiveVus()', () => {
  let collector: MetricCollector;

  beforeEach(() => {
    collector = new MetricCollector(10);
  });

  afterEach(() => {
    collector.destroy();
  });

  it('should capture active VUs in bucket snapshots', () => {
    const baseTime = 1_000_000_000_000;
    const alignedBase = Math.floor(baseTime / 10000) * 10000;
    let mockNow = alignedBase + 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => mockNow);

    collector.setActiveVus(10);
    collector.record('GET', '/api/test', 200, 50);

    collector.setActiveVus(20);
    collector.record('GET', '/api/test', 200, 60);

    // Advance past the bucket
    mockNow = alignedBase + 11000;
    const flushed = collector.flush();

    expect(flushed.length).toBe(1);
    // The last VU count set before flush should be captured
    expect(flushed[0].active_vus).toBe(20);

    vi.restoreAllMocks();
  });

  it('should track peak VUs in summary', () => {
    collector.setActiveVus(10);
    collector.setActiveVus(50);
    collector.setActiveVus(30);

    const summary = collector.getSummary();
    expect(summary.peak_vus).toBe(50);
  });
});
