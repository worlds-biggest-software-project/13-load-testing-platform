import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildServer } from '../server.js';
import type { FastifyInstance } from 'fastify';

let app: FastifyInstance;

beforeAll(async () => {
  app = await buildServer({
    jwtSecret: 'test-secret-for-jwt-signing',
    databaseUrl: 'postgres://localhost:5433/loadtest',
    logLevel: 'silent',
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('Auth API', () => {
  it('registers a new user and returns a JWT token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: {
        email: 'test@example.com',
        password: 'password123',
        display_name: 'Test User',
        organization_name: 'Test Org',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.token).toBeDefined();
    expect(body.user.email).toBe('test@example.com');
    expect(body.organization.slug).toBe('test-org');
  });

  it('logs in and returns a JWT token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'test@example.com', password: 'password123' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toBeDefined();
    expect(body.user).toBeDefined();
  });

  it('creates a scoped API token', async () => {
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'test@example.com', password: 'password123' },
    });
    const { token } = loginRes.json();

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/tokens',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        name: 'CI Pipeline',
        scopes: ['run:create', 'run:read'],
        expiresIn: '90d',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.token).toMatch(/^lt_/);
    expect(body.scopes).toContain('run:create');
  });

  it('rejects requests without authorization header', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects',
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects invalid JWT tokens', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/projects',
      headers: { authorization: 'Bearer invalid.token.here' },
    });
    expect(res.statusCode).toBe(401);
  });
});
