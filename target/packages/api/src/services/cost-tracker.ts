export type ComputeInput = {
  workers: number;
  cpuPerWorker: number;
  memoryMbPerWorker: number;
  durationSeconds: number;
};

export type AIInput = {
  promptTokens: number;
  completionTokens: number;
  model: string;
};

export type CostBreakdown = {
  computeCostUsd: number;
  aiCostUsd: number;
  totalCostUsd: number;
};

const CPU_COST_PER_HOUR = 0.04;
const MEMORY_COST_PER_GB_HOUR = 0.005;

const AI_PRICING: Record<string, { prompt: number; completion: number }> = {
  'claude-sonnet-4-20250514': { prompt: 3 / 1_000_000, completion: 15 / 1_000_000 },
  'claude-opus-4-20250514': { prompt: 15 / 1_000_000, completion: 75 / 1_000_000 },
};

export class CostTracker {
  computeComputeCost(input: ComputeInput): number {
    if (input.workers === 0 || input.durationSeconds === 0) return 0;
    const hours = input.durationSeconds / 3600;
    const cpuCost = input.workers * input.cpuPerWorker * CPU_COST_PER_HOUR * hours;
    const memCost = input.workers * (input.memoryMbPerWorker / 1024) * MEMORY_COST_PER_GB_HOUR * hours;
    return cpuCost + memCost;
  }

  computeAICost(input: AIInput): number {
    const pricing = AI_PRICING[input.model] ?? AI_PRICING['claude-sonnet-4-20250514'];
    return input.promptTokens * pricing.prompt + input.completionTokens * pricing.completion;
  }

  computeBreakdown(input: { compute: ComputeInput; ai: AIInput }): CostBreakdown {
    const computeCostUsd = this.computeComputeCost(input.compute);
    const aiCostUsd = this.computeAICost(input.ai);
    return {
      computeCostUsd,
      aiCostUsd,
      totalCostUsd: computeCostUsd + aiCostUsd,
    };
  }
}
