import { z } from 'zod';

export const AnalysisTypeSchema = z.enum([
  'summary',
  'bottleneck',
  'regression',
  'capacity_plan',
]);

export const SeveritySchema = z.enum(['critical', 'warning', 'info']);

export const FindingTypeSchema = z.enum([
  'bottleneck',
  'anomaly',
  'regression',
  'optimization',
  'capacity',
]);

export const AIFindingSchema = z.object({
  type: FindingTypeSchema,
  severity: SeveritySchema,
  title: z.string(),
  description: z.string(),
  metric: z.string().optional(),
  evidence: z.record(z.string(), z.unknown()).optional(),
  recommendation: z.string().optional(),
});

export const AIAnalysisSchema = z.object({
  id: z.string(),
  test_run_id: z.string(),
  analysis_type: AnalysisTypeSchema,
  model_id: z.string(),
  prompt_tokens: z.number().optional(),
  completion_tokens: z.number().optional(),
  output: z.object({
    summary: z.string(),
    findings: z.array(AIFindingSchema),
    capacity_estimate: z.record(z.string(), z.unknown()).optional(),
  }),
  created_at: z.string(),
});
