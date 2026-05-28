import type { SummaryMetricsInput } from '../analyzers/summary-analyzer.js';
import type { EndpointComparison, RegressionFinding } from '../analyzers/regression-detector.js';

export const SUMMARY_TOOL = {
  name: 'analyze_load_test_summary',
  description: 'Analyze load test results and identify performance bottlenecks, patterns, and capacity estimates.',
  input_schema: {
    type: 'object' as const,
    properties: {
      findings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            category: { type: 'string', enum: ['bottleneck', 'error_pattern', 'capacity', 'optimization'] },
            severity: { type: 'string', enum: ['critical', 'warning', 'info'] },
            title: { type: 'string' },
            description: { type: 'string' },
            metric: { type: 'string' },
            value: { type: 'number' },
            recommendation: { type: 'string' },
          },
          required: ['category', 'severity', 'title', 'description'],
        },
      },
      capacity_estimate: {
        type: 'object',
        properties: {
          max_safe_vus: { type: 'number' },
          confidence: { type: 'number' },
          limiting_factor: { type: 'string' },
        },
        required: ['max_safe_vus', 'confidence', 'limiting_factor'],
      },
    },
    required: ['findings'],
  },
} as const;

export const REGRESSION_TOOL = {
  name: 'analyze_regression',
  description: 'Analyze performance regression between two load test runs.',
  input_schema: {
    type: 'object' as const,
    properties: {
      verdict: { type: 'string', enum: ['regression', 'improvement', 'stable'] },
      findings: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            endpoint: { type: 'string' },
            metric: { type: 'string' },
            currentValue: { type: 'number' },
            baselineValue: { type: 'number' },
            pctChange: { type: 'number' },
            significance: { type: 'string', enum: ['significant', 'marginal', 'not_significant'] },
            explanation: { type: 'string' },
          },
          required: ['endpoint', 'metric', 'currentValue', 'baselineValue', 'pctChange', 'significance', 'explanation'],
        },
      },
      summary: { type: 'string' },
    },
    required: ['verdict', 'findings', 'summary'],
  },
} as const;

export function buildSummaryPrompt(metrics: SummaryMetricsInput): string {
  let prompt = `Analyze the following load test results and identify performance bottlenecks, error patterns, and capacity estimates.

Overall Metrics:
- Total Requests: ${metrics.totalRequests}
- Total Errors: ${metrics.totalErrors} (${(metrics.errorRate * 100).toFixed(2)}%)
- RPS: ${metrics.rps.toFixed(1)}
- Duration: ${metrics.durationSeconds}s
- Peak VUs: ${metrics.peakVus}

Latency:
- avg: ${metrics.avgMs.toFixed(1)}ms
- p50: ${metrics.p50Ms.toFixed(1)}ms
- p90: ${metrics.p90Ms.toFixed(1)}ms
- p95: ${metrics.p95Ms.toFixed(1)}ms
- p99: ${metrics.p99Ms.toFixed(1)}ms
- max: ${metrics.maxMs.toFixed(1)}ms`;

  if (metrics.endpointBreakdown?.length) {
    prompt += '\n\nPer-Endpoint Breakdown:';
    for (const ep of metrics.endpointBreakdown) {
      prompt += `\n- ${ep.method} ${ep.urlPattern}: ${ep.requests} reqs, ${ep.errors} errors, avg ${ep.avgMs.toFixed(0)}ms, p95 ${ep.p95Ms.toFixed(0)}ms`;
    }
  }

  prompt += '\n\nUse the analyze_load_test_summary tool to return structured findings.';
  return prompt;
}

export function buildRegressionPrompt(
  comparisons: EndpointComparison[],
  statisticalFindings: RegressionFinding[],
): string {
  let prompt = 'Analyze the following performance comparison between current and baseline load test runs.\n\nEndpoint Comparisons:';

  for (const comp of comparisons) {
    prompt += `\n\n${comp.method} ${comp.urlPattern}:`;
    prompt += `\n  Current:  avg=${comp.current.avgMs}ms  p95=${comp.current.p95Ms}ms  err=${(comp.current.errorRate * 100).toFixed(2)}%  rps=${comp.current.rps}`;
    prompt += `\n  Baseline: avg=${comp.baseline.avgMs}ms  p95=${comp.baseline.p95Ms}ms  err=${(comp.baseline.errorRate * 100).toFixed(2)}%  rps=${comp.baseline.rps}`;
  }

  if (statisticalFindings.length) {
    prompt += '\n\nStatistical Analysis:';
    for (const f of statisticalFindings) {
      prompt += `\n- ${f.endpoint}: p95 ${f.significance} change (${f.pctChange.toFixed(1)}%)`;
    }
  }

  prompt += '\n\nUse the analyze_regression tool to return your verdict and findings.';
  return prompt;
}
