import type { SummaryMetrics } from '@loadtest/core';

/**
 * A parsed threshold specification.
 */
export type ParsedThreshold = {
  metric: string;
  aggregation: string;
  operator: string;
  value: number;
};

/**
 * Result of evaluating a single threshold against actual metrics.
 */
export type ThresholdEvaluation = {
  metric: string;
  aggregation: string;
  operator: string;
  value: number;
  actual: number;
  passed: boolean;
};

// Maps aggregation names to SummaryMetrics keys
const AGGREGATION_MAP: Record<string, keyof SummaryMetrics> = {
  'avg': 'avg_ms',
  'p50': 'p50_ms',
  'p90': 'p90_ms',
  'p95': 'p95_ms',
  'p99': 'p99_ms',
  'max': 'max_ms',
  'count': 'total_requests',
  'rate': 'error_rate',
};

/**
 * Parses a threshold specification string.
 *
 * Supported formats:
 *   "http_req_duration{p(95)}<500"
 *   "http_req_duration{avg}<200"
 *   "http_errors{rate}<0.1"
 *   "http_req_duration{p(95)}<=500"
 *   "http_req_duration{count}>100"
 */
export function parseThreshold(spec: string): ParsedThreshold {
  // Match: metric_name{aggregation}operator value
  // Aggregation can be: p(50), p(90), p(95), p(99), avg, max, rate, count
  const match = spec.match(
    /^([a-zA-Z_][a-zA-Z0-9_]*)\{([^}]+)\}\s*(<=?|>=?|==)\s*([0-9.]+)$/
  );

  if (!match) {
    throw new Error(
      `Invalid threshold syntax: "${spec}". ` +
      `Expected format: "metric{aggregation}operator value" ` +
      `(e.g. "http_req_duration{p(95)}<500")`
    );
  }

  const [, metric, rawAggregation, operator, rawValue] = match;

  // Normalize aggregation: p(95) → p95, avg → avg, etc.
  let aggregation = rawAggregation;
  const percentileMatch = rawAggregation.match(/^p\((\d+)\)$/);
  if (percentileMatch) {
    aggregation = `p${percentileMatch[1]}`;
  }

  const value = parseFloat(rawValue);
  if (isNaN(value)) {
    throw new Error(`Invalid threshold value: "${rawValue}" in "${spec}"`);
  }

  return { metric, aggregation, operator, value };
}

/**
 * Resolves the actual metric value for a given aggregation from SummaryMetrics.
 */
function resolveMetricValue(aggregation: string, summary: SummaryMetrics): number {
  const key = AGGREGATION_MAP[aggregation];
  if (!key) {
    throw new Error(`Unknown aggregation: "${aggregation}". Supported: ${Object.keys(AGGREGATION_MAP).join(', ')}`);
  }
  return summary[key] as number;
}

/**
 * Compares actual vs threshold value using the given operator.
 */
function compare(actual: number, operator: string, expected: number): boolean {
  switch (operator) {
    case '<': return actual < expected;
    case '<=': return actual <= expected;
    case '>': return actual > expected;
    case '>=': return actual >= expected;
    case '==': return actual === expected;
    default: throw new Error(`Unknown operator: "${operator}"`);
  }
}

/**
 * Evaluates all thresholds against the given summary metrics.
 *
 * @param thresholds - Map of metric names to arrays of threshold spec strings
 * @param summary - The summary metrics to evaluate against
 * @returns Array of threshold evaluation results
 */
export function evaluate(
  thresholds: Record<string, string[]>,
  summary: SummaryMetrics
): ThresholdEvaluation[] {
  const results: ThresholdEvaluation[] = [];

  for (const [, specs] of Object.entries(thresholds)) {
    for (const spec of specs) {
      const parsed = parseThreshold(spec);
      const actual = resolveMetricValue(parsed.aggregation, summary);
      const passed = compare(actual, parsed.operator, parsed.value);

      results.push({
        metric: parsed.metric,
        aggregation: parsed.aggregation,
        operator: parsed.operator,
        value: parsed.value,
        actual,
        passed,
      });
    }
  }

  return results;
}
