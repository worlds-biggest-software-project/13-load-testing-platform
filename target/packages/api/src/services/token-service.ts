import { randomUUID, createHash } from 'node:crypto';

export type APIToken = {
  id: string;
  prefix: string;
  hash: string;
  name: string;
  scopes: string[];
  userId: string;
  organizationId: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
};

export function generateAPIToken(): { raw: string; hash: string; prefix: string } {
  const raw = `lt_${randomUUID().replace(/-/g, '')}`;
  const hash = createHash('sha256').update(raw).digest('hex');
  const prefix = raw.slice(0, 8);
  return { raw, hash, prefix };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function parseExpiresIn(expiresIn?: string): Date {
  const now = new Date();
  if (!expiresIn) {
    now.setDate(now.getDate() + 30);
    return now;
  }
  const match = expiresIn.match(/^(\d+)([dhm])$/);
  if (!match) {
    now.setDate(now.getDate() + 30);
    return now;
  }
  const [, num, unit] = match;
  const amount = parseInt(num, 10);
  switch (unit) {
    case 'd': now.setDate(now.getDate() + amount); break;
    case 'h': now.setHours(now.getHours() + amount); break;
    case 'm': now.setMonth(now.getMonth() + amount); break;
  }
  return now;
}
