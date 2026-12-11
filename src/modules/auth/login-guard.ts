import { createHash } from 'node:crypto';
import type { Context } from 'hono';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';
import { clientIp } from '../../shared/middleware/rate-limit.js';
import { redis } from '../../shared/redis.js';
import { logger } from '../../shared/utils/logger.js';

/**
 * Anti force brute sur la connexion (bloc 2, étape 6). Deux compteurs d'ÉCHECS dans Redis (partagés entre instances) :
 *  - par COMPTE (e-mail) : 5 échecs ⇒ compte bloqué 15 min, même pour le bon mot de passe ;
 *  - par IP : 20 échecs ⇒ IP bloquée 15 min (une machine qui essaie un mot de passe sur beaucoup de comptes).
 * Le compteur par compte existe aussi pour un e-mail inconnu : un compte bloqué ne révèle pas qu'il existe.
 */
const FAILURE_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
if current >= tonumber(ARGV[2]) then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return current
`;

const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 32);
const accountKey = (email: string) => `login:fail:account:${hash(email)}`; // l'e-mail n'est pas écrit en clair dans Redis
const ipKey = (ip: string) => `login:fail:ip:${ip}`;

/** « c***@miamzy.fr » : assez pour relier les échecs dans les journaux, sans y recopier l'adresse. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.charAt(0)}***@${domain}`;
}

export interface LoginAttempt {
  email: string;
  ip: string;
}

export const attemptOf = (c: Context, email: string): LoginAttempt => ({ email, ip: clientIp(c, env.TRUST_PROXY) });

const unavailable = () =>
  new AppError(503, 'LOGIN_UNAVAILABLE', 'La connexion est momentanément indisponible. Réessayez dans quelques instants.');

/** Refuse (429 + Retry-After) AVANT toute vérification du mot de passe si le compte ou l'IP est bloqué. */
export async function assertNotLocked(attempt: LoginAttempt, c: Context): Promise<void> {
  let results: [[number, number], [number, number]];
  try {
    const pipeline = redis.multi().get(accountKey(attempt.email)).pttl(accountKey(attempt.email)).get(ipKey(attempt.ip)).pttl(ipKey(attempt.ip));
    const raw = (await pipeline.exec()) ?? [];
    const values = raw.map(([error, value]) => {
      if (error) throw error;
      return Number(value ?? 0);
    });
    results = [
      [values[0] ?? 0, values[1] ?? 0],
      [values[2] ?? 0, values[3] ?? 0],
    ];
  } catch (error) {
    // Fail-CLOSED : sans compteur, la force brute redeviendrait possible. On refuse la connexion (503).
    logger.error('Connexion refusée : Redis injoignable (anti force brute)', { error: String(error) });
    throw unavailable();
  }
  const [[accountFailures, accountTtl], [ipFailures, ipTtl]] = results;
  const lockedMs = Math.max(accountFailures >= env.LOGIN_MAX_FAILURES ? accountTtl : 0, ipFailures >= env.LOGIN_IP_MAX_FAILURES ? ipTtl : 0);
  if (lockedMs > 0) {
    const retryAfter = Math.ceil(lockedMs / 1000);
    logger.warn('Connexion refusée : compte ou IP bloqué', { account: maskEmail(attempt.email), ip: attempt.ip, retryAfterSeconds: retryAfter });
    c.header('Retry-After', String(retryAfter));
    throw new AppError(429, 'TOO_MANY_LOGIN_ATTEMPTS', `Trop de tentatives de connexion. Réessayez dans ${Math.ceil(retryAfter / 60)} minute(s).`, {
      retryAfterSeconds: retryAfter,
    });
  }
}

/** Échec : incrémente les deux compteurs et JOURNALISE (jamais le mot de passe tenté). */
export async function recordFailure(attempt: LoginAttempt): Promise<void> {
  const lockMs = env.LOGIN_LOCK_SECONDS * 1000;
  try {
    const [accountFailures, ipFailures] = await Promise.all([
      redis.eval(FAILURE_SCRIPT, 1, accountKey(attempt.email), lockMs, env.LOGIN_MAX_FAILURES) as Promise<number>,
      redis.eval(FAILURE_SCRIPT, 1, ipKey(attempt.ip), lockMs, env.LOGIN_IP_MAX_FAILURES) as Promise<number>,
    ]);
    const context = { account: maskEmail(attempt.email), ip: attempt.ip, accountFailures, ipFailures };
    logger.warn('Échec de connexion', context);
    if (accountFailures === env.LOGIN_MAX_FAILURES) logger.warn('Compte bloqué après trop d’échecs', { ...context, lockSeconds: env.LOGIN_LOCK_SECONDS });
  } catch (error) {
    logger.error('Échec de connexion non comptabilisé : Redis injoignable', { account: maskEmail(attempt.email), ip: attempt.ip, error: String(error) });
  }
}

/** Succès : le compteur du COMPTE repart à zéro (pas celui de l'IP, qui peut viser d'autres comptes). */
export async function recordSuccess(attempt: LoginAttempt): Promise<void> {
  await redis.del(accountKey(attempt.email)).catch(() => undefined);
}
