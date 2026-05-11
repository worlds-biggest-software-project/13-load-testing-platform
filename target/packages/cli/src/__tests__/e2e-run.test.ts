import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { executeRun, EXIT_PASSED, EXIT_THRESHOLD_FAIL } from '../commands/run.js';

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

let server: Server;
let serverUrl: string;
let tempDir: string;

/**
 * Writes a test script to the temp directory and returns its path.
 */
function writeScript(name: string, content: string): string {
  const path = join(tempDir, name);
  writeFileSync(path, content, 'utf-8');
  return path;
}

// ---------------------------------------------------------------------------
// Setup / Teardown
// ---------------------------------------------------------------------------

beforeAll(async () => {
  // Create a simple HTTP server as the test target
  server = createServer((req, res) => {
    // Add a small delay to simulate real latency
    const delay = Math.random() * 5; // 0-5ms
    setTimeout(() => {
      if (req.url === '/error') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', path: req.url }));
      }
    }, delay);
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        serverUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  // Create temp directory for test scripts
  tempDir = mkdtempSync(join(tmpdir(), 'loadtest-e2e-'));
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// E2E tests
// ---------------------------------------------------------------------------

describe('E2E: load-test run', () => {
  it('runs a simple test script and produces metrics with request count > 0', async () => {
    // Suppress stdout during test
    const stdoutWrite = process.stdout.write;
    const captured: string[] = [];
    process.stdout.write = ((chunk: string) => {
      captured.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;

    const scriptPath = writeScript(
      'simple-test.mjs',
      `
export default async function () {
  const res = await fetch('${serverUrl}/api/data');
  // Simple iteration — no loadtest runtime needed for this basic test
}
`,
    );

    try {
      const { exitCode, result } = await executeRun(scriptPath, {
        duration: '2s',
        vus: '2',
        out: 'json',
      });

      expect(exitCode).toBe(EXIT_PASSED);
      expect(result).toBeDefined();
      expect(result!.status).toBe('passed');
      expect(result!.summary.total_requests).toBeGreaterThan(0);
      expect(result!.summary.duration_actual_seconds).toBeGreaterThan(0);
      expect(result!.summary.peak_vus).toBeGreaterThanOrEqual(1);

      // Verify JSON output was written
      const jsonOutput = captured.join('');
      expect(jsonOutput.length).toBeGreaterThan(0);
      const parsed = JSON.parse(jsonOutput);
      expect(parsed.status).toBe('passed');
      expect(parsed.summary.totalRequests).toBeGreaterThan(0);
    } finally {
      process.stdout.write = stdoutWrite;
    }
  }, 10000);

  it('returns exit code 99 when thresholds are breached', async () => {
    // Suppress stdout
    const stdoutWrite = process.stdout.write;
    process.stdout.write = (() => true) as typeof process.stdout.write;

    // Script that always runs — set an impossibly strict threshold
    const scriptPath = writeScript(
      'threshold-test.mjs',
      `
export default async function () {
  const res = await fetch('${serverUrl}/api/data');
}
`,
    );

    try {
      const { exitCode, result } = await executeRun(scriptPath, {
        duration: '1s',
        vus: '1',
        out: 'json',
        // Set threshold that avg latency must be < 0.001ms (impossible)
        threshold: ['http_req_duration{avg}<0.001'],
      });

      expect(exitCode).toBe(EXIT_THRESHOLD_FAIL);
      expect(result).toBeDefined();
      expect(result!.status).toBe('failed');
    } finally {
      process.stdout.write = stdoutWrite;
    }
  }, 10000);

  it('outputs CSV format when --out csv is specified', async () => {
    const stdoutWrite = process.stdout.write;
    const captured: string[] = [];
    process.stdout.write = ((chunk: string) => {
      captured.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;

    const scriptPath = writeScript(
      'csv-test.mjs',
      `
export default async function () {
  await fetch('${serverUrl}/api/data');
}
`,
    );

    try {
      const { exitCode } = await executeRun(scriptPath, {
        duration: '1s',
        vus: '1',
        out: 'csv',
      });

      expect(exitCode).toBe(EXIT_PASSED);

      const csvOutput = captured.join('');
      // CSV should have header row
      expect(csvOutput).toContain('timestamp,metric,value,unit');
      // Should contain metric rows
      expect(csvOutput).toContain('total_requests');
      expect(csvOutput).toContain('rps');
      expect(csvOutput).toContain('avg_ms');
    } finally {
      process.stdout.write = stdoutWrite;
    }
  }, 10000);

  it('handles terminal output format', async () => {
    const stdoutWrite = process.stdout.write;
    const captured: string[] = [];
    process.stdout.write = ((chunk: string) => {
      captured.push(String(chunk));
      return true;
    }) as typeof process.stdout.write;

    const scriptPath = writeScript(
      'terminal-test.mjs',
      `
export default async function () {
  await fetch('${serverUrl}/api/data');
}
`,
    );

    try {
      const { exitCode } = await executeRun(scriptPath, {
        duration: '1s',
        vus: '1',
        out: 'terminal',
      });

      expect(exitCode).toBe(EXIT_PASSED);

      const output = captured.join('');
      expect(output).toContain('http_req_duration');
      expect(output).toContain('PASSED');
    } finally {
      process.stdout.write = stdoutWrite;
    }
  }, 10000);
});
