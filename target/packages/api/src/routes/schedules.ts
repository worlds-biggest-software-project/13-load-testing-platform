import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';

export function registerScheduleRoutes(app: FastifyInstance): void {
  app.get<{
    Params: { projectId: string };
  }>('/projects/:projectId/schedules', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.post<{
    Params: { projectId: string };
    Body: {
      scenarioId: string;
      cron: string;
      enabled?: boolean;
      durationSeconds?: number;
      targetVus?: number;
    };
  }>('/projects/:projectId/schedules', async (request, reply) => {
    const id = randomUUID();
    reply.code(201).send({
      id,
      project_id: request.params.projectId,
      scenario_id: request.body.scenarioId,
      cron: request.body.cron,
      enabled: request.body.enabled ?? true,
      created_at: new Date().toISOString(),
    });
  });

  app.put<{
    Params: { scheduleId: string };
    Body: { enabled?: boolean; cron?: string };
  }>('/schedules/:scheduleId', async (request, reply) => {
    reply.send({
      id: request.params.scheduleId,
      enabled: request.body.enabled,
      cron: request.body.cron,
      updated_at: new Date().toISOString(),
    });
  });

  app.post<{
    Params: { scheduleId: string };
  }>('/schedules/:scheduleId/trigger', async (request, reply) => {
    reply.code(202).send({
      schedule_id: request.params.scheduleId,
      triggered: true,
    });
  });

  app.delete<{
    Params: { scheduleId: string };
  }>('/schedules/:scheduleId', async (_request, reply) => {
    reply.code(204).send();
  });
}
