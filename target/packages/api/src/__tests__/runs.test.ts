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
      email: 'runs@example.com',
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

describe('Test Run API', () => {
  it('creates a test run', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/projects/test-project/runs',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        scenarioId: 'test-scenario',
        durationSeconds: 60,
        targetVus: 10,
        stages: [{ duration: 60, target: 10 }],
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.status).toBe('pending');
    expect(body.id).toBeDefined();
  });

  it('lists test runs', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects/test-project/runs',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data).toBeDefined();
    expect(typeof body.total).toBe('number');
  });

  it('gets a test run by ID', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/runs/test-run-id',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().id).toBe('test-run-id');
  });

  it('aborts a test run', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/runs/test-run-id/abort',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('stopping');
  });

  it('deletes a test run', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/v1/runs/test-run-id',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(204);
  });
});
