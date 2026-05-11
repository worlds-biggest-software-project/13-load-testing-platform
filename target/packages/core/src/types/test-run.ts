export type TestRunStatus = 'pending' | 'initializing' | 'running' | 'stopping' | 'completed' | 'failed' | 'cancelled';

export type ExecutionMode = 'local' | 'kubernetes' | 'lambda';

export type TriggerType = 'manual' | 'api' | 'schedule' | 'ci';

export type SummaryMetrics = {
  total_requests: number;
  total_errors: number;
  error_rate: number;
  rps: number;
  avg_ms: number;
  p50_ms: number;
  p90_ms: number;
  p95_ms: number;
  p99_ms: number;
  max_ms: number;
  duration_actual_seconds: number;
  peak_vus: number;
};

export type TriggerContext = {
  type: TriggerType;
  source?: string;
  branch?: string;
  commit?: string;
  pr_number?: number;
  schedule_id?: string;
};

export type TestRun = {
  id: string;
  project_id: string;
  scenario_id: string;
  environment_id?: string;
  organization_id: string;
  status: TestRunStatus;
  duration_seconds: number;
  target_vus: number;
  execution_mode: ExecutionMode;
  parallelism: number;
  execution_config: Record<string, unknown>;
  trigger_context: TriggerContext;
  started_at?: string;
  completed_at?: string;
  pass?: boolean;
  summary_metrics?: SummaryMetrics;
  created_at: string;
  updated_at: string;
};

export type Stage = {
  duration: number;
  target: number;
};
