import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './shared/db/prisma.js';
import { logger } from './shared/utils/logger.js';

const app = createApp();
const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  logger.info('API Miamzy démarrée', { port: info.port, docs: `http://localhost:${info.port}/docs` });
});

async function shutdown(signal: string) {
  logger.info('Arrêt en cours', { signal });
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
