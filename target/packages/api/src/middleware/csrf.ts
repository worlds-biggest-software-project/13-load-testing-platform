import type { FastifyRequest, FastifyReply } from 'fastify';
import { randomBytes } from 'node:crypto';

const CSRF_COOKIE = 'csrf_token';
const CSRF_HEADER = 'x-csrf-token';

export function generateCSRFToken(): string {
  return randomBytes(32).toString('hex');
}

export async function csrfProtection(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;

  const auth = request.headers.authorization;
  if (auth?.startsWith('Bearer lt_')) return;

  const cookieToken = (request.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${CSRF_COOKIE}=`))
    ?.split('=')[1];

  const headerToken = request.headers[CSRF_HEADER] as string | undefined;

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    reply.code(403).send({ error: 'CSRF token mismatch', statusCode: 403 });
  }
}
