import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';

export function registerLogging(app: FastifyInstance): void {
  app.addHook('onRequest', async (request) => {
    (request as unknown as Record<string, unknown>).requestId = request.id ?? randomUUID();
  });

  app.addHook('onResponse', async (request, reply) => {
    const orgId = request.authUser?.organizationId ?? 'anonymous';
    request.log.info(
      {
        requestId: request.id,
        organizationId: orgId,
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: reply.elapsedTime,
      },
      'request completed',
    );
  });
}
