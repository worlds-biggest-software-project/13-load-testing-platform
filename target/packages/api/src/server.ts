import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fjwt from '@fastify/jwt';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { registerHealthRoutes } from './routes/health.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerProjectRoutes } from './routes/projects.js';
import { registerScenarioRoutes } from './routes/scenarios.js';
import { registerRunRoutes } from './routes/runs.js';
import { registerMetricRoutes } from './routes/metrics.js';
import { registerCompareRoutes } from './routes/compare.js';
import { registerAnalysisRoutes } from './routes/analysis.js';
import { registerCostRoutes } from './routes/costs.js';
import { registerTokenRoutes } from './routes/tokens.js';
import { registerScheduleRoutes } from './routes/schedules.js';
import { registerTraceRoutes } from './routes/traces.js';
import { registerExportRoutes } from './routes/exports.js';
import { authenticate } from './middleware/auth.js';
import { authenticateAPIToken } from './middleware/token-auth.js';
import { registerLogging } from './middleware/logging.js';

export type ServerConfig = {
  port?: number;
  host?: string;
  jwtSecret: string;
  databaseUrl: string;
  redisUrl?: string;
  logLevel?: string;
};

export async function buildServer(config: ServerConfig): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: config.logLevel ?? 'info',
      transport:
        process.env.NODE_ENV === 'development'
          ? { target: 'pino-pretty' }
          : undefined,
    },
  });

  registerLogging(app);

  await app.register(cors, { origin: true });

  await app.register(fjwt, { secret: config.jwtSecret });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
    keyGenerator: (request) => {
      const auth = request.headers.authorization ?? '';
      if (auth.startsWith('Bearer lt_')) {
        return `token:${auth.slice(7, 18)}`;
      }
      return request.ip;
    },
  });

  await app.register(websocket);

  registerHealthRoutes(app, config);

  await app.register(
    async (api) => {
      registerAuthRoutes(api, config);

      api.addHook('onRequest', authenticateAPIToken);

      api.register(async (authed) => {
        authed.addHook('onRequest', authenticate);
        registerProjectRoutes(authed);
        registerScenarioRoutes(authed);
        registerRunRoutes(authed);
        registerMetricRoutes(authed);
        registerCompareRoutes(authed);
        registerAnalysisRoutes(authed);
        registerCostRoutes(authed);
        registerTokenRoutes(authed);
        registerScheduleRoutes(authed);
        registerTraceRoutes(authed);
        registerExportRoutes(authed);
      });
    },
    { prefix: '/api/v1' },
  );

  return app;
}
