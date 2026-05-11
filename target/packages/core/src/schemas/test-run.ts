import { z } from 'zod';

export const TestRunStatusSchema = z.enum([
  'pending',
  'initializing',
  'running',
  'stopping',
  'completed',
  'failed',
  'cancelled',
]);

export const ExecutionModeSchema = z.enum(['local', 'kubernetes', 'lambda']);

export const TriggerTypeSchema = z.enum(['manual', 'api', 'schedule', 'ci']);

export const SummaryMetricsSchema = z.object({
  total_requests: z.number(),
  total_errors: z.number(),
  error_rate: z.number(),
  rps: z.number(),
  avg_ms: z.number(),
  p50_ms: z.number(),
  p90_ms: z.number(),
  p95_ms: z.number(),
  p99_ms: z.number(),
  max_ms: z.number(),
  duration_actual_seconds: z.number(),
  peak_vus: z.number(),
});

export const TriggerContextSchema = z.object({
  type: TriggerTypeSchema,
  source: z.string().optional(),
  branch: z.string().optional(),
  commit: z.string().optional(),
  pr_number: z.number().optional(),
  schedule_id: z.string().optional(),
});

export const TestRunSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  scenario_id: z.string(),
  environment_id: z.string().optional(),
  organization_id: z.string(),
  status: TestRunStatusSchema,
  duration_seconds: z.number(),
  target_vus: z.number(),
  execution_mode: ExecutionModeSchema,
  parallelism: z.number(),
  execution_config: z.record(z.string(), z.unknown()),
  trigger_context: TriggerContextSchema,
  started_at: z.string().optional(),
  completed_at: z.string().optional(),
  pass: z.boolean().optional(),
  summary_metrics: SummaryMetricsSchema.optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const StageSchema = z.object({
  duration: z.number(),
  target: z.number(),
});
