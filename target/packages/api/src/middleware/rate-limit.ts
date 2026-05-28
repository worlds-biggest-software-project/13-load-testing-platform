import type { FastifyInstance } from 'fastify';

export function configureRateLimit(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    if (request.authUser?.organizationId) {
      const orgKey = `org:${request.authUser.organizationId}`;
      void orgKey;
    }
    void reply;
  });
}
