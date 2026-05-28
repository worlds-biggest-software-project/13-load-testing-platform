import Anthropic from '@anthropic-ai/sdk';
import { SUMMARY_TOOL, buildSummaryPrompt } from '../prompts/analysis-prompts.js';

export type Finding = {
  category: 'bottleneck' | 'error_pattern' | 'capacity' | 'optimization';
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  metric?: string;
  value?: number;
  recommendation?: string;
};

export type SummaryAnalysis = {
  findings: Finding[];
  capacityEstimate?: {
    maxSafeVus: number;
    confidence: number;
    limitingFactor: string;
  };
  tokenUsage: { promptTokens: number; completionTokens: number };
};

export type SummaryMetricsInput = {
  totalRequests: number;
  totalErrors: number;
  errorRate: number;
  rps: number;
  avgMs: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  durationSeconds: number;
  peakVus: number;
  endpointBreakdown?: {
    method: string;
    urlPattern: string;
    requests: number;
    errors: number;
    avgMs: number;
    p95Ms: number;
  }[];
};

export class SummaryAnalyzer {
  private client: Anthropic;
  private model: string;

  constructor(config: { apiKey: string; model?: string }) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.model = config.model ?? 'claude-sonnet-4-20250514';
  }

  async analyze(metrics: SummaryMetricsInput): Promise<SummaryAnalysis> {
    const prompt = buildSummaryPrompt(metrics);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      tools: [SUMMARY_TOOL],
      messages: [{ role: 'user', content: prompt }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('AI response did not contain a tool_use block for summary analysis');
    }

    const input = toolUse.input as {
      findings: Finding[];
      capacity_estimate?: {
        max_safe_vus: number;
        confidence: number;
        limiting_factor: string;
      };
    };

    return {
      findings: input.findings,
      capacityEstimate: input.capacity_estimate
        ? {
            maxSafeVus: input.capacity_estimate.max_safe_vus,
            confidence: input.capacity_estimate.confidence,
            limitingFactor: input.capacity_estimate.limiting_factor,
          }
        : undefined,
      tokenUsage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
      },
    };
  }
}
