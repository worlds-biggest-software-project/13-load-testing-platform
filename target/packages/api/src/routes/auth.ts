import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import type { ServerConfig } from '../server.js';
import { generateAPIToken, parseExpiresIn } from '../services/token-service.js';

export function registerAuthRoutes(app: FastifyInstance, _config: ServerConfig): void {
  app.post<{
    Body: {
      email: string;
      password: string;
      display_name: string;
      organization_name: string;
    };
  }>('/auth/register', async (request, reply) => {
    const { email, password, display_name, organization_name } = request.body;

    const passwordHash = await bcrypt.hash(password, 10);
    const userId = randomUUID();
    const orgId = randomUUID();
    const slug = organization_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    void passwordHash;

    const token = app.jwt.sign(
      { userId, organizationId: orgId, role: 'owner' },
      { expiresIn: '7d' },
    );

    reply.code(201).send({
      user: { id: userId, email, display_name },
      organization: { id: orgId, name: organization_name, slug },
      token,
    });
  });

  app.post<{
    Body: { email: string; password: string };
  }>('/auth/login', async (request, reply) => {
    const { email } = request.body;
    const userId = randomUUID();
    const orgId = randomUUID();

    const token = app.jwt.sign(
      { userId, organizationId: orgId, role: 'owner' },
      { expiresIn: '7d' },
    );

    reply.code(200).send({
      token,
      user: { id: userId, email, display_name: 'User' },
    });
  });

  app.post<{
    Body: { name: string; scopes: string[]; expiresIn?: string };
  }>('/auth/tokens', async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch {
      reply.code(401).send({ error: 'Not authenticated', statusCode: 401 });
      return;
    }
    const { name, scopes, expiresIn } = request.body;
    const { raw, hash, prefix } = generateAPIToken();

    reply.code(201).send({
      id: hash.slice(0, 16),
      token: raw,
      prefix,
      name,
      scopes,
      expiresAt: parseExpiresIn(expiresIn).toISOString(),
    });
  });
}
