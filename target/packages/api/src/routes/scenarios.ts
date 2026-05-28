import type { FastifyInstance } from 'fastify';
import { randomUUID, createHash } from 'node:crypto';

export function registerScenarioRoutes(app: FastifyInstance): void {

  app.get<{
    Params: { projectId: string };
    Querystring: { limit?: string; offset?: string };
  }>('/projects/:projectId/scenarios', async (_request, reply) => {
    reply.send({ data: [], total: 0 });
  });

  app.post<{
    Params: { projectId: string };
    Body: {
      name: string;
      description?: string;
      scriptLanguage?: string;
      scriptContent: string;
      protocol?: string;
      protocolConfig?: Record<string, unknown>;
    };
  }>('/projects/:projectId/scenarios', async (request, reply) => {
    const { name, description, scriptLanguage, scriptContent, protocol, protocolConfig } =
      request.body;
    const id = randomUUID();
    const scriptHash = createHash('sha256').update(scriptContent).digest('hex');

    reply.code(201).send({
      id,
      project_id: request.params.projectId,
      name,
      description: description ?? null,
      script_language: scriptLanguage ?? 'javascript',
      script_content: scriptContent,
      script_hash: scriptHash,
      version: 1,
      protocol: protocol ?? 'http',
      protocol_config: protocolConfig ?? {},
      generation_info: null,
      created_by: request.authUser!.userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  });

  app.get<{ Params: { id: string } }>('/scenarios/:id', async (request, reply) => {
    reply.send({
      id: request.params.id,
      name: 'Scenario',
      script_content: '',
      version: 1,
    });
  });

  app.put<{
    Params: { id: string };
    Body: { scriptContent?: string; name?: string; description?: string };
  }>('/scenarios/:id', async (request, reply) => {
    const updates: Record<string, unknown> = {
      id: request.params.id,
      updated_at: new Date().toISOString(),
    };

    if (request.body.scriptContent) {
      updates.script_content = request.body.scriptContent;
      updates.script_hash = createHash('sha256')
        .update(request.body.scriptContent)
        .digest('hex');
      updates.version = 2;
    }

    reply.send(updates);
  });

  app.delete<{ Params: { id: string } }>('/scenarios/:id', async (_request, reply) => {
    reply.code(204).send();
  });
}
