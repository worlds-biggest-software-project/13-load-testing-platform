import { Command } from 'commander';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SummaryAnalyzer, type SummaryMetricsInput } from '@loadtest/ai';

export type AnalyzeOptions = {
  run?: string;
  results?: string;
  type?: string;
  baseline?: string;
  architecture?: string;
  output?: string;
  verbose?: boolean;
};

export async function executeAnalyze(
  opts: AnalyzeOptions,
): Promise<{ exitCode: number }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    process.stderr.write(
      'Error: ANTHROPIC_API_KEY environment variable is required for analysis.\n',
    );
    return { exitCode: 1 };
  }

  try {
    let metrics: SummaryMetricsInput;

    if (opts.results) {
      const content = readFileSync(resolve(opts.results), 'utf-8');
      const data = JSON.parse(content);
      metrics = {
        totalRequests: data.summary?.totalRequests ?? 0,
        totalErrors: data.summary?.totalErrors ?? 0,
        errorRate: data.summary?.errorRate ?? 0,
        rps: data.summary?.rps ?? 0,
        avgMs: data.summary?.latency?.avgMs ?? 0,
        p50Ms: data.summary?.latency?.p50Ms ?? 0,
        p90Ms: data.summary?.latency?.p90Ms ?? 0,
        p95Ms: data.summary?.latency?.p95Ms ?? 0,
        p99Ms: data.summary?.latency?.p99Ms ?? 0,
        maxMs: data.summary?.latency?.maxMs ?? 0,
        durationSeconds: data.summary?.durationActualSeconds ?? 0,
        peakVus: data.summary?.peakVus ?? 0,
      };
    } else if (opts.run) {
      process.stderr.write(
        'Error: Remote run analysis requires --api-url and --api-token (not yet implemented).\n',
      );
      return { exitCode: 1 };
    } else {
      process.stderr.write('Error: Either --run or --results is required.\n');
      return { exitCode: 1 };
    }

    const analyzer = new SummaryAnalyzer({ apiKey });
    const result = await analyzer.analyze(metrics);

    const format = opts.output ?? 'terminal';

    if (format === 'json') {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else if (format === 'markdown') {
      let md = '# Load Test Analysis\n\n';
      for (const finding of result.findings) {
        md += `## ${finding.severity.toUpperCase()}: ${finding.title}\n\n`;
        md += `${finding.description}\n\n`;
        if (finding.recommendation) {
          md += `**Recommendation**: ${finding.recommendation}\n\n`;
        }
      }
      if (result.capacityEstimate) {
        md += `## Capacity Estimate\n\n`;
        md += `- Max safe VUs: ${result.capacityEstimate.maxSafeVus}\n`;
        md += `- Confidence: ${(result.capacityEstimate.confidence * 100).toFixed(0)}%\n`;
        md += `- Limiting factor: ${result.capacityEstimate.limitingFactor}\n`;
      }
      process.stdout.write(md);
    } else {
      for (const finding of result.findings) {
        const icon =
          finding.severity === 'critical' ? '!' :
          finding.severity === 'warning' ? '?' : '-';
        process.stdout.write(`[${icon}] ${finding.title}\n`);
        if (opts.verbose) {
          process.stdout.write(`    ${finding.description}\n`);
        }
      }
      if (result.capacityEstimate) {
        process.stdout.write(
          `\nCapacity: ~${result.capacityEstimate.maxSafeVus} VUs (${(result.capacityEstimate.confidence * 100).toFixed(0)}% confidence)\n`,
        );
      }
      const total =
        result.tokenUsage.promptTokens + result.tokenUsage.completionTokens;
      process.stderr.write(`Tokens: ${total}\n`);
    }

    return { exitCode: 0 };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    return { exitCode: 1 };
  }
}

export function createAnalyzeCommand(): Command {
  const cmd = new Command('analyze')
    .description('Run AI analysis on test results')
    .option('--run <id>', 'Test run ID (requires --api-url and --api-token)')
    .option('--results <file>', 'Path to results JSON file (local analysis)')
    .option('-t, --type <type>', 'Analysis type: summary (default), regression, all', 'summary')
    .option('--baseline <id>', 'Baseline run ID for regression comparison')
    .option('--architecture <file>', 'Path to architecture description YAML')
    .option('-o, --output <format>', 'Output format: terminal (default), json, markdown', 'terminal')
    .option('-v, --verbose', 'Include full finding details')
    .action(async (options: AnalyzeOptions) => {
      const { exitCode } = await executeAnalyze(options);
      process.exitCode = exitCode;
    });

  return cmd;
}
