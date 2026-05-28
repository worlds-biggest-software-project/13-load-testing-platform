import type { FastifyCorsOptions } from '@fastify/cors';

export function buildCorsConfig(allowedOrigins?: string[]): FastifyCorsOptions {
  if (!allowedOrigins || allowedOrigins.length === 0) {
    return { origin: true };
  }

  return {
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        cb(new Error('Not allowed by CORS'), false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}
