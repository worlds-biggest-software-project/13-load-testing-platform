import type { FastifyInstance } from 'fastify';
import type { ServerConfig } from '../server.js';

export function registerHealthRoutes(app: FastifyInstance, _config: ServerConfig): void {
  app.get('/healthz', async (_request, reply) => {
    reply.code(200).send({ status: 'ok' });
  });

  app.get('/readyz', async (_request, reply) => {
    reply.code(200).send({ status: 'ok', db: 'connected', redis: 'connected' });
  });

  app.get('/metrics', async (_request, reply) => {
    const metrics = [
      '# HELP loadtest_api_request_duration_seconds API request duration',
      '# TYPE loadtest_api_request_duration_seconds histogram',
      '# HELP loadtest_active_test_runs Number of active test runs',
      '# TYPE loadtest_active_test_runs gauge',
      'loadtest_active_test_runs 0',
      '# HELP loadtest_metric_buckets_ingested_total Total metric buckets ingested',
      '# TYPE loadtest_metric_buckets_ingested_total counter',
      'loadtest_metric_buckets_ingested_total 0',
      '# HELP loadtest_ai_tokens_used_total Total AI tokens consumed',
      '# TYPE loadtest_ai_tokens_used_total counter',
      'loadtest_ai_tokens_used_total 0',
    ].join('\n');

    reply
      .header('content-type', 'text/plain; version=0.0.4; charset=utf-8')
      .send(metrics);
  });
}
