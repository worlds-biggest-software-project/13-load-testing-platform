import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SummaryAnalyzer, type SummaryMetricsInput } from '../summary-analyzer.js';

const mockCreate = vi.fn();

vi.mock('@anthropic-ai/sdk', () => ({
  default: class MockAnthropic {
    messages = { create: mockCreate };
  },
}));

function makeToolResponse(findings: unknown[], capacityEstimate?: unknown) {
  const input: Record<string, unknown> = { findings };
  if (capacityEstimate) input.capacity_estimate = capacityEstimate;
  return {
    content: [{ type: 'tool_use', id: 'call_1', name: 'analyze_load_test_summary', input }],
    usage: { input_tokens: 800, output_tokens: 400 },
  };
}

const sampleMetrics: SummaryMetricsInput = {
  totalRequests: 45000,
  totalErrors: 123,
  errorRate: 0.00273,
  rps: 750,
  avgMs: 85,
  p50Ms: 72,
  p90Ms: 145,
  p95Ms: 210,
  p99Ms: 480,
  maxMs: 2340,
  durationSeconds: 60,
  peakVus: 100,
  endpointBreakdown: [
    { method: 'GET', urlPattern: '/api/products', requests: 30000, errors: 50, avgMs: 60, p95Ms: 120 },
    { method: 'POST', urlPattern: '/api/checkout', requests: 15000, errors: 73, avgMs: 135, p95Ms: 380 },
  ],
};

describe('SummaryAnalyzer', () => {
  let analyzer: SummaryAnalyzer;

  beforeEach(() => {
    vi.clearAllMocks();
    analyzer = new SummaryAnalyzer({ apiKey: 'test-key' });
  });

  it('detects bottlenecks and returns structured findings', async () => {
    mockCreate.mockResolvedValueOnce(
      makeToolResponse([
        {
          category: 'bottleneck',
          severity: 'warning',
          title: 'High p95 latency on checkout',
          description: 'POST /api/checkout p95 is 380ms',
          metric: 'p95Ms',
          value: 380,
          recommendation: 'Optimize checkout database queries',
        },
      ]),
    );

    const result = await analyzer.analyze(sampleMetrics);
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].category).toBe('bottleneck');
    expect(result.findings[0].severity).toBe('warning');
  });

  it('returns capacity estimate when provided', async () => {
    mockCreate.mockResolvedValueOnce(
      makeToolResponse(
        [{ category: 'capacity', severity: 'info', title: 'Capacity OK', description: 'System stable' }],
        { max_safe_vus: 200, confidence: 0.85, limiting_factor: 'database connections' },
      ),
    );

    const result = await analyzer.analyze(sampleMetrics);
    expect(result.capacityEstimate).toBeDefined();
    expect(result.capacityEstimate!.maxSafeVus).toBe(200);
    expect(result.capacityEstimate!.confidence).toBe(0.85);
    expect(result.capacityEstimate!.limitingFactor).toBe('database connections');
  });

  it('captures token usage', async () => {
    mockCreate.mockResolvedValueOnce(makeToolResponse([]));
    const result = await analyzer.analyze(sampleMetrics);
    expect(result.tokenUsage.promptTokens).toBe(800);
    expect(result.tokenUsage.completionTokens).toBe(400);
  });
});
