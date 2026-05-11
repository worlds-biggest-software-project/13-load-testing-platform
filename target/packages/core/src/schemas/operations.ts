import { z } from 'zod';

export const ScheduleSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  scenario_id: z.string(),
  environment_id: z.string().optional(),
  name: z.string(),
  cron_expression: z.string(),
  timezone: z.string(),
  enabled: z.boolean(),
  run_config: z.record(z.string(), z.unknown()),
  last_run_at: z.string().optional(),
  next_run_at: z.string().optional(),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const ApiTokenSchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  user_id: z.string(),
  name: z.string(),
  token_hash: z.string(),
  token_prefix: z.string(),
  scopes: z.array(z.string()),
  expires_at: z.string().optional(),
  last_used_at: z.string().optional(),
  created_at: z.string(),
});

export const RunCostSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  total_cost_usd: z.number(),
  breakdown: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});
