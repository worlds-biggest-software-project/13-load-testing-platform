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
      email: 'metrics@example.com',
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

describe('Metric API', () => {
  it('ingests metric buckets (202 Accepted)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/runs/run-1/metrics/ingest',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        buckets: [{ method: 'GET', urlPattern: '/api/products', requestCount: 100 }],
        vuSnapshot: { activeVus: 50, iterationCount: 200 },
      },
    });
    expect(res.statusCode).toBe(202);
  });

  it('queries metrics for a run', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/run-1/metrics',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toBeDefined();
  });

  it('exports metrics as JSON with Content-Disposition', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/run-1/export?format=json',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
  });

  it('exports metrics as CSV', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/run-1/export?format=csv',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('.csv');
  });
});
