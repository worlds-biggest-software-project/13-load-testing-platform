import type { FastifyRequest, FastifyReply } from 'fastify';
import { hashToken } from '../services/token-service.js';

export async function authenticateAPIToken(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer lt_')) return;

  const token = auth.slice(7);
  const tokenHash = hashToken(token);

  request.authUser = {
    userId: '',
    organizationId: '',
    role: 'member',
    tokenType: 'api_token',
    scopes: [],
  };
  void tokenHash;
}

export function requireScope(...requiredScopes: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.authUser || request.authUser.tokenType !== 'api_token') return;

    const userScopes = request.authUser.scopes ?? [];
    const hasScope = requiredScopes.every((s) => userScopes.includes(s));
    if (!hasScope) {
      reply.code(403).send({ error: 'Insufficient scopes', statusCode: 403 });
    }
  };
}
