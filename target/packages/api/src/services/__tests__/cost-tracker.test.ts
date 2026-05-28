import { describe, it, expect } from 'vitest';
import { CostTracker, type CostBreakdown } from '../cost-tracker.js';

describe('CostTracker', () => {
  it('computes K8s compute cost from worker resources', () => {
    const tracker = new CostTracker();
    const cost = tracker.computeComputeCost({
      workers: 4,
      cpuPerWorker: 1,
      memoryMbPerWorker: 512,
      durationSeconds: 300,
    });
    expect(cost).toBeGreaterThan(0);
    expect(typeof cost).toBe('number');
  });

  it('computes AI token cost', () => {
    const tracker = new CostTracker();
    const cost = tracker.computeAICost({
      promptTokens: 5000,
      completionTokens: 2000,
      model: 'claude-sonnet-4-20250514',
    });
    expect(cost).toBeGreaterThan(0);
  });

  it('computes total breakdown', () => {
    const tracker = new CostTracker();
    const breakdown = tracker.computeBreakdown({
      compute: {
        workers: 2,
        cpuPerWorker: 1,
        memoryMbPerWorker: 512,
        durationSeconds: 60,
      },
      ai: {
        promptTokens: 1000,
        completionTokens: 500,
        model: 'claude-sonnet-4-20250514',
      },
    });
    expect(breakdown.computeCostUsd).toBeGreaterThan(0);
    expect(breakdown.aiCostUsd).toBeGreaterThan(0);
    expect(breakdown.totalCostUsd).toBe(breakdown.computeCostUsd + breakdown.aiCostUsd);
  });

  it('handles zero usage', () => {
    const tracker = new CostTracker();
    const breakdown = tracker.computeBreakdown({
      compute: { workers: 0, cpuPerWorker: 0, memoryMbPerWorker: 0, durationSeconds: 0 },
      ai: { promptTokens: 0, completionTokens: 0, model: 'claude-sonnet-4-20250514' },
    });
    expect(breakdown.totalCostUsd).toBe(0);
  });
});
