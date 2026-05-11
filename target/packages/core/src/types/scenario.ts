export type ScriptLanguage = 'javascript' | 'typescript' | 'yaml';

export type Protocol = 'http' | 'grpc' | 'websocket' | 'browser';

export type SourceType = 'openapi_spec' | 'har_file' | 'proto_file';

export type ScenarioGenerationInfo = {
  source: SourceType;
  model_id: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  generated_at: string;
};

export type Scenario = {
  id: string;
  project_id: string;
  name: string;
  description?: string;
  script_language: ScriptLanguage;
  script_content: string;
  script_hash: string;
  version: number;
  protocol: Protocol;
  protocol_config: Record<string, unknown>;
  generation_info?: ScenarioGenerationInfo;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ScenarioSource = {
  id: string;
  scenario_id: string;
  source_type: SourceType;
  filename?: string;
  content_type?: string;
  source_data?: Record<string, unknown>;
  source_raw?: string;
  file_hash?: string;
  created_at: string;
};
