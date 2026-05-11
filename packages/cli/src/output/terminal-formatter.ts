import type { SummaryMetrics } from '@loadtest/core';
import type { CheckResult } from '@loadtest/core';
import type { TestResult, ProgressData, ThresholdEvaluation } from '@loadtest/engine';

// ---------------------------------------------------------------------------
// ANSI escape helpers
// ---------------------------------------------------------------------------

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';
const CYAN = '\x1b[36m';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function round(n: number, decimals = 1): string {
  return n.toFixed(decimals);
}

function pad(s: string, width: number): string {
  return s.padEnd(width);
}

// ---------------------------------------------------------------------------
// Progress formatter (live display during a run)
// ---------------------------------------------------------------------------

export type ProgressFormatOptions = {
  scriptName: string;
  executionMode?: string;
  scenarios?: number;
  maxVUs?: number;
};

/**
 * Formats a live progress snapshot for terminal display.
 */
export function formatProgress(
  metrics: SummaryMetrics,
  checks?: CheckResult[],
  options?: ProgressFormatOptions,
): string {
  const lines: string[] = [];

  // Header
  if (options) {
    const maxVUs = options.maxVUs ?? metrics.peak_vus;
    const iterations = metrics.total_requests;
    lines.push(
      `  ${BOLD}scenarios:${RESET} ${options.scenarios ?? 1} (${maxVUs} max VUs, ${iterations} iterations)`,
    );
    lines.push('');
    lines.push(`       ${DIM}execution:${RESET} ${options.executionMode ?? 'local'}`);
    lines.push(`          ${DIM}script:${RESET} ${options.scriptName}`);
    lines.push('');
  }

  // Checks
  if (checks && checks.length > 0) {
    for (const c of checks) {
      const total = c.passes + c.failures;
      const pct = total > 0 ? (c.passes / total) * 100 : 0;
      const color = c.failures === 0 ? GREEN : RED;
      const mark = c.failures === 0 ? '✓' : '✗';
      lines.push(
        `  ${color}${mark}${RESET} ${pad(c.name, 22)} ${round(pct)}%  ${GREEN}✓ ${c.passes}${RESET}  ${RED}✗ ${c.failures}${RESET}`,
      );
    }
    lines.push('');
  }

  // Metric bars
  lines.push(
    `  ${CYAN}█${RESET} http_req_duration     avg=${round(metrics.avg_ms)}ms  p(50)=${round(metrics.p50_ms)}ms  p(90)=${round(metrics.p90_ms)}ms  p(95)=${round(metrics.p95_ms)}ms  p(99)=${round(metrics.p99_ms)}ms`,
  );

  const failRate = round(metrics.error_rate * 100, 2);
  lines.push(`  ${CYAN}█${RESET} http_req_failed       ${failRate}%`);
  lines.push(`  ${CYAN}█${RESET} http_reqs             ${round(metrics.rps, 0)}/s`);
  lines.push(`  ${CYAN}█${RESET} vus                   ${metrics.peak_vus}`);
  lines.push(`  ${CYAN}█${RESET} iterations            ${metrics.total_requests}`);

  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Summary formatter (after test completes)
// ---------------------------------------------------------------------------

/**
 * Formats the final test result summary for terminal display.
 */
export function formatSummary(result: TestResult): string {
  const lines: string[] = [];
  const { summary, thresholds, status } = result;

  const statusColor = status === 'passed' ? GREEN : RED;
  const statusLabel = status.toUpperCase();

  lines.push('');
  lines.push(`  ${BOLD}Result: ${statusColor}${statusLabel}${RESET}`);
  lines.push('');

  // Duration
  lines.push(`  ${DIM}Duration:${RESET}  ${round(summary.duration_actual_seconds, 1)}s`);
  lines.push(`  ${DIM}Peak VUs:${RESET}  ${summary.peak_vus}`);
  lines.push('');

  // Metrics
  lines.push(
    `  ${CYAN}█${RESET} http_req_duration     avg=${round(summary.avg_ms)}ms  p(50)=${round(summary.p50_ms)}ms  p(90)=${round(summary.p90_ms)}ms  p(95)=${round(summary.p95_ms)}ms  p(99)=${round(summary.p99_ms)}ms`,
  );
  const failRate = round(summary.error_rate * 100, 2);
  lines.push(`  ${CYAN}█${RESET} http_req_failed       ${failRate}%`);
  lines.push(`  ${CYAN}█${RESET} http_reqs             ${round(summary.rps, 0)}/s  (total: ${summary.total_requests})`);
  lines.push('');

  // Thresholds
  if (thresholds.length > 0) {
    lines.push(`  ${BOLD}Thresholds:${RESET}`);
    for (const t of thresholds) {
      const color = t.passed ? GREEN : RED;
      const mark = t.passed ? '✓' : '✗';
      lines.push(
        `    ${color}${mark}${RESET} ${t.metric}{${t.aggregation}} ${t.operator} ${t.value} (actual: ${round(t.actual)})`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Formats progress data as a one-line status (for quiet mode periodic updates).
 */
export function formatProgressLine(data: ProgressData): string {
  return `  ${DIM}[${round(data.elapsedSeconds, 0)}s]${RESET} VUs: ${data.activeVUs}  iterations: ${data.iterationCount}`;
}
