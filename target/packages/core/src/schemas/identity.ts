import { z } from 'zod';

export const MemberRoleSchema = z.enum(['owner', 'admin', 'member', 'viewer']);

export const OrganizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  settings: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  updated_at: z.string(),
});

export const UserSchema = z.object({
  id: z.string(),
  email: z.string(),
  display_name: z.string(),
  password_hash: z.string().optional(),
  auth_config: z.record(z.string(), z.unknown()),
  preferences: z.record(z.string(), z.unknown()),
  created_at: z.string(),
  updated_at: z.string(),
});

export const OrganizationMemberSchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  user_id: z.string(),
  role: MemberRoleSchema,
  permissions: z.array(z.string()),
  joined_at: z.string(),
});
