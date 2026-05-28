import type { FastifyInstance } from 'fastify';

export function registerCostRoutes(app: FastifyInstance): void {
  app.get<{
    Params: { runId: string };
  }>('/runs/:runId/cost', async (request, reply) => {
    reply.send({
      run_id: request.params.runId,
      compute_cost_usd: 0,
      ai_cost_usd: 0,
      total_cost_usd: 0,
      breakdown: {
        workers: 0,
        duration_seconds: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
      },
    });
  });

  app.get<{
    Params: { projectId: string };
    Querystring: { period?: string };
  }>('/projects/:projectId/costs', async (request, reply) => {
    reply.send({
      project_id: request.params.projectId,
      period: request.query.period ?? '30d',
      total_cost_usd: 0,
      runs: 0,
      daily: [],
    });
  });

  app.get<{
    Params: { orgId: string };
    Querystring: { period?: string };
  }>('/organizations/:orgId/costs', async (request, reply) => {
    reply.send({
      organization_id: request.params.orgId,
      period: request.query.period ?? '30d',
      total_cost_usd: 0,
      projects: [],
    });
  });
}
