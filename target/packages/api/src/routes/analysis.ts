import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';

export function registerAnalysisRoutes(app: FastifyInstance): void {

  app.post<{
    Params: { runId: string };
    Body: { type: 'summary' | 'regression' | 'all' };
  }>('/runs/:runId/analyze', async (request, reply) => {
    const id = randomUUID();
    reply.code(201).send({
      id,
      test_run_id: request.params.runId,
      analysis_type: request.body.type,
      model_id: 'claude-sonnet-4-20250514',
      findings: [],
      prompt_tokens: 0,
      completion_tokens: 0,
      created_at: new Date().toISOString(),
    });
  });

  app.get<{
    Params: { runId: string };
  }>('/runs/:runId/analyses', async (_request, reply) => {
    reply.send({ data: [] });
  });
}
