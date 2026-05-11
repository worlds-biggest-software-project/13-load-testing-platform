import { z } from 'zod';

export const AggregationSchema = z.enum([
  'p50',
  'p90',
  'p95',
  'p99',
  'avg',
  'max',
  'rate',
  'count',
]);

export const ThresholdOperatorSchema = z.enum(['<', '<=', '>', '>=', '==']);

export const ThresholdSchema = z.object({
  id: z.string(),
  scenario_id: z.string(),
  metric_name: z.string(),
  aggregation: AggregationSchema,
  operator: ThresholdOperatorSchema,
  value: z.number(),
  abort_on_fail: z.boolean(),
  config: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});

export const ThresholdResultSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  threshold_id: z.string(),
  passed: z.boolean(),
  actual_value: z.number(),
  evaluated_at: z.string(),
});
