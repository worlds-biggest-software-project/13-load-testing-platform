import { z } from 'zod';

export const ProjectSchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().optional(),
  config: z.record(z.string(), z.unknown()),
  created_by: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const EnvironmentSchema = z.object({
  id: z.string(),
  project_id: z.string(),
  name: z.string(),
  base_url: z.string(),
  config: z.record(z.string(), z.unknown()),
  created_at: z.string(),
});
