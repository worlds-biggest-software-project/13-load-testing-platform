import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ScenarioGenerator } from '../scenario-generator.js';
import type { ParsedOpenAPI } from '../openapi-parser.js';
import type { ParsedHAR } from '../har-parser.js';

const mockAnthropicCreate = vi.fn();

vi.mock('@anthropic-ai/sdk', () => ({
  default: class MockAnthropic {
    messages = { create: mockAnthropicCreate };
  },
}));

function makeToolUseResponse(script: string, thresholds: string[] = []) {
  return {
    content: [
      {
        type: 'tool_use',
        id: 'call_1',
        name: 'generate_load_test_script',
        input: {
          script_content: script,
          script_language: 'javascript',
          scenario_name: 'Generated Test',
          thresholds,
          description: 'Auto-generated load test',
        },
      },
    ],
    usage: { input_tokens: 500, output_tokens: 300 },
  };
}

describe('ScenarioGenerator', () => {
  let generator: ScenarioGenerator;

  beforeEach(() => {
    vi.clearAllMocks();
    generator = new ScenarioGenerator({ apiKey: 'test-key' });
  });

  describe('OpenAPI → script', () => {
    it('generates a runnable script from parsed OpenAPI spec', async () => {
      const script = `export default function() { http.get('/pets'); }`;
      mockAnthropicCreate.mockResolvedValueOnce(makeToolUseResponse(script, ['http_req_duration{p(95)}<500']));

      const parsed: ParsedOpenAPI = {
        title: 'Petstore',
        version: '1.0.0',
        endpoints: [
          {
            method: 'GET',
            path: '/pets',
            operationId: 'listPets',
            summary: 'List pets',
          },
          {
            method: 'POST',
            path: '/pets',
            operationId: 'createPet',
            summary: 'Create a pet',
            requestBody: {
              contentType: 'application/json',
              properties: { name: { type: 'string' } },
              required: ['name'],
            },
          },
        ],
      };

      const result = await generator.fromOpenAPI(parsed);
      expect(result.scriptContent).toContain('http.get');
      expect(result.scriptLanguage).toBe('javascript');
      expect(result.tokenUsage.promptTokens).toBe(500);
      expect(result.tokenUsage.completionTokens).toBe(300);
      expect(result.thresholds).toContain('http_req_duration{p(95)}<500');
    });
  });

  describe('HAR → script', () => {
    it('generates a script from parsed HAR data', async () => {
      const script = `export default function() { http.get('/users'); http.post('/cart'); }`;
      mockAnthropicCreate.mockResolvedValueOnce(makeToolUseResponse(script));

      const parsed: ParsedHAR = {
        baseUrl: 'https://api.example.com',
        endpoints: [
          { method: 'GET', normalizedPath: '/users', originalUrl: 'https://api.example.com/users' },
          { method: 'POST', normalizedPath: '/cart', originalUrl: 'https://api.example.com/cart' },
        ],
        journey: [
          { method: 'GET', normalizedPath: '/users', originalUrl: 'https://api.example.com/users' },
          { method: 'POST', normalizedPath: '/cart', originalUrl: 'https://api.example.com/cart' },
        ],
        thinkTimes: [1.5],
        endpointStats: [
          { method: 'GET', normalizedPath: '/users', count: 3, avgResponseTimeMs: 120 },
          { method: 'POST', normalizedPath: '/cart', count: 1, avgResponseTimeMs: 250 },
        ],
      };

      const result = await generator.fromHAR(parsed);
      expect(result.scriptContent).toBeDefined();
      expect(result.source).toBe('har_file');
      expect(mockAnthropicCreate).toHaveBeenCalledTimes(1);
    });
  });

  describe('Natural language → script', () => {
    it('generates a script from a text prompt', async () => {
      const script = `export default function() { http.get('https://api.example.com/health'); }`;
      mockAnthropicCreate.mockResolvedValueOnce(makeToolUseResponse(script));

      const result = await generator.fromPrompt(
        'Generate a load test that hits /health endpoint at 100 RPS',
      );
      expect(result.scriptContent).toBeDefined();
      expect(result.source).toBe('openapi_spec');
      expect(mockAnthropicCreate).toHaveBeenCalledOnce();
    });
  });

  describe('includes thresholds and checks', () => {
    it('includes generated thresholds in the result', async () => {
      mockAnthropicCreate.mockResolvedValueOnce(
        makeToolUseResponse(
          `export default function() {}`,
          ['http_req_duration{p(95)}<500', 'http_req_failed<0.01'],
        ),
      );

      const result = await generator.fromPrompt('Simple test');
      expect(result.thresholds).toHaveLength(2);
      expect(result.thresholds).toContain('http_req_failed<0.01');
    });
  });

  describe('token usage tracking', () => {
    it('captures prompt and completion token counts', async () => {
      mockAnthropicCreate.mockResolvedValueOnce({
        content: [
          {
            type: 'tool_use',
            id: 'call_1',
            name: 'generate_load_test_script',
            input: {
              script_content: 'export default function() {}',
              script_language: 'javascript',
              scenario_name: 'Test',
              thresholds: [],
              description: 'Test',
            },
          },
        ],
        usage: { input_tokens: 1200, output_tokens: 800 },
      });

      const result = await generator.fromPrompt('Test');
      expect(result.tokenUsage.promptTokens).toBe(1200);
      expect(result.tokenUsage.completionTokens).toBe(800);
    });
  });

  describe('graceful degradation', () => {
    it('throws a descriptive error when API is unavailable', async () => {
      mockAnthropicCreate.mockRejectedValueOnce(new Error('Connection refused'));
      await expect(generator.fromPrompt('Test')).rejects.toThrow(/Connection refused/);
    });

    it('throws when response has no tool_use block', async () => {
      mockAnthropicCreate.mockResolvedValueOnce({
        content: [{ type: 'text', text: 'I cannot generate that' }],
        usage: { input_tokens: 100, output_tokens: 50 },
      });
      await expect(generator.fromPrompt('Test')).rejects.toThrow(/tool_use/i);
    });
  });
});
