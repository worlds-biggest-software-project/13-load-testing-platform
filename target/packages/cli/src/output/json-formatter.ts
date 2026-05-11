import type { TestResult, ThresholdEvaluation } from '@loadtest/engine';

/**
 * JSON output shape matching the CLI contract specification.
 */
export type JSONOutput = {
  status: 'passed' | 'failed' | 'error';
  summary: {
    totalRequests: number;
    totalErrors: number;
    errorRate: number;
    rps: number;
    latency: {
      avgMs: number;
      p50Ms: number;
      p90Ms: number;
      p95Ms: number;
      p99Ms: number;
      maxMs: number;
    };
    durationActualSeconds: number;
    peakVus: number;
  };
  thresholds: Array<{
    metric: string;
    aggregation: string;
    operator: string;
    value: number;
    actual: number;
    passed: boolean;
  }>;
  metricBuckets: unknown[];
};

/**
 * Formats a TestResult into the JSON structure defined in the CLI contract.
 */
export function formatJSON(result: TestResult): JSONOutput {
  const { summary, thresholds, status } = result;

  return {
    status,
    summary: {
      totalRequests: summary.total_requests,
      totalErrors: summary.total_errors,
      errorRate: summary.error_rate,
      rps: summary.rps,
      latency: {
        avgMs: summary.avg_ms,
        p50Ms: summary.p50_ms,
        p90Ms: summary.p90_ms,
        p95Ms: summary.p95_ms,
        p99Ms: summary.p99_ms,
        maxMs: summary.max_ms,
      },
      durationActualSeconds: summary.duration_actual_seconds,
      peakVus: summary.peak_vus,
    },
    thresholds: thresholds.map((t: ThresholdEvaluation) => ({
      metric: t.metric,
      aggregation: t.aggregation,
      operator: t.operator,
      value: t.value,
      actual: t.actual,
      passed: t.passed,
    })),
    metricBuckets: [], // Populated when full metric collection is implemented
  };
}

/**
 * Serializes the result to a JSON string.
 */
export function formatJSONString(result: TestResult): string {
  return JSON.stringify(formatJSON(result), null, 2);
}
