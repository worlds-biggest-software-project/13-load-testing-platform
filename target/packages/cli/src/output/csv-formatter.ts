import type { TestResult } from '@loadtest/engine';

/**
 * CSV headers for the metric output.
 */
const HEADERS = [
  'timestamp',
  'metric',
  'value',
  'unit',
].join(',');

/**
 * Formats a TestResult as CSV text with headers.
 *
 * Outputs one row per summary metric plus one row per threshold evaluation.
 * When full metric bucket collection is implemented, this will output
 * per-bucket rows as well.
 */
export function formatCSV(result: TestResult): string {
  const lines: string[] = [HEADERS];
  const ts = result.completedAt.toISOString();
  const { summary } = result;

  // Summary metrics
  lines.push(`${ts},total_requests,${summary.total_requests},count`);
  lines.push(`${ts},total_errors,${summary.total_errors},count`);
  lines.push(`${ts},error_rate,${summary.error_rate},ratio`);
  lines.push(`${ts},rps,${summary.rps},req/s`);
  lines.push(`${ts},avg_ms,${summary.avg_ms},ms`);
  lines.push(`${ts},p50_ms,${summary.p50_ms},ms`);
  lines.push(`${ts},p90_ms,${summary.p90_ms},ms`);
  lines.push(`${ts},p95_ms,${summary.p95_ms},ms`);
  lines.push(`${ts},p99_ms,${summary.p99_ms},ms`);
  lines.push(`${ts},max_ms,${summary.max_ms},ms`);
  lines.push(`${ts},duration_actual_seconds,${summary.duration_actual_seconds},s`);
  lines.push(`${ts},peak_vus,${summary.peak_vus},count`);

  // Threshold results
  for (const t of result.thresholds) {
    lines.push(
      `${ts},threshold_${t.metric}_${t.aggregation},${t.actual},${t.passed ? 'pass' : 'fail'}`,
    );
  }

  return lines.join('\n') + '\n';
}
