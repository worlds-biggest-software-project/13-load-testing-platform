export type Project = {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description?: string;
  config: Record<string, unknown>;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type Environment = {
  id: string;
  project_id: string;
  name: string;
  base_url: string;
  config: Record<string, unknown>;
  created_at: string;
};
