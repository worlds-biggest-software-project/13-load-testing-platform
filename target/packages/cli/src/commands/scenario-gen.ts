import { Command } from 'commander';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import {
  parseOpenAPISpec,
  parseHAR,
  ScenarioGenerator,
  type GenerationOptions,
  type GenerationResult,
} from '@loadtest/ai';

export type ScenarioGenOptions = {
  openapi?: string;
  har?: string;
  prompt?: string;
  output?: string;
  language?: string;
  vus?: string;
  duration?: string;
  thinkTime?: string;
  focus?: string;
  noThresholds?: boolean;
  dryRun?: boolean;
};

function detectFormat(filePath: string): 'json' | 'yaml' {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.json') return 'json';
  return 'yaml';
}

export async function executeScenarioGen(
  opts: ScenarioGenOptions,
): Promise<{ exitCode: number; result?: GenerationResult }> {
  if (!opts.openapi && !opts.har && !opts.prompt) {
    process.stderr.write(
      'Error: At least one of --openapi, --har, or --prompt is required.\n',
    );
    return { exitCode: 1 };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey && !opts.dryRun) {
    process.stderr.write(
      'Error: ANTHROPIC_API_KEY environment variable is required for generation.\n',
    );
    return { exitCode: 1 };
  }

  const genOptions: GenerationOptions = {
    language: (opts.language as GenerationOptions['language']) ?? 'javascript',
    vus: opts.vus ? parseInt(opts.vus, 10) : undefined,
    duration: opts.duration,
    thinkTime: opts.thinkTime ? parseFloat(opts.thinkTime) : undefined,
    focusEndpoints: opts.focus ? opts.focus.split(',').map((s) => s.trim()) : undefined,
    includeThresholds: opts.noThresholds ? false : true,
  };

  try {
    if (opts.openapi) {
      const filePath = resolve(opts.openapi);
      const content = readFileSync(filePath, 'utf-8');
      const format = detectFormat(filePath);
      const parsed = parseOpenAPISpec(content, format);

      if (opts.dryRun) {
        process.stdout.write(`Parsed ${parsed.endpoints.length} endpoints from ${parsed.title} v${parsed.version}:\n\n`);
        for (const ep of parsed.endpoints) {
          process.stdout.write(`  ${ep.method} ${ep.path}`);
          if (ep.summary) process.stdout.write(` — ${ep.summary}`);
          process.stdout.write('\n');
        }
        return { exitCode: 0 };
      }

      const generator = new ScenarioGenerator({ apiKey: apiKey! });
      const result = await generator.fromOpenAPI(parsed, genOptions);
      writeOutput(result.scriptContent, opts.output);
      writeTokenUsage(result);
      return { exitCode: 0, result };
    }

    if (opts.har) {
      const filePath = resolve(opts.har);
      const content = readFileSync(filePath, 'utf-8');
      const parsed = parseHAR(content);

      if (opts.dryRun) {
        process.stdout.write(`Parsed ${parsed.endpoints.length} requests from HAR:\n\n`);
        process.stdout.write(`Base URL: ${parsed.baseUrl}\n`);
        for (const stat of parsed.endpointStats) {
          process.stdout.write(
            `  ${stat.method} ${stat.normalizedPath} — ${stat.count} requests, avg ${stat.avgResponseTimeMs.toFixed(0)}ms\n`,
          );
        }
        return { exitCode: 0 };
      }

      const generator = new ScenarioGenerator({ apiKey: apiKey! });
      const result = await generator.fromHAR(parsed, genOptions);
      writeOutput(result.scriptContent, opts.output);
      writeTokenUsage(result);
      return { exitCode: 0, result };
    }

    if (opts.prompt) {
      if (opts.dryRun) {
        process.stdout.write(`Prompt: "${opts.prompt}"\n`);
        process.stdout.write('(dry-run: no AI call made)\n');
        return { exitCode: 0 };
      }

      const generator = new ScenarioGenerator({ apiKey: apiKey! });
      const result = await generator.fromPrompt(opts.prompt, genOptions);
      writeOutput(result.scriptContent, opts.output);
      writeTokenUsage(result);
      return { exitCode: 0, result };
    }

    return { exitCode: 1 };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Error: ${message}\n`);
    return { exitCode: 1 };
  }
}

function writeOutput(content: string, outputPath?: string): void {
  if (outputPath) {
    writeFileSync(resolve(outputPath), content, 'utf-8');
    process.stderr.write(`Script written to ${outputPath}\n`);
  } else {
    process.stdout.write(content + '\n');
  }
}

function writeTokenUsage(result: GenerationResult): void {
  const total = result.tokenUsage.promptTokens + result.tokenUsage.completionTokens;
  process.stderr.write(
    `Tokens used: ${result.tokenUsage.promptTokens} prompt + ${result.tokenUsage.completionTokens} completion = ${total} total\n`,
  );
}

export function createScenarioGenCommand(): Command {
  const cmd = new Command('scenario-gen')
    .description('Generate a test scenario from various sources')
    .option('--openapi <file>', 'Generate from OpenAPI 3.x spec (.yaml/.json)')
    .option('--har <file>', 'Generate from HAR file')
    .option('--prompt <text>', 'Generate from natural language description')
    .option('-o, --output <file>', 'Output file path (default: stdout)')
    .option('-l, --language <lang>', 'Script language: javascript (default), typescript, yaml', 'javascript')
    .option('--vus <count>', 'Target VU count for generated stages')
    .option('--duration <time>', 'Target duration for generated stages')
    .option('--think-time <seconds>', 'Think time between requests (default: 1)')
    .option('--focus <endpoints>', 'Comma-separated endpoint paths to focus on')
    .option('--no-thresholds', 'Do not generate threshold definitions')
    .option('--dry-run', 'Show parsed endpoints without generating script')
    .action(async (options: ScenarioGenOptions) => {
      const { exitCode } = await executeScenarioGen(options);
      process.exitCode = exitCode;
    });

  return cmd;
}
