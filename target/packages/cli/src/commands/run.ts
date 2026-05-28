import { Command } from 'commander';
import { resolve } from 'node:path';
import type { Stage } from '@loadtest/core';
import { TestRunner, type TestRunnerConfig, type TestResult } from '@loadtest/engine';
import {
  formatProgress,
  formatSummary,
  formatJSONString,
  formatCSV,
} from '../output/index.js';

// ---------------------------------------------------------------------------
// Duration parsing
// ---------------------------------------------------------------------------

/**
 * Parses a human-readable duration string into seconds.
 * Supported formats: "10m", "300s", "1h", "1h30m", "90" (seconds if bare number).
 */
export function parseDuration(input: string): number {
  // Bare number → treat as seconds
  if (/^\d+(\.\d+)?$/.test(input)) {
    return parseFloat(input);
  }

  let total = 0;
  const regex = /(\d+(?:\.\d+)?)\s*(h|m|s)/gi;
  let match: RegExpExecArray | null;
  let matched = false;

  while ((match = regex.exec(input)) !== null) {
    matched = true;
    const value = parseFloat(match[1]);
    const unit = match[2].toLowerCase();
    switch (unit) {
      case 'h':
        total += value * 3600;
        break;
      case 'm':
        total += value * 60;
        break;
      case 's':
        total += value;
        break;
    }
  }

  if (!matched) {
    throw new Error(`Invalid duration format: "${input}". Use formats like "10m", "300s", "1h30m".`);
  }

  return total;
}

// ---------------------------------------------------------------------------
// Stage parsing
// ---------------------------------------------------------------------------

/**
 * Parses a stage spec string like "30s:100" into a Stage object.
 */
export function parseStageSpec(spec: string): Stage {
  const parts = spec.split(':');
  if (parts.length !== 2) {
    throw new Error(
      `Invalid stage format: "${spec}". Expected "duration:target" (e.g. "30s:100").`,
    );
  }
  const duration = parseDuration(parts[0]);
  const target = parseInt(parts[1], 10);
  if (isNaN(target) || target < 0) {
    throw new Error(`Invalid target VU count in stage: "${spec}".`);
  }
  return { duration, target };
}

// ---------------------------------------------------------------------------
// Threshold parsing (repeatable --threshold args into the engine format)
// ---------------------------------------------------------------------------

/**
 * Groups threshold spec strings by metric name.
 * Input: ["http_req_duration{p(95)}<500", "http_req_duration{avg}<200"]
 * Output: { http_req_duration: ["http_req_duration{p(95)}<500", "http_req_duration{avg}<200"] }
 */
