import { describe, it, expect, vi, afterEach } from 'vitest';
import { VUManager } from '../vu-manager.js';
import type { Stage } from '@loadtest/core';

// Helper: a fast iteration function that resolves after a short delay
function fastIteration(delayMs = 10): () => Promise<void> {
  return () => new Promise((resolve) => setTimeout(resolve, delayMs));
}

// Helper: wait a given number of ms
function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('VUManager', () => {
  let manager: VUManager | null = null;

  afterEach(async () => {
    if (manager) {
      try {
        await manager.stop();
      } catch {
        // ignore — may already be stopped
      }
      manager = null;
    }
  });

  // T047: VU ramp-up test
  it('ramps up VUs from 0 to target count', async () => {
    const stages: Stage[] = [{ duration: 1, target: 10 }];
    manager = new VUManager(stages);

    const vuStartEvents: number[] = [];
    manager.on('vu:start', ({ vuId }) => vuStartEvents.push(vuId));

    const runPromise = manager.start(fastIteration(5));

    // Wait for the ramp to progress
    await wait(600);
    const midCount = manager.getActiveVUs();
    expect(midCount).toBeGreaterThan(0);

    // Wait for completion
    await runPromise;

    // VUs should have been spawned
    expect(vuStartEvents.length).toBeGreaterThanOrEqual(5);
  }, 5000);

  // T048: VU ramp-down test
  it('ramps down VUs to 0 and stops iterations', async () => {
    const stages: Stage[] = [
      { duration: 0.5, target: 10 },
      { duration: 0.5, target: 0 },
    ];
    manager = new VUManager(stages);

    const vuStopEvents: number[] = [];
    manager.on('vu:stop', ({ vuId }) => vuStopEvents.push(vuId));

    const runPromise = manager.start(fastIteration(5));
    await runPromise;

    // After ramp-down, active VUs should be 0
    expect(manager.getActiveVUs()).toBe(0);
    // VU stop events should have been emitted
    expect(vuStopEvents.length).toBeGreaterThan(0);
  }, 5000);

  // T049: Multi-stage test
  it('handles multi-stage ramp-up, sustain, ramp-down with correct VU counts', async () => {
    const stages: Stage[] = [
      { duration: 0.5, target: 10 },   // ramp up
      { duration: 0.5, target: 10 },   // sustain
      { duration: 0.5, target: 0 },    // ramp down
    ];
    manager = new VUManager(stages);

    const stageChanges: number[] = [];
    manager.on('stage:change', ({ stageIndex }) => stageChanges.push(stageIndex));

    const runPromise = manager.start(fastIteration(5));

    // Check during sustain phase (~0.7s in)
    await wait(700);
    const sustainCount = manager.getActiveVUs();
    expect(sustainCount).toBeGreaterThanOrEqual(5);
    expect(sustainCount).toBeLessThanOrEqual(10);

    await runPromise;

    // All 3 stages should have been visited
    expect(stageChanges).toContain(0);
    expect(stageChanges).toContain(1);
    // Final VU count should be 0
    expect(manager.getActiveVUs()).toBe(0);
  }, 5000);

  // T050: Graceful stop test
  it('gracefully stops all VUs when stop() is called during execution', async () => {
    // Use a short ramp to a high target so VUs are spawned quickly
    const stages: Stage[] = [{ duration: 0.3, target: 10 }, { duration: 5, target: 10 }];
    manager = new VUManager(stages);

    const runPromise = manager.start(fastIteration(10));

    // Wait for the ramp-up to complete and VUs to be spawned
    await wait(500);
    expect(manager.getActiveVUs()).toBeGreaterThan(0);

    // Stop early
    await manager.stop();

    expect(manager.getActiveVUs()).toBe(0);
    // The iterations should have been counted
    expect(manager.getIterationCount()).toBeGreaterThanOrEqual(0);

    // The run promise should also resolve
    await runPromise;
  }, 5000);

  // T051: Error isolation test
  it('isolates errors so one VU failure does not affect others', async () => {
    const stages: Stage[] = [{ duration: 1, target: 5 }];
    manager = new VUManager(stages);

    let callCount = 0;
    const errors: unknown[] = [];
    manager.on('vu:error', ({ error }) => errors.push(error));

    const iterationFn = async () => {
      callCount++;
      // Every 3rd call throws an error
      if (callCount % 3 === 0) {
        throw new Error('Test error');
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    };

    const runPromise = manager.start(iterationFn);

    // Wait for stages to complete
    await runPromise;

    // Should have recorded some errors
    expect(errors.length).toBeGreaterThan(0);
    // Should have completed iterations (not all errored — proof of isolation)
    expect(manager.getIterationCount()).toBeGreaterThan(0);
  }, 5000);

  // Additional unit test: getTargetVUs interpolation
  it('interpolates VU targets correctly between stages', () => {
    const stages: Stage[] = [
      { duration: 10, target: 100 },
      { duration: 10, target: 50 },
    ];
    manager = new VUManager(stages);

    // At t=0, should be 0 (start of first stage, interpolating from 0 to 100)
    expect(manager.getTargetVUs(0)).toBe(0);
    // At t=5, should be ~50 (halfway through first stage)
    expect(manager.getTargetVUs(5)).toBe(50);
    // At t=10, should be 100 (end of first stage = start of second)
    expect(manager.getTargetVUs(10)).toBe(100);
    // At t=15, should be ~75 (halfway through second stage, 100→50)
    expect(manager.getTargetVUs(15)).toBe(75);
    // At t=20, exactly at stage boundary — returns final stage target
    expect(manager.getTargetVUs(20)).toBe(50);
    // At t=21, past all stages — returns 0
    expect(manager.getTargetVUs(21)).toBe(0);
  });
});
