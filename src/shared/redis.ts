import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './utils/logger.js';

/** Client Redis partagé : les compteurs du rate limiting sont communs à toutes les instances de l'API. */
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 1,
  commandTimeout: 500,
  enableOfflineQueue: true,
});

redis.on('error', (error: Error) => logger.warn('Redis indisponible', { error: error.message }));
