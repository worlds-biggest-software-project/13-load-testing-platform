import { z } from 'zod';

export const MetricBucketSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  bucket_start: z.string(),
  bucket_seconds: z.number(),
  method: z.string().optional(),
  url_pattern: z.string().optional(),
  status_code: z.number().optional(),
  protocol: z.string(),
  request_count: z.number(),
  error_count: z.number(),
  avg_ms: z.number().optional(),
  p50_ms: z.number().optional(),
  p90_ms: z.number().optional(),
  p95_ms: z.number().optional(),
  p99_ms: z.number().optional(),
  min_ms: z.number().optional(),
  max_ms: z.number().optional(),
  protocol_metrics: z.record(z.string(), z.unknown()).optional(),
  active_vus: z.number().optional(),
  created_at: z.string(),
});
