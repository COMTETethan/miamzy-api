import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context, MiddlewareHandler } from 'hono';
import type { Redis } from 'ioredis';
import { errorResponse } from '../errors/error-response.js';
import { logger } from '../utils/logger.js';

/**
 * Fenêtre fixe atomique côté Redis : INCR + expiration posée à la 1re requête de la fenêtre.
 * Le script Lua s'exécute en une seule opération : deux instances de l'API ne peuvent pas
 * « rater » un incrément l'une de l'autre.
 * Retourne { nombre de requêtes dans la fenêtre, millisecondes restantes }.
 */
const FIXED_WINDOW_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
return { current, ttl }
`;

export interface RateLimitOptions {
  redis: Redis;
  max: number;
  windowSeconds: number;
  trustProxy: boolean;
  keyPrefix?: string;
  /** Identifiant compté (défaut : l'adresse IP). Permet de limiter par livreur, par utilisateur, etc. */
  identify?: (c: Context) => string;
  /** Faux pour un limiteur « filet » placé derrière un autre : seul le limiteur principal informe le client. */
  exposeHeaders?: boolean;
}

/** IP du client : X-Forwarded-For seulement derrière un proxy de confiance, sinon l'adresse TCP. */
export function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwarded) return forwarded;
  }
  try {
    // « ::ffff:1.2.3.4 » (IPv4 vue par une socket IPv6) et « 1.2.3.4 » sont le même client.
    return (getConnInfo(c).remote.address ?? 'unknown').replace(/^::ffff:/, '');
  } catch {
    return 'unknown';
  }
}

export function rateLimit(options: RateLimitOptions): MiddlewareHandler {
  const { redis, max, windowSeconds, trustProxy, keyPrefix = 'ratelimit', identify, exposeHeaders = true } = options;
  const windowMs = windowSeconds * 1000;

  return async (c, next) => {
    const key = `${keyPrefix}:${identify ? identify(c) : `ip:${clientIp(c, trustProxy)}`}`;
    let count: number;
    let ttlMs: number;
    try {
      [count, ttlMs] = (await redis.eval(FIXED_WINDOW_SCRIPT, 1, key, windowMs)) as [number, number];
    } catch (error) {
      // Redis en panne : on laisse passer (fail-open) plutôt que de rendre toute l'API indisponible.
      logger.warn('Rate limiting désactivé : Redis injoignable', { error: String(error) });
      return next();
    }

    const resetSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
    if (exposeHeaders) {
      c.header('RateLimit-Limit', String(max));
      c.header('RateLimit-Remaining', String(Math.max(0, max - count)));
      c.header('RateLimit-Reset', String(resetSeconds));
    }

    if (count > max) {
      c.header('Retry-After', String(resetSeconds));
      // On s'arrête ICI : ni route métier, ni PostgreSQL.
      return errorResponse(c, 429, 'RATE_LIMIT_EXCEEDED', `Trop de requêtes. Réessayez dans ${resetSeconds} secondes.`, {
        limit: max,
        windowSeconds,
        retryAfterSeconds: resetSeconds,
      });
    }
    return next();
  };
}
