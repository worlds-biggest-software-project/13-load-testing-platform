import { z } from 'zod';

export const WorkerStatusSchema = z.enum([
  'pending',
  'provisioning',
  'ready',
  'running',
  'completed',
  'failed',
]);

export const ResourceUsageSchema = z.object({
  cpu_millicores: z.number().optional(),
  memory_mb: z.number().optional(),
  network_rx_bytes: z.number().optional(),
  network_tx_bytes: z.number().optional(),
});

export const WorkerSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  worker_index: z.number(),
  status: WorkerStatusSchema,
  vus_assigned: z.number(),
  runtime_config: z.record(z.string(), z.unknown()),
  resource_usage: ResourceUsageSchema.optional(),
  started_at: z.string().optional(),
  completed_at: z.string().optional(),
  error_message: z.string().optional(),
  created_at: z.string(),
  updated_at: z.string(),
});
