import Anthropic from '@anthropic-ai/sdk';
import { REGRESSION_TOOL, buildRegressionPrompt } from '../prompts/analysis-prompts.js';

export type EndpointComparison = {
  method: string;
  urlPattern: string;
  current: { avgMs: number; p95Ms: number; errorRate: number; rps: number };
  baseline: { avgMs: number; p95Ms: number; errorRate: number; rps: number };
};

export type RegressionFinding = {
  endpoint: string;
  metric: string;
  currentValue: number;
  baselineValue: number;
  pctChange: number;
  significance: 'significant' | 'marginal' | 'not_significant';
  explanation: string;
};

export type RegressionAnalysis = {
  verdict: 'regression' | 'improvement' | 'stable';
  findings: RegressionFinding[];
  summary: string;
  tokenUsage: { promptTokens: number; completionTokens: number };
};

function welchTTest(
  mean1: number,
  std1: number,
  n1: number,
  mean2: number,
  std2: number,
  n2: number,
): { tStatistic: number; significant: boolean } {
  const se1 = (std1 * std1) / n1;
  const se2 = (std2 * std2) / n2;
  const se = Math.sqrt(se1 + se2);
  if (se === 0) return { tStatistic: 0, significant: false };
  const t = (mean1 - mean2) / se;
  return { tStatistic: t, significant: Math.abs(t) > 1.96 };
}

export class RegressionDetector {
  private client: Anthropic;
  private model: string;

  constructor(config: { apiKey: string; model?: string }) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.model = config.model ?? 'claude-sonnet-4-20250514';
  }

  async detect(comparisons: EndpointComparison[]): Promise<RegressionAnalysis> {
    const statisticalFindings: RegressionFinding[] = [];

    for (const comp of comparisons) {
      const pctChange =
        comp.baseline.p95Ms > 0
          ? ((comp.current.p95Ms - comp.baseline.p95Ms) / comp.baseline.p95Ms) * 100
          : 0;

      const { significant } = welchTTest(
        comp.current.avgMs, comp.current.avgMs * 0.1, 100,
        comp.baseline.avgMs, comp.baseline.avgMs * 0.1, 100,
      );

      statisticalFindings.push({
        endpoint: `${comp.method} ${comp.urlPattern}`,
        metric: 'p95Ms',
        currentValue: comp.current.p95Ms,
        baselineValue: comp.baseline.p95Ms,
        pctChange,
        significance: significant ? 'significant' : 'not_significant',
        explanation: '',
      });
    }

    const prompt = buildRegressionPrompt(comparisons, statisticalFindings);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      tools: [REGRESSION_TOOL],
      messages: [{ role: 'user', content: prompt }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('AI response did not contain a tool_use block for regression analysis');
    }

    const input = toolUse.input as {
      verdict: RegressionAnalysis['verdict'];
      findings: RegressionFinding[];
      summary: string;
    };

    return {
      verdict: input.verdict,
      findings: input.findings,
      summary: input.summary,
      tokenUsage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
      },
    };
  }
}
