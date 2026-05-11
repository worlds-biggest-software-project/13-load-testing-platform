import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from 'vitest';
import {
  parseDuration,
  parseStageSpec,
  groupThresholds,
  parseEnvVar,
  executeRun,
  EXIT_PASSED,
  EXIT_THRESHOLD_FAIL,
  EXIT_ERROR,
} from '../run.js';
import { createProgram } from '../../index.js';

// ---------------------------------------------------------------------------
// T059: Duration string parsing
// ---------------------------------------------------------------------------

describe('parseDuration', () => {
  it('parses seconds', () => {
    expect(parseDuration('300s')).toBe(300);
  });

  it('parses minutes', () => {
    expect(parseDuration('10m')).toBe(600);
  });

  it('parses hours', () => {
    expect(parseDuration('1h')).toBe(3600);
  });

  it('parses combined format', () => {
    expect(parseDuration('1h30m')).toBe(5400);
  });

  it('treats bare numbers as seconds', () => {
    expect(parseDuration('90')).toBe(90);
  });

  it('parses decimal values', () => {
    expect(parseDuration('1.5m')).toBe(90);
  });

  it('throws on invalid format', () => {
    expect(() => parseDuration('abc')).toThrow('Invalid duration format');
  });
});

// ---------------------------------------------------------------------------
// T059: Stage spec parsing
// ---------------------------------------------------------------------------

describe('parseStageSpec', () => {
  it('parses "30s:100" correctly', () => {
    const stage = parseStageSpec('30s:100');
    expect(stage).toEqual({ duration: 30, target: 100 });
  });

  it('parses "1m:50" correctly', () => {
    const stage = parseStageSpec('1m:50');
    expect(stage).toEqual({ duration: 60, target: 50 });
  });

  it('parses "10:0" (bare number duration, ramp down)', () => {
    const stage = parseStageSpec('10:0');
    expect(stage).toEqual({ duration: 10, target: 0 });
  });

  it('throws on invalid format', () => {
    expect(() => parseStageSpec('invalid')).toThrow('Invalid stage format');
  });

  it('throws on negative target', () => {
    expect(() => parseStageSpec('10s:-5')).toThrow('Invalid target VU count');
  });
});

// ---------------------------------------------------------------------------
// T059: Threshold grouping
// ---------------------------------------------------------------------------

