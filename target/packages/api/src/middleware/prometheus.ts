import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

type MetricCounter = {
  name: string;
  help: string;
  labels: string[];
  values: Map<string, number>;
};

type MetricHistogram = {
  name: string;
  help: string;
  labels: string[];
  buckets: number[];
  observations: Map<string, number[]>;
};

const requestDuration: MetricHistogram = {
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labels: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  observations: new Map(),
};

const requestTotal: MetricCounter = {
  name: 'http_requests_total',
  help: 'Total HTTP requests',
  labels: ['method', 'route', 'status_code'],
  values: new Map(),
};

const activeRuns: { value: number } = { value: 0 };
const bucketsIngested: { value: number } = { value: 0 };
const aiTokensUsed: { value: number } = { value: 0 };

export function registerPrometheusMetrics(app: FastifyInstance): void {
  app.addHook('onResponse', (request: FastifyRequest, reply: FastifyReply) => {
    const duration = reply.elapsedTime / 1000;
    const key = `${request.method}|${request.routeOptions?.url ?? request.url}|${reply.statusCode}`;

    const existing = requestDuration.observations.get(key) ?? [];
    existing.push(duration);
    requestDuration.observations.set(key, existing);

    requestTotal.values.set(key, (requestTotal.values.get(key) ?? 0) + 1);
  });
}

export function formatPrometheusMetrics(): string {
  const lines: string[] = [];

  lines.push(`# HELP ${requestTotal.name} ${requestTotal.help}`);
  lines.push(`# TYPE ${requestTotal.name} counter`);
  for (const [key, value] of requestTotal.values) {
    const [method, route, statusCode] = key.split('|');
    lines.push(`${requestTotal.name}{method="${method}",route="${route}",status_code="${statusCode}"} ${value}`);
  }

  lines.push(`# HELP loadtest_active_runs Number of currently running tests`);
  lines.push(`# TYPE loadtest_active_runs gauge`);
  lines.push(`loadtest_active_runs ${activeRuns.value}`);

  lines.push(`# HELP loadtest_buckets_ingested_total Total metric buckets ingested`);
  lines.push(`# TYPE loadtest_buckets_ingested_total counter`);
  lines.push(`loadtest_buckets_ingested_total ${bucketsIngested.value}`);

  lines.push(`# HELP loadtest_ai_tokens_total Total AI tokens used`);
  lines.push(`# TYPE loadtest_ai_tokens_total counter`);
  lines.push(`loadtest_ai_tokens_total ${aiTokensUsed.value}`);

  return lines.join('\n') + '\n';
}

export function incrementActiveRuns(): void { activeRuns.value++; }
export function decrementActiveRuns(): void { activeRuns.value = Math.max(0, activeRuns.value - 1); }
export function addBucketsIngested(count: number): void { bucketsIngested.value += count; }
export function addAITokens(count: number): void { aiTokensUsed.value += count; }
