import { z } from 'zod';

export const ScriptLanguageSchema = z.enum(['javascript', 'typescript', 'yaml']);

export const ProtocolSchema = z.enum(['http', 'grpc', 'websocket', 'browser']);

export const SourceTypeSchema = z.enum(['openapi_spec', 'har_file', 'proto_file']);

export const ScenarioGenerationInfoSchema = z.object({
  source: SourceTypeSchema,
  model_id: z.string(),
  prompt_tokens: z.number().optional(),
  completion_tokens: z.number().optional(),
  generated_at: z.string(),
});

export const ScenarioSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  script_language: ScriptLanguageSchema,
  script_content: z.string(),
  script_hash: z.string(),
  version: z.number(),
  protocol: ProtocolSchema,
  protocol_config: z.record(z.string(), z.unknown()),
  generation_info: ScenarioGenerationInfoSchema.optional(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ScenarioSourceSchema = z.object({
  id: z.string(),
  scenario_id: z.string(),
  source_type: SourceTypeSchema,
  filename: z.string().optional(),
  content_type: z.string().optional(),
  source_data: z.record(z.string(), z.unknown()).optional(),
  source_raw: z.string().optional(),
  file_hash: z.string().optional(),
  created_at: z.string(),
});
