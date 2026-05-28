import type { ParsedOpenAPI } from '../generators/openapi-parser.js';
import type { ParsedHAR } from '../generators/har-parser.js';
import type { GenerationOptions } from '../generators/scenario-generator.js';

export const TOOL_DEFINITION = {
  name: 'generate_load_test_script',
  description: 'Generate a complete, runnable load test script for the @loadtest/cli tool.',
  input_schema: {
    type: 'object' as const,
    properties: {
      script_content: {
        type: 'string',
        description: 'The complete load test script source code.',
      },
      script_language: {
        type: 'string',
        enum: ['javascript', 'typescript', 'yaml'],
        description: 'The programming language of the generated script.',
      },
      scenario_name: {
        type: 'string',
        description: 'A descriptive name for the test scenario.',
      },
      thresholds: {
        type: 'array',
        items: { type: 'string' },
        description: 'Threshold definitions (e.g. "http_req_duration{p(95)}<500").',
      },
      description: {
        type: 'string',
        description: 'Brief description of what this test does.',
      },
    },
    required: ['script_content', 'script_language', 'scenario_name', 'thresholds', 'description'],
  },
} as const;

function formatOptions(options: GenerationOptions): string {
  const parts: string[] = [];
  if (options.vus) parts.push(`Target VUs: ${options.vus}`);
  if (options.duration) parts.push(`Duration: ${options.duration}`);
  if (options.thinkTime) parts.push(`Think time between requests: ${options.thinkTime}s`);
  if (options.focusEndpoints?.length) {
    parts.push(`Focus on these endpoints: ${options.focusEndpoints.join(', ')}`);
  }
  if (options.includeThresholds === false) {
    parts.push('Do NOT generate threshold definitions.');
  }
  return parts.length > 0 ? `\n\nAdditional requirements:\n${parts.join('\n')}` : '';
}

export function buildOpenAPIPrompt(
  parsed: ParsedOpenAPI,
  options: GenerationOptions,
): string {
  const endpointList = parsed.endpoints
    .map((e) => {
      let line = `- ${e.method} ${e.path}`;
      if (e.summary) line += ` — ${e.summary}`;
      if (e.requestBody) line += ` [body: ${e.requestBody.contentType}]`;
      return line;
    })
    .join('\n');

  const securityInfo = parsed.securitySchemes
    ? `\nSecurity schemes: ${Object.entries(parsed.securitySchemes)
        .map(([name, s]) => `${name} (${s.type}${s.scheme ? '/' + s.scheme : ''})`)
        .join(', ')}`
    : '';

  return `Generate a load test script for the "${parsed.title}" API (v${parsed.version}).

The script must use the @loadtest/core runtime API:
- import { http, check, sleep } from '@loadtest/core';
- export const options = { stages: [...], thresholds: {...} };
- export default function() { ... }

Available endpoints:
${endpointList}
${securityInfo}

For POST/PUT endpoints, generate realistic sample request bodies based on the schema.
Include check() assertions for response status codes.
Add sleep() between requests to simulate realistic user behavior.${formatOptions(options)}

Use the generate_load_test_script tool to return the result.`;
}

export function buildHARPrompt(
  parsed: ParsedHAR,
  options: GenerationOptions,
): string {
  const journeySteps = parsed.journey
    .map((e, i) => {
      const thinkTime = i < parsed.thinkTimes.length ? ` (${parsed.thinkTimes[i].toFixed(1)}s pause after)` : '';
      return `${i + 1}. ${e.method} ${e.normalizedPath}${thinkTime}`;
    })
    .join('\n');

  const statsTable = parsed.endpointStats
    .map((s) => `- ${s.method} ${s.normalizedPath}: ${s.count} requests, avg ${s.avgResponseTimeMs.toFixed(0)}ms`)
    .join('\n');

  return `Generate a load test script that replays the following recorded user journey.

Base URL: ${parsed.baseUrl}

The script must use the @loadtest/core runtime API:
- import { http, check, sleep } from '@loadtest/core';
- export const options = { stages: [...], thresholds: {...} };
- export default function() { ... }

Recorded journey (in order):
${journeySteps}

Endpoint statistics:
${statsTable}

Preserve the request order and think times from the recording.
Include check() assertions for expected status codes.${formatOptions(options)}

Use the generate_load_test_script tool to return the result.`;
}

export function buildNLPrompt(
  text: string,
  options: GenerationOptions,
): string {
  return `Generate a load test script based on the following description:

"${text}"

The script must use the @loadtest/core runtime API:
- import { http, check, sleep } from '@loadtest/core';
- export const options = { stages: [...], thresholds: {...} };
- export default function() { ... }

Generate realistic request patterns based on the description.
Include check() assertions and sleep() for think time.
Add sensible default thresholds (p95 latency, error rate).${formatOptions(options)}

Use the generate_load_test_script tool to return the result.`;
}
