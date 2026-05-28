import Anthropic from '@anthropic-ai/sdk';
import type { SourceType } from '@loadtest/core';
import type { ParsedOpenAPI } from './openapi-parser.js';
import type { ParsedHAR } from './har-parser.js';
import {
  buildOpenAPIPrompt,
  buildHARPrompt,
  buildNLPrompt,
  TOOL_DEFINITION,
} from '../prompts/scenario-gen-prompts.js';

export type GenerationOptions = {
  language?: 'javascript' | 'typescript' | 'yaml';
  vus?: number;
  duration?: string;
  thinkTime?: number;
  focusEndpoints?: string[];
  includeThresholds?: boolean;
};

export type TokenUsage = {
  promptTokens: number;
  completionTokens: number;
};

export type GenerationResult = {
  scriptContent: string;
  scriptLanguage: string;
  scenarioName: string;
  description: string;
  thresholds: string[];
  source: SourceType;
  tokenUsage: TokenUsage;
};

export type ScenarioGeneratorConfig = {
  apiKey: string;
  model?: string;
};

export class ScenarioGenerator {
  private client: Anthropic;
  private model: string;

  constructor(config: ScenarioGeneratorConfig) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.model = config.model ?? 'claude-sonnet-4-20250514';
  }

  async fromOpenAPI(
    parsed: ParsedOpenAPI,
    options: GenerationOptions = {},
  ): Promise<GenerationResult> {
    const prompt = buildOpenAPIPrompt(parsed, options);
    return this.generate(prompt, 'openapi_spec', options);
  }

  async fromHAR(
    parsed: ParsedHAR,
    options: GenerationOptions = {},
  ): Promise<GenerationResult> {
    const prompt = buildHARPrompt(parsed, options);
    return this.generate(prompt, 'har_file', options);
  }

  async fromPrompt(
    text: string,
    options: GenerationOptions = {},
  ): Promise<GenerationResult> {
    const prompt = buildNLPrompt(text, options);
    return this.generate(prompt, 'openapi_spec', options);
  }

  private async generate(
    prompt: string,
    source: SourceType,
    options: GenerationOptions,
  ): Promise<GenerationResult> {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      tools: [TOOL_DEFINITION],
      messages: [{ role: 'user', content: prompt }],
    });

    const toolUse = response.content.find(
      (block) => block.type === 'tool_use',
    );

    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error(
        'AI response did not contain a tool_use block. The model may have refused or failed to generate a script.',
      );
    }

    const input = toolUse.input as {
      script_content: string;
      script_language: string;
      scenario_name: string;
      thresholds: string[];
      description: string;
    };

    return {
      scriptContent: input.script_content,
      scriptLanguage: input.script_language ?? options.language ?? 'javascript',
      scenarioName: input.scenario_name ?? 'Generated Load Test',
      description: input.description ?? '',
      thresholds: input.thresholds ?? [],
      source,
      tokenUsage: {
        promptTokens: response.usage.input_tokens,
        completionTokens: response.usage.output_tokens,
      },
    };
  }
}
