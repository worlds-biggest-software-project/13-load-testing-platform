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
      email: 'tokens@example.com',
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

describe('API Token Management', () => {
  it('creates a scoped API token with lt_ prefix', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/tokens',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        name: 'CI Token',
        scopes: ['run:create', 'run:read'],
        expiresIn: '90d',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.token).toMatch(/^lt_/);
    expect(body.scopes).toContain('run:create');
  });

  it('authenticates with API token', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/tokens',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { name: 'Auth Token', scopes: ['run:read'] },
    });
    const apiToken = createRes.json().token;

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects',
      headers: { authorization: `Bearer ${apiToken}` },
    });
    expect(res.statusCode).toBe(200);
  });

  it('rejects requests without authorization', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects',
    });
    expect(res.statusCode).toBe(401);
  });
});
