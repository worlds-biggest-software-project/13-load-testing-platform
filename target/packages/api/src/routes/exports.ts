import type { FastifyInstance } from 'fastify';

export function registerExportRoutes(app: FastifyInstance): void {
  app.get<{
    Params: { projectId: string };
  }>('/projects/:projectId/exports', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.post<{
    Params: { projectId: string };
    Body: {
      type: 'prometheus' | 'grafana' | 'datadog';
      config: Record<string, unknown>;
    };
  }>('/projects/:projectId/exports', async (request, reply) => {
    reply.code(201).send({
      project_id: request.params.projectId,
      type: request.body.type,
      enabled: true,
      created_at: new Date().toISOString(),
    });
  });

  app.post<{
    Params: { runId: string };
    Body: { exportId: string };
  }>('/runs/:runId/export/push', async (request, reply) => {
    reply.code(202).send({
      run_id: request.params.runId,
      export_id: request.body.exportId,
      status: 'queued',
    });
  });
}
