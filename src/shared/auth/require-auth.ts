import type { MiddlewareHandler } from 'hono';
import { verifyAccessToken, unauthorized } from './tokens.js';

/**
 * Authentification OBLIGATOIRE : appliquée à toute l'API après les deux routes publiques (inscription,
 * connexion). Une route ajoutée demain est donc fermée par défaut : il faut un jeton valide pour l'atteindre.
 */
export const requireAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header('authorization') ?? '';
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*)$/.exec(header);
  if (!header) {
    c.header('WWW-Authenticate', 'Bearer realm="miamzy"');
    throw unauthorized('AUTHENTICATION_REQUIRED', 'Authentification requise : envoyez « Authorization: Bearer <jeton> ».');
  }
  if (!match) {
    c.header('WWW-Authenticate', 'Bearer realm="miamzy", error="invalid_token"');
    throw unauthorized('INVALID_TOKEN', 'Jeton invalide.');
  }
  try {
    c.set('principal', await verifyAccessToken(match[1]!));
  } catch (error) {
    c.header('WWW-Authenticate', 'Bearer realm="miamzy", error="invalid_token"');
    throw error;
  }
  await next();
};
