import { describe, it, expect, afterEach } from 'vitest';
import { TestRunner } from '../test-runner.js';
import { writeFileSync, mkdirSync, unlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

// Helper to create a temp test script file
function createTempScript(content: string): string {
  const dir = join(tmpdir(), 'loadtest-runner-tests-' + Date.now());
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, 'test-script.mjs');
  writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

// Cleanup helper
function removeTempScript(filePath: string): void {
  try {
    unlinkSync(filePath);
    rmSync(filePath.replace(/\/[^/]+$/, ''), { recursive: true, force: true });
  } catch {
    // ignore
  }
}

describe('TestRunner', () => {
  const tempFiles: string[] = [];

  afterEach(() => {
    for (const f of tempFiles) {
      removeTempScript(f);
    }
    tempFiles.length = 0;
  });

  // T056: Simple script test
  it('runs a minimal iteration function and returns valid SummaryMetrics', async () => {
    const scriptPath = createTempScript(`
      export const options = {
        stages: [{ duration: 1, target: 5 }],
      };
      export default async function() {
        await new Promise(r => setTimeout(r, 5));
      }
    `);
    tempFiles.push(scriptPath);

    const runner = new TestRunner({
      script: scriptPath,
      stages: [{ duration: 1, target: 5 }],
    });

    const result = await runner.run();

    expect(result.status).toBe('passed');
    expect(result.summary).toBeDefined();
    expect(result.summary.total_requests).toBeGreaterThan(0);
    expect(result.summary.peak_vus).toBeGreaterThan(0);
    expect(result.summary.avg_ms).toBeGreaterThan(0);
    expect(result.summary.p50_ms).toBeGreaterThanOrEqual(0);
    expect(result.summary.p95_ms).toBeGreaterThanOrEqual(0);
    expect(result.summary.duration_actual_seconds).toBeGreaterThan(0);
    expect(result.startedAt).toBeInstanceOf(Date);
    expect(result.completedAt).toBeInstanceOf(Date);
    expect(result.thresholds).toEqual([]);
  }, 5000);

  // T057: Threshold pass/fail test
  it('passes with easy threshold and fails with strict threshold', async () => {
    const scriptPath = createTempScript(`
      export default async function() {
        await new Promise(r => setTimeout(r, 5));
      }
    `);
    tempFiles.push(scriptPath);

    // Easy threshold — should pass
    const runnerPass = new TestRunner({
      script: scriptPath,
      stages: [{ duration: 1, target: 3 }],
      thresholds: {
        http_req_duration: ['http_req_duration{p(95)}<10000'],
      },
    });

    const passResult = await runnerPass.run();
    expect(passResult.status).toBe('passed');
    expect(passResult.thresholds.length).toBe(1);
    expect(passResult.thresholds[0].passed).toBe(true);

    // Strict threshold — should fail (p95 < 1ms is impossible with 5ms sleep)
    const scriptPath2 = createTempScript(`
      export default async function() {
        await new Promise(r => setTimeout(r, 5));
      }
    `);
    tempFiles.push(scriptPath2);

    const runnerFail = new TestRunner({
      script: scriptPath2,
      stages: [{ duration: 1, target: 3 }],
      thresholds: {
        http_req_duration: ['http_req_duration{p(95)}<1'],
      },
    });

    const failResult = await runnerFail.run();
    expect(failResult.status).toBe('failed');
    expect(failResult.thresholds.length).toBe(1);
    expect(failResult.thresholds[0].passed).toBe(false);
  }, 10000);

  // T058: Abort test
  it('aborts a running test and returns partial results', async () => {
    const scriptPath = createTempScript(`
      export default async function() {
        await new Promise(r => setTimeout(r, 20));
      }
    `);
    tempFiles.push(scriptPath);

    const runner = new TestRunner({
      script: scriptPath,
      stages: [{ duration: 10, target: 5 }],
    });

    // Start the run in the background
    const runPromise = runner.run();

    // Wait a bit then abort
    await new Promise((resolve) => setTimeout(resolve, 500));
    await runner.abort();

    const result = await runPromise;

    // Should have partial results (not a full 10-second run)
    expect(result.summary.duration_actual_seconds).toBeLessThan(5);
    expect(result.startedAt).toBeInstanceOf(Date);
    expect(result.completedAt).toBeInstanceOf(Date);
  }, 5000);
});
