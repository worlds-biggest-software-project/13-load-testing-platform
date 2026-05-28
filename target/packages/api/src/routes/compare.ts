import type { FastifyInstance } from 'fastify';

export function registerCompareRoutes(app: FastifyInstance): void {

  app.get<{
    Params: { runId: string };
    Querystring: { baseline?: string };
  }>('/runs/:runId/compare', async (request, reply) => {
    const currentRunId = request.params.runId;
    const baselineRunId = request.query.baseline ?? 'auto-selected';

    reply.send({
      currentRunId,
      baselineRunId,
      endpoints: [],
      overall: {
        avgMsChange: 0,
        p95MsChange: 0,
        errorRateChange: 0,
        rpsChange: 0,
        verdict: 'stable',
      },
    });
  });
}
