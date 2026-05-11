export type Schedule = {
  id: string;
  project_id: string;
  scenario_id: string;
  environment_id?: string;
  name: string;
  cron_expression: string;
  timezone: string;
  enabled: boolean;
  run_config: Record<string, unknown>;
  last_run_at?: string;
  next_run_at?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type ApiToken = {
  id: string;
  organization_id: string;
  user_id: string;
  name: string;
  token_hash: string;
  token_prefix: string;
  scopes: string[];
  expires_at?: string;
  last_used_at?: string;
  created_at: string;
};

export type RunCost = {
  id: string;
  test_run_id: string;
  total_cost_usd: number;
  breakdown: Record<string, unknown>;
  created_at: string;
};
