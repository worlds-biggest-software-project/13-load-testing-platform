export type Aggregation = 'p50' | 'p90' | 'p95' | 'p99' | 'avg' | 'max' | 'rate' | 'count';

export type ThresholdOperator = '<' | '<=' | '>' | '>=' | '==';

export type Threshold = {
  id: string;
  scenario_id: string;
  metric_name: string;
  aggregation: Aggregation;
  operator: ThresholdOperator;
  value: number;
  abort_on_fail: boolean;
  config: Record<string, unknown>;
  created_at: string;
};

export type ThresholdResult = {
  id: string;
  test_run_id: string;
  threshold_id: string;
  passed: boolean;
  actual_value: number;
  evaluated_at: string;
};