export function groupThresholds(specs: string[]): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const spec of specs) {
    const match = spec.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\{/);
    const metric = match ? match[1] : 'default';
    if (!result[metric]) {
      result[metric] = [];
    }
    result[metric].push(spec);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Env parsing
// ---------------------------------------------------------------------------

/**
 * Parses "key=value" into [key, value]. Throws on invalid format.
 */
export function parseEnvVar(input: string): [string, string] {
  const eqIndex = input.indexOf('=');
  if (eqIndex === -1) {
    throw new Error(`Invalid env var: "${input}". Expected "KEY=VALUE".`);
  }
  return [input.slice(0, eqIndex), input.slice(eqIndex + 1)];
}

// ---------------------------------------------------------------------------
// Exit codes
// ---------------------------------------------------------------------------

export const EXIT_PASSED = 0;
export const EXIT_THRESHOLD_FAIL = 99;
export const EXIT_ERROR = 1;

// ---------------------------------------------------------------------------
// Run logic (importable for tests)
// ---------------------------------------------------------------------------

export type RunOptions = {
  duration?: string;
  vus?: string;
  stage?: string[];
  threshold?: string[];
  env?: string[];
  out?: string;
  quiet?: boolean;
  kubernetes?: boolean;
  parallelism?: string;
  redisUrl?: string;
  lambda?: boolean;
  region?: string;
};

/**
 * Core run logic. Returns the exit code.
 * Extracted from the command handler so it can be called programmatically in tests.
 */
export async function executeRun(
  scriptPath: string,
  opts: RunOptions,
): Promise<{ exitCode: number; result?: TestResult }> {
  // Resolve script path
  const resolvedScript = resolve(scriptPath);

  // -----------------------------------------------------------------------
  // Kubernetes distributed mode
  // -----------------------------------------------------------------------
  if (opts.kubernetes) {
    const parallelism = opts.parallelism ? parseInt(opts.parallelism, 10) : 1;
    const vus = opts.vus ? parseInt(opts.vus, 10) : 1;
    const vusPerWorker = Math.ceil(vus / parallelism);
    const redisUrl = opts.redisUrl ?? 'redis://localhost:6379';

    process.stdout.write(`\nKubernetes distributed mode\n`);
    process.stdout.write(`  Creating K8s LoadTest CR for: ${resolvedScript}\n`);
    process.stdout.write(`  Parallelism:    ${parallelism} worker pod(s)\n`);
    process.stdout.write(`  VUs per worker: ${vusPerWorker}\n`);
    process.stdout.write(`  Redis URL:      ${redisUrl}\n`);
    process.stdout.write(`\n  (K8s operator integration not yet implemented)\n`);

    return { exitCode: EXIT_PASSED };
  }

  // -----------------------------------------------------------------------
  // Lambda distributed mode
  // -----------------------------------------------------------------------
  if (opts.lambda) {
    const vus = opts.vus ? parseInt(opts.vus, 10) : 1;
    const parallelism = opts.parallelism ? parseInt(opts.parallelism, 10) : 1;
    const vusPerWorker = Math.ceil(vus / parallelism);
    const region = opts.region ?? 'us-east-1';

    process.stdout.write(`\nLambda distributed mode\n`);
    process.stdout.write(`  Invoking Lambda workers for: ${resolvedScript}\n`);
    process.stdout.write(`  Region:         ${region}\n`);
    process.stdout.write(`  Workers:        ${parallelism}\n`);
    process.stdout.write(`  VUs per worker: ${vusPerWorker}\n`);
    process.stdout.write(`\n  (Lambda orchestration not yet implemented)\n`);

    return { exitCode: EXIT_PASSED };
  }

  // Build stages
  let stages: Stage[] = [];
  if (opts.stage && opts.stage.length > 0) {
    stages = opts.stage.map(parseStageSpec);
  } else {
    // Use --duration and --vus to create a single flat stage
    const vus = opts.vus ? parseInt(opts.vus, 10) : 1;
    const duration = opts.duration ? parseDuration(opts.duration) : 10;
    stages = [{ duration, target: vus }];
  }

  // Parse thresholds
  const thresholds = opts.threshold && opts.threshold.length > 0
    ? groupThresholds(opts.threshold)
    : undefined;

  // Parse env vars
  let env: Record<string, string> | undefined;
  if (opts.env && opts.env.length > 0) {
    env = {};
    for (const e of opts.env) {
      const [key, value] = parseEnvVar(e);
      env[key] = value;
    }
  }

  // Build runner config
  const config: TestRunnerConfig = {
    script: resolvedScript,
    stages,
    thresholds,
    env,
  };

  const runner = new TestRunner(config);

  try {
    const result = await runner.run();

    // Output formatting
    const format = opts.out ?? 'terminal';

    if (format === 'json') {
      process.stdout.write(formatJSONString(result) + '\n');
    } else if (format === 'csv') {
      process.stdout.write(formatCSV(result));
    } else {
      // Terminal output
      if (!opts.quiet) {
        const progress = formatProgress(result.summary, undefined, {
          scriptName: scriptPath,
          executionMode: 'local',
          maxVUs: stages.reduce((max, s) => Math.max(max, s.target), 0),
        });
        process.stdout.write(progress + '\n');
      }
      process.stdout.write(formatSummary(result) + '\n');
    }

    const exitCode =
      result.status === 'passed' ? EXIT_PASSED :
      result.status === 'failed' ? EXIT_THRESHOLD_FAIL :
      EXIT_ERROR;

    return { exitCode, result };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    return { exitCode: EXIT_ERROR };
  }
}

// ---------------------------------------------------------------------------
// Commander command registration
// ---------------------------------------------------------------------------

/**
 * Creates and returns the `run` subcommand for commander.
 */
export function createRunCommand(): Command {
  const cmd = new Command('run')
    .description('Execute a load test script')
    .argument('<script>', 'Path to test script (.js or .ts)')
    .option('-d, --duration <time>', 'Test duration (e.g., "10m", "300s")')
    .option('-u, --vus <count>', 'Number of virtual users', '1')
    .option('--stage <spec>', 'Ramp stage, repeatable (e.g., "30s:100")', collect, [])
    .option('--threshold <spec>', 'Threshold, repeatable (e.g., "http_req_duration{p(95)}<500")', collect, [])
    .option('-e, --env <key=value>', 'Environment variable, repeatable', collect, [])
    .option('-o, --out <format>', 'Output format: terminal (default), json, csv', 'terminal')
    .option('-q, --quiet', 'Suppress real-time output; print only summary')
    .option('-k, --kubernetes', 'Run in distributed mode via Kubernetes operator')
    .option('--lambda', 'Run in distributed mode via AWS Lambda workers')
    .option('--region <region>', 'AWS region for Lambda execution', 'us-east-1')
    .option('-p, --parallelism <n>', 'Number of worker pods (default: 1)', '1')
    .option('--redis-url <url>', 'Redis URL for worker coordination', 'redis://localhost:6379')
    .action(async (script: string, options: RunOptions) => {
      const { exitCode } = await executeRun(script, options);
      process.exitCode = exitCode;
    });

  return cmd;
}

/**
 * Commander helper to collect repeatable options into an array.
 */
function collect(value: string, previous: string[]): string[] {
  return [...previous, value];
}
