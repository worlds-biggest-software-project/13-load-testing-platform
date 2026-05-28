import { describe, it, expect } from 'vitest';
import { createScenarioGenCommand } from '../scenario-gen.js';

function parseOpts(args: string[]) {
  const cmd = createScenarioGenCommand();
  cmd.exitOverride();
  cmd.parse(args, { from: 'user' });
  return cmd.opts();
}

describe('CLI scenario-gen command', () => {
  describe('command creation', () => {
    it('creates command with expected options', () => {
      const cmd = createScenarioGenCommand();
      expect(cmd.name()).toBe('scenario-gen');

      const optionNames = cmd.options.map((o) => o.long);
      expect(optionNames).toContain('--openapi');
      expect(optionNames).toContain('--har');
      expect(optionNames).toContain('--prompt');
      expect(optionNames).toContain('--output');
      expect(optionNames).toContain('--dry-run');
    });
  });

  describe('option validation', () => {
    it('accepts --openapi with a file path', () => {
      const opts = parseOpts(['--openapi', 'petstore.yaml', '--dry-run']);
      expect(opts.openapi).toBe('petstore.yaml');
    });

    it('accepts --har with a file path', () => {
      const opts = parseOpts(['--har', 'traffic.har', '--dry-run']);
      expect(opts.har).toBe('traffic.har');
    });

    it('accepts --prompt with a text description', () => {
      const opts = parseOpts(['--prompt', 'Test the /health endpoint', '--dry-run']);
      expect(opts.prompt).toBe('Test the /health endpoint');
    });

    it('accepts --output to specify output file', () => {
      const opts = parseOpts(['--prompt', 'test', '--output', 'out.js', '--dry-run']);
      expect(opts.output).toBe('out.js');
    });

    it('accepts --language option', () => {
      const opts = parseOpts(['--prompt', 'test', '--language', 'typescript', '--dry-run']);
      expect(opts.language).toBe('typescript');
    });

    it('accepts --vus and --duration options', () => {
      const opts = parseOpts(['--prompt', 'test', '--vus', '50', '--duration', '5m', '--dry-run']);
      expect(opts.vus).toBe('50');
      expect(opts.duration).toBe('5m');
    });

    it('accepts --dry-run flag', () => {
      const opts = parseOpts(['--openapi', 'spec.yaml', '--dry-run']);
      expect(opts.dryRun).toBe(true);
    });
  });
});
