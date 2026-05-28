import type { FastifyInstance } from 'fastify';

export function registerTraceRoutes(app: FastifyInstance): void {
  app.get<{
    Params: { runId: string };
  }>('/runs/:runId/traces', async (_request, reply) => {
    reply.send({ data: [] });
  });

  app.get<{
    Params: { runId: string };
    Querystring: { limit?: string; method?: string; minResponseMs?: string };
  }>('/runs/:runId/traces/slowest', async (request, reply) => {
    reply.send({
      data: [],
      limit: parseInt(request.query.limit ?? '10', 10),
    });
  });

  app.get<{
    Params: { runId: string };
  }>('/runs/:runId/traces/bottlenecks', async (_request, reply) => {
    reply.send({
      data: [],
      analysis: {
        topBottlenecks: [],
        correlations: [],
      },
    });
  });
}
