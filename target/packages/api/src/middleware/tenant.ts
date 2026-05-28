import type { FastifyRequest } from 'fastify';

export function getTenantId(request: FastifyRequest): string {
  const orgId = request.authUser?.organizationId;
  if (!orgId) {
    throw new Error('No organization context');
  }
  return orgId;
}
