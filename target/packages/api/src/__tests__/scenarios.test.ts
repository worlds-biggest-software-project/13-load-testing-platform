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
      email: 'scenarios@example.com',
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

describe('Scenario API', () => {
  it('creates a scenario with computed scriptHash and version 1', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/projects/proj-1/scenarios',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        name: 'Checkout Flow',
        scriptContent: 'export default function() {}',
        protocol: 'http',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.version).toBe(1);
    expect(body.script_hash).toBeDefined();
    expect(body.script_hash.length).toBe(64);
  });

  it('lists scenarios for a project', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects/proj-1/scenarios',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toBeDefined();
  });

  it('updates a scenario and increments version on script change', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/scenarios/scenario-1',
      headers: { authorization: `Bearer ${authToken}` },
      payload: { scriptContent: 'export default function() { /* updated */ }' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().version).toBe(2);
  });

  it('deletes a scenario', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/api/v1/scenarios/scenario-1',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(204);
  });
});
