#!/usr/bin/env node

import { Command } from 'commander';
import { createRunCommand } from './commands/run.js';
import { createScenarioGenCommand } from './commands/scenario-gen.js';
import { createAnalyzeCommand } from './commands/analyze.js';

export const VERSION = '0.1.0';

/**
 * Creates the top-level CLI program.
 * Exported so tests can construct it without running `.parse()`.
 */
export function createProgram(): Command {
  const program = new Command();

  program
    .name('load-test')
    .description('AI-powered load testing platform')
    .version(VERSION);

  program.addCommand(createRunCommand());
  program.addCommand(createScenarioGenCommand());
  program.addCommand(createAnalyzeCommand());

  return program;
}

// Re-export submodules for programmatic use
export * from './commands/run.js';
export * from './commands/scenario-gen.js';
export * from './commands/analyze.js';
export * from './output/index.js';

// ---------------------------------------------------------------------------
// Main entry point — only runs when executed directly
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const program = createProgram();

  try {
    await program.parseAsync(process.argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Fatal error: ${message}\n`);
    process.exitCode = 1;
  }
}

// Detect if this module is being run directly (ESM)
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isDirectRun) {
  main();
}
