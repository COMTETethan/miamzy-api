import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { purgeExpiredIdempotencyKeys } from './modules/payments/idempotency.js';
import { env } from './config/env.js';
import { prisma } from './shared/db/prisma.js';
import { redis } from './shared/redis.js';
import { logger } from './shared/utils/logger.js';

const app = createApp();
const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  logger.info('API Miamzy démarrée', { port: info.port, docs: `http://localhost:${info.port}/docs` });
});

// Purge horaire des clés d'idempotence expirées (la durée de vie est IDEMPOTENCY_TTL_HOURS).
const purgeTimer = setInterval(() => {
  purgeExpiredIdempotencyKeys()
    .then((count) => count > 0 && logger.info('Clés d’idempotence expirées purgées', { count }))
    .catch((error: unknown) => logger.error('Échec de la purge des clés', { error: String(error) }));
}, 3600_000);
purgeTimer.unref();

async function shutdown(signal: string) {
  logger.info('Arrêt en cours', { signal });
  server.close();
  await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
