import { PrismaClient } from '@prisma/client';
import { env } from '../../config/env.js';

export const prisma = new PrismaClient({
  datasourceUrl: env.DATABASE_URL,
  log: [{ emit: 'event', level: 'query' }],
});

/**
 * Compteur des requêtes SQL envoyées par l'API. Sert à PROUVER (tests + preuves)
 * qu'une requête bloquée par le rate limiter n'atteint jamais PostgreSQL.
 */
export const sqlQueryLog = { count: 0, last: [] as string[] };

prisma.$on('query', (event) => {
  sqlQueryLog.count++;
  sqlQueryLog.last.push(event.query);
  if (sqlQueryLog.last.length > 20) sqlQueryLog.last.shift();
  if (env.LOG_LEVEL === 'debug') console.log(JSON.stringify({ level: 'debug', sql: event.query, durationMs: event.duration }));
});

export type Tx = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'>;
