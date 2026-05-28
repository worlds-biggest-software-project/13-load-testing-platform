import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RegressionDetector, type EndpointComparison } from '../regression-detector.js';

const mockCreate = vi.fn();

vi.mock('@anthropic-ai/sdk', () => ({
  default: class MockAnthropic {
    messages = { create: mockCreate };
  },
}));

describe('RegressionDetector', () => {
  let detector: RegressionDetector;

  beforeEach(() => {
    vi.clearAllMocks();
    detector = new RegressionDetector({ apiKey: 'test-key' });
  });

  it('detects significant regression across endpoints', async () => {
    const comparisons: EndpointComparison[] = [
      {
        method: 'GET',
        urlPattern: '/api/products',
        current: { avgMs: 120, p95Ms: 280, errorRate: 0.005, rps: 500 },
        baseline: { avgMs: 85, p95Ms: 180, errorRate: 0.001, rps: 520 },
      },
    ];

    mockCreate.mockResolvedValueOnce({
      content: [
        {
          type: 'tool_use',
          id: 'call_1',
          name: 'analyze_regression',
          input: {
            verdict: 'regression',
            findings: [
              {
                endpoint: 'GET /api/products',
                metric: 'p95Ms',
                currentValue: 280,
                baselineValue: 180,
                pctChange: 55.6,
                significance: 'significant',
                explanation: 'P95 latency increased by 55.6% from 180ms to 280ms',
              },
            ],
            summary: 'Significant regression detected on /api/products p95 latency',
          },
        },
      ],
      usage: { input_tokens: 600, output_tokens: 300 },
    });

    const result = await detector.detect(comparisons);
    expect(result.verdict).toBe('regression');
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].significance).toBe('significant');
  });

  it('reports stable when no significant changes', async () => {
    const comparisons: EndpointComparison[] = [
      {
        method: 'GET',
        urlPattern: '/api/health',
        current: { avgMs: 5, p95Ms: 8, errorRate: 0, rps: 100 },
        baseline: { avgMs: 5, p95Ms: 9, errorRate: 0, rps: 100 },
      },
    ];

    mockCreate.mockResolvedValueOnce({
      content: [
        {
          type: 'tool_use',
          id: 'call_1',
          name: 'analyze_regression',
          input: {
            verdict: 'stable',
            findings: [],
            summary: 'No significant performance changes detected',
          },
        },
      ],
      usage: { input_tokens: 400, output_tokens: 200 },
    });

    const result = await detector.detect(comparisons);
    expect(result.verdict).toBe('stable');
    expect(result.findings).toHaveLength(0);
  });

  it('handles multiple endpoints', async () => {
    const comparisons: EndpointComparison[] = [
      {
        method: 'GET',
        urlPattern: '/api/products',
        current: { avgMs: 100, p95Ms: 200, errorRate: 0.01, rps: 500 },
        baseline: { avgMs: 90, p95Ms: 180, errorRate: 0.005, rps: 520 },
      },
      {
        method: 'POST',
        urlPattern: '/api/checkout',
        current: { avgMs: 50, p95Ms: 80, errorRate: 0, rps: 200 },
        baseline: { avgMs: 150, p95Ms: 300, errorRate: 0.02, rps: 180 },
      },
    ];

    mockCreate.mockResolvedValueOnce({
      content: [
        {
          type: 'tool_use',
          id: 'call_1',
          name: 'analyze_regression',
          input: {
            verdict: 'improvement',
            findings: [
              {
                endpoint: 'POST /api/checkout',
                metric: 'p95Ms',
                currentValue: 80,
                baselineValue: 300,
                pctChange: -73.3,
                significance: 'significant',
                explanation: 'Significant improvement in checkout latency',
              },
            ],
            summary: 'Overall improvement, checkout latency decreased significantly',
          },
        },
      ],
      usage: { input_tokens: 700, output_tokens: 350 },
    });

    const result = await detector.detect(comparisons);
    expect(result.verdict).toBe('improvement');
    expect(result.findings.length).toBeGreaterThan(0);
  });
});
