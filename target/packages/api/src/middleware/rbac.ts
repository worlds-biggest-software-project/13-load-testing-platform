import type { FastifyRequest, FastifyReply } from 'fastify';
import type { AuthUser } from './auth.js';

type Permission = 'read' | 'write' | 'admin' | 'owner';

const rolePermissions: Record<AuthUser['role'], Permission[]> = {
  viewer: ['read'],
  member: ['read', 'write'],
  admin: ['read', 'write', 'admin'],
  owner: ['read', 'write', 'admin', 'owner'],
};

export function requirePermission(...permissions: Permission[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.authUser) {
      reply.code(401).send({ error: 'Not authenticated', statusCode: 401 });
      return;
    }

    const userPermissions = rolePermissions[request.authUser.role] ?? [];
    const hasAll = permissions.every((p) => userPermissions.includes(p));
    if (!hasAll) {
      reply.code(403).send({ error: 'Insufficient permissions', statusCode: 403 });
    }
  };
}
