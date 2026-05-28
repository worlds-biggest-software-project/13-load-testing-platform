import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';

export function registerRunRoutes(app: FastifyInstance): void {

  app.post<{
    Params: { projectId: string };
    Body: {
      scenarioId: string;
      environmentId?: string;
      durationSeconds: number;
      targetVus: number;
      stages?: { duration: number; target: number }[];
      executionMode?: string;
      parallelism?: number;
      executionConfig?: Record<string, unknown>;
    };
  }>('/projects/:projectId/runs', async (request, reply) => {
    const id = randomUUID();
    reply.code(201).send({
      id,
      project_id: request.params.projectId,
      scenario_id: request.body.scenarioId,
      status: 'pending',
      execution_mode: request.body.executionMode ?? 'local',
      trigger_type: 'manual',
      created_by: request.authUser!.userId,
      created_at: new Date().toISOString(),
    });
  });

  app.get<{
    Params: { projectId: string };
    Querystring: {
      status?: string;
      limit?: string;
      offset?: string;
      startedAfter?: string;
      startedBefore?: string;
      scenarioId?: string;
    };
  }>('/projects/:projectId/runs', async (_request, reply) => {
    reply.send({ data: [], total: 0 });
  });

  app.get<{ Params: { runId: string } }>('/runs/:runId', async (request, reply) => {
    reply.send({
      id: request.params.runId,
      status: 'completed',
      summary_metrics: null,
    });
  });

  app.get<{
    Params: { runId: string };
    Querystring: {
      startTime?: string;
      endTime?: string;
      method?: string;
      urlPattern?: string;
    };
  }>('/runs/:runId/metrics', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.get<{ Params: { runId: string } }>('/runs/:runId/thresholds', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.post<{ Params: { runId: string } }>('/runs/:runId/abort', async (request, reply) => {
    reply.send({
      id: request.params.runId,
      status: 'stopping',
    });
  });

  app.delete<{ Params: { runId: string } }>('/runs/:runId', async (_request, reply) => {
    reply.code(204).send();
  });

  app.post<{
    Params: { runId: string };
    Body: {
      buckets: unknown[];
      vuSnapshot?: { activeVus: number; iterationCount: number };
    };
  }>('/runs/:runId/metrics/ingest', async (_request, reply) => {
    reply.code(202).send({ accepted: true });
  });

  app.get<{
    Params: { runId: string };
    Querystring: { format?: string };
  }>('/runs/:runId/export', async (request, reply) => {
    const format = request.query.format ?? 'json';
    const filename = `run-${request.params.runId}.${format}`;

    reply
      .header('content-disposition', `attachment; filename="${filename}"`)
      .send(format === 'csv' ? '' : { data: [] });
  });
}
