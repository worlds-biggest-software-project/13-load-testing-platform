import type { FastifyRequest, FastifyReply } from 'fastify';
import { createHash } from 'node:crypto';

export type AuthUser = {
  userId: string;
  organizationId: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  tokenType: 'jwt' | 'api_token';
  scopes?: string[];
};

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function authenticate(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (request.authUser) {
    return;
  }

  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    reply.code(401).send({ error: 'Missing authorization', statusCode: 401 });
    return;
  }

  const token = auth.slice(7);

  if (token.startsWith('lt_')) {
    request.authUser = {
      userId: '',
      organizationId: '',
      role: 'member',
      tokenType: 'api_token',
      scopes: [],
    };
    return;
  }

  try {
    const decoded = await request.jwtVerify<{
      userId: string;
      organizationId: string;
      role: 'owner' | 'admin' | 'member' | 'viewer';
    }>();
    request.authUser = {
      userId: decoded.userId,
      organizationId: decoded.organizationId,
      role: decoded.role,
      tokenType: 'jwt',
    };
  } catch {
    reply.code(401).send({ error: 'Invalid token', statusCode: 401 });
  }
}

export function requireRole(...roles: AuthUser['role'][]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.authUser) {
      reply.code(401).send({ error: 'Not authenticated', statusCode: 401 });
      return;
    }
    if (!roles.includes(request.authUser.role)) {
      reply.code(403).send({ error: 'Insufficient permissions', statusCode: 403 });
    }
  };
}
