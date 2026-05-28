import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';

export function registerProjectRoutes(app: FastifyInstance): void {

  app.get('/projects', async (request, reply) => {
    reply.send({ data: [], total: 0 });
  });

  app.post<{
    Body: { name: string; description?: string };
  }>('/projects', async (request, reply) => {
    const { name, description } = request.body;
    const id = randomUUID();
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    reply.code(201).send({
      id,
      organization_id: request.authUser!.organizationId,
      name,
      slug,
      description: description ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });

  app.get<{ Params: { id: string } }>('/projects/:id', async (request, reply) => {
    const { id } = request.params;
    reply.send({
      id,
      organization_id: request.authUser!.organizationId,
      name: 'Project',
      slug: 'project',
      description: null,
      environment_count: 0,
      last_run: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });
}
