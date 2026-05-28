import type { FastifyInstance } from 'fastify';
import { generateAPIToken, parseExpiresIn } from '../services/token-service.js';

export function registerTokenRoutes(app: FastifyInstance): void {
  app.get('/tokens', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.post<{
    Body: { name: string; scopes: string[]; expiresIn?: string };
  }>('/tokens', async (request, reply) => {
    const { name, scopes, expiresIn } = request.body;
    const { raw, hash, prefix } = generateAPIToken();

    reply.code(201).send({
      id: hash.slice(0, 16),
      token: raw,
      prefix,
      name,
      scopes,
      expiresAt: parseExpiresIn(expiresIn).toISOString(),
    });
  });

  app.delete<{ Params: { id: string } }>('/tokens/:id', async (_request, reply) => {
    reply.code(204).send();
  });
}
