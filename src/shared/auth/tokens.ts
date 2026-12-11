import { sign, verify } from 'hono/jwt';
import { JwtTokenExpired } from 'hono/utils/jwt/types';
import { env } from '../../config/env.js';
import { prisma } from '../db/prisma.js';
import { AppError } from '../errors/app-error.js';
import type { Principal, Role, Scope } from './principal.js';

/** Un seul algorithme accepté, fixé côté serveur : l'en-tête « alg » du jeton n'est jamais cru. */
const ALG = 'HS256';
const ISSUER = 'miamzy-api';
const ROLES: readonly Role[] = ['CLIENT', 'COURIER', 'ADMIN'];
const SCOPES: readonly Scope[] = ['orders:read'];

export const unauthorized = (code: string, message: string) => new AppError(401, code, message);

/**
 * Contenu du jeton : identifiant, rôle, dates. Rien d'autre — ni e-mail, ni nom, ni mot de passe :
 * un JWT est seulement encodé en base64, tout le monde peut le lire.
 */
export async function signAccessToken(user: { id: string; role: Role }, ttlSeconds = env.JWT_TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: user.id, role: user.role, typ: 'access', iss: ISSUER, iat: now, exp: now + ttlSeconds, jti: crypto.randomUUID() };
  return { accessToken: await sign(payload, env.JWT_SECRET, ALG), tokenType: 'Bearer' as const, expiresIn: ttlSeconds };
}

/**
 * VÉRIFIE (et pas seulement lit) le jeton : signature HMAC avec notre clé, algorithme imposé (HS256 —
 * un jeton « alg: none » ou signé avec une autre clé est refusé), émetteur, expiration OBLIGATOIRE.
 */
export async function verifyAccessToken(token: string): Promise<Principal> {
  let payload: Record<string, unknown>;
  try {
    payload = await verify(token, env.JWT_SECRET, { alg: ALG, iss: ISSUER });
  } catch (error) {
    if (error instanceof JwtTokenExpired) throw unauthorized('TOKEN_EXPIRED', 'Le jeton a expiré : reconnectez-vous.');
    throw unauthorized('INVALID_TOKEN', 'Jeton invalide.');
  }
  const { sub, role, typ, exp } = payload;
  if (typeof exp !== 'number') throw unauthorized('INVALID_TOKEN', 'Jeton invalide.');
  if (typ === 'partner') return verifyPartnerClaims(payload);
  if (typ !== 'access' || typeof sub !== 'string' || !ROLES.includes(role as Role)) {
    throw unauthorized('INVALID_TOKEN', 'Jeton invalide.');
  }
  return { kind: 'user', userId: sub, role: role as Role };
}

/**
 * Jeton PARTENAIRE (étape 10) : en plus de la signature, on vérifie en base qu'il n'a pas été RÉVOQUÉ.
 * C'est ce qui permet de couper l'accès d'un partenaire tout de suite, sans toucher aux autres jetons.
 */
async function verifyPartnerClaims(payload: Record<string, unknown>): Promise<Principal> {
  const { jti, rid, scope } = payload;
  if (typeof jti !== 'string' || typeof rid !== 'string' || !SCOPES.includes(scope as Scope)) {
    throw unauthorized('INVALID_TOKEN', 'Jeton invalide.');
  }
  const row = await prisma.partnerToken.findUnique({
    where: { id: jti },
    select: { partnerName: true, restaurantId: true, scope: true, revokedAt: true, expiresAt: true },
  });
  if (!row || row.revokedAt || row.expiresAt <= new Date() || row.restaurantId !== rid || row.scope !== scope) {
    throw unauthorized('TOKEN_REVOKED', 'Ce jeton a été révoqué.');
  }
  return { kind: 'partner', tokenId: jti, partnerName: row.partnerName, restaurantId: rid, scopes: [scope as Scope] };
}

/**
 * Jeton partenaire : limité à QUI (ce partenaire, `jti` en base), à QUOI (`scope` : lire les commandes, rien d'autre)
 * et à OÙ (`rid` : un seul restaurant), POUR COMBIEN DE TEMPS (`exp`). Révocable à tout moment.
 */
export async function signPartnerToken(token: { id: string; restaurantId: string; scope: Scope; expiresAt: Date }) {
  const now = Math.floor(Date.now() / 1000);
  const exp = Math.floor(token.expiresAt.getTime() / 1000);
  const payload = { sub: `partner:${token.id}`, typ: 'partner', jti: token.id, rid: token.restaurantId, scope: token.scope, iss: ISSUER, iat: now, exp };
  return sign(payload, env.JWT_SECRET, ALG);
}