describe('groupThresholds', () => {
  it('groups thresholds by metric name', () => {
    const specs = [
      'http_req_duration{p(95)}<500',
      'http_req_duration{avg}<200',
      'http_errors{rate}<0.1',
    ];
    const result = groupThresholds(specs);
    expect(result).toEqual({
      http_req_duration: [
        'http_req_duration{p(95)}<500',
        'http_req_duration{avg}<200',
      ],
      http_errors: ['http_errors{rate}<0.1'],
    });
  });

  it('returns empty object for empty input', () => {
    expect(groupThresholds([])).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// T059: Env var parsing
// ---------------------------------------------------------------------------

describe('parseEnvVar', () => {
  it('parses "KEY=value"', () => {
    expect(parseEnvVar('API_URL=https://example.com')).toEqual([
      'API_URL',
      'https://example.com',
    ]);
  });

  it('handles values with equals signs', () => {
    expect(parseEnvVar('TOKEN=abc=def')).toEqual(['TOKEN', 'abc=def']);
  });

  it('throws on missing equals', () => {
    expect(() => parseEnvVar('NOVALUE')).toThrow('Invalid env var');
  });
});

// ---------------------------------------------------------------------------
// T059: Commander option parsing
// ---------------------------------------------------------------------------

describe('CLI option parsing', () => {
  it('parses --stage as repeatable option', () => {
    const program = createProgram();
    const runCmd = program.commands.find((c) => c.name() === 'run')!;
    expect(runCmd).toBeDefined();

    // Commander stores the command but we test parsing through the parse logic
    // The createRunCommand configures --stage as repeatable with collect()
    // We verify the command is registered and has the right options
    const stageOpt = runCmd.options.find(
      (o) => o.long === '--stage',
    );
    expect(stageOpt).toBeDefined();
  });

  it('parses --threshold as repeatable option', () => {
    const program = createProgram();
    const runCmd = program.commands.find((c) => c.name() === 'run')!;
    const thresholdOpt = runCmd.options.find(
      (o) => o.long === '--threshold',
    );
    expect(thresholdOpt).toBeDefined();
  });

  it('parses --env as repeatable option', () => {
    const program = createProgram();
    const runCmd = program.commands.find((c) => c.name() === 'run')!;
    const envOpt = runCmd.options.find(
      (o) => o.long === '--env',
    );
    expect(envOpt).toBeDefined();
  });

  it('parses --out option', () => {
    const program = createProgram();
    const runCmd = program.commands.find((c) => c.name() === 'run')!;
    const outOpt = runCmd.options.find(
      (o) => o.long === '--out',
    );
    expect(outOpt).toBeDefined();
  });

  it('has --quiet flag', () => {
    const program = createProgram();
    const runCmd = program.commands.find((c) => c.name() === 'run')!;
    const quietOpt = runCmd.options.find(
      (o) => o.long === '--quiet',
    );
    expect(quietOpt).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// T060: Exit code behavior (mocked runner)
// ---------------------------------------------------------------------------

describe('exit code behavior', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let stdoutSpy: MockInstance<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let stderrSpy: MockInstance<any>;

  beforeEach(() => {
    stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('returns exit code 1 for non-existent script', async () => {
    const { exitCode } = await executeRun('/nonexistent/script.js', {});
    expect(exitCode).toBe(EXIT_ERROR);
  });

  // Note: integration-level exit code tests (EXIT_PASSED, EXIT_THRESHOLD_FAIL)
  // are covered in e2e-run.test.ts where we use a real script and HTTP server.
});

// ---------------------------------------------------------------------------
// Terminal formatter tests
// ---------------------------------------------------------------------------

describe('terminal formatter', () => {
  it('formatSummary includes status', async () => {
    // Dynamic import to test the formatter independently
    const { formatSummary } = await import('../../output/terminal-formatter.js');

    const result = {
      status: 'passed' as const,
      summary: {
        total_requests: 100,
        total_errors: 0,
        error_rate: 0,
        rps: 10,
        avg_ms: 50,
        p50_ms: 45,
        p90_ms: 80,
        p95_ms: 90,
        p99_ms: 100,
        max_ms: 120,
        duration_actual_seconds: 10,
        peak_vus: 5,
      },
      thresholds: [],
      startedAt: new Date(),
      completedAt: new Date(),
    };

    const output = formatSummary(result);
    expect(output).toContain('PASSED');
    expect(output).toContain('http_req_duration');
    expect(output).toContain('http_req_failed');
    expect(output).toContain('http_reqs');
  });

  it('formatSummary shows FAILED for failed results', async () => {
    const { formatSummary } = await import('../../output/terminal-formatter.js');

    const result = {
      status: 'failed' as const,
      summary: {
        total_requests: 100,
        total_errors: 5,
        error_rate: 0.05,
        rps: 10,
        avg_ms: 600,
        p50_ms: 500,
        p90_ms: 800,
        p95_ms: 900,
        p99_ms: 1000,
        max_ms: 1200,
        duration_actual_seconds: 10,
        peak_vus: 5,
      },
      thresholds: [
        {
          metric: 'http_req_duration',
          aggregation: 'p95',
          operator: '<',
          value: 500,
          actual: 900,
          passed: false,
        },
      ],
      startedAt: new Date(),
      completedAt: new Date(),
    };

    const output = formatSummary(result);
    expect(output).toContain('FAILED');
    expect(output).toContain('http_req_duration');
  });
});

// ---------------------------------------------------------------------------
// JSON formatter tests
// ---------------------------------------------------------------------------

describe('JSON formatter', () => {
  it('produces the correct structure matching the CLI contract', async () => {
    const { formatJSON } = await import('../../output/json-formatter.js');

    const result = {
      status: 'passed' as const,
      summary: {
        total_requests: 45000,
        total_errors: 123,
        error_rate: 0.00273,
        rps: 750,
        avg_ms: 85.2,
        p50_ms: 72,
        p90_ms: 145,
        p95_ms: 210,
        p99_ms: 480,
        max_ms: 2340,
        duration_actual_seconds: 60,
        peak_vus: 100,
      },
      thresholds: [
        {
          metric: 'http_req_duration',
          aggregation: 'p95',
          operator: '<',
          value: 500,
          actual: 210,
          passed: true,
        },
      ],
      startedAt: new Date(),
      completedAt: new Date(),
    };

    const json = formatJSON(result);

    // Verify top-level structure
    expect(json.status).toBe('passed');
    expect(json.summary).toBeDefined();
    expect(json.thresholds).toBeDefined();
    expect(json.metricBuckets).toBeDefined();
    expect(Array.isArray(json.metricBuckets)).toBe(true);

    // Verify summary uses camelCase as per contract
    expect(json.summary.totalRequests).toBe(45000);
    expect(json.summary.totalErrors).toBe(123);
    expect(json.summary.errorRate).toBe(0.00273);
    expect(json.summary.rps).toBe(750);
    expect(json.summary.durationActualSeconds).toBe(60);
    expect(json.summary.peakVus).toBe(100);

    // Verify latency sub-object
    expect(json.summary.latency.avgMs).toBe(85.2);
    expect(json.summary.latency.p50Ms).toBe(72);
    expect(json.summary.latency.p90Ms).toBe(145);
    expect(json.summary.latency.p95Ms).toBe(210);
    expect(json.summary.latency.p99Ms).toBe(480);
    expect(json.summary.latency.maxMs).toBe(2340);

    // Verify threshold structure
    expect(json.thresholds).toHaveLength(1);
    expect(json.thresholds[0]).toEqual({
      metric: 'http_req_duration',
      aggregation: 'p95',
      operator: '<',
      value: 500,
      actual: 210,
      passed: true,
    });
  });
});
