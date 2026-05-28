import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildServer } from '../server.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;
let authToken: string;

beforeAll(async () => {
  app = await buildServer({
    jwtSecret: 'test-secret-for-jwt-signing',
    databaseUrl: 'postgres://localhost:5433/loadtest',
    logLevel: 'silent',
  });
  await app.ready();

  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: {
      email: 'compare@example.com',
      password: 'password123',
      display_name: 'Test',
      organization_name: 'Test',
    },
  });
  authToken = res.json().token;
});

afterAll(async () => {
  await app.close();
});

describe('Compare API', () => {
  it('returns comparison data with verdict', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/run-1/compare',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.currentRunId).toBe('run-1');
    expect(body.overall.verdict).toBeDefined();
    expect(['regression', 'improvement', 'stable']).toContain(body.overall.verdict);
  });

  it('accepts explicit baseline parameter', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/run-2/compare?baseline=run-1',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.baselineRunId).toBe('run-1');
  });
});
