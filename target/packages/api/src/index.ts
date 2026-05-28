export const VERSION = '0.1.0';

export { buildServer, type ServerConfig } from './server.js';
export { authenticate, requireRole, hashToken, type AuthUser } from './middleware/auth.js';
export { getTenantId } from './middleware/tenant.js';
export { registerLogging } from './middleware/logging.js';
