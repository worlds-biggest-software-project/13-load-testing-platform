import { z } from 'zod';

export const TraceContextSchema = z.object({
  trace_id: z.string(),
  span_id: z.string(),
  parent_span_id: z.string().optional(),
  attributes: z.record(z.string(), z.unknown()),
  bottleneck: z
    .object({
      service: z.string(),
      operation: z.string(),
      duration_ms: z.number(),
    })
    .optional(),
});

export const TraceSampleSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  method: z.string(),
  url: z.string(),
  response_time_ms: z.number(),
  sampled_at: z.string(),
  trace_context: TraceContextSchema,
  created_at: z.string(),
});
