import type { Context } from 'hono';
import { AppError } from '../errors/app-error.js';

/** Qui fait la requête : établi UNIQUEMENT à partir d'un jeton dont la signature a été vérifiée. */
export type Role = 'CLIENT' | 'COURIER' | 'ADMIN';

/** Ce qu'un jeton partenaire peut autoriser (étape 10). Un seul droit existe : lire des commandes. */
export type Scope = 'orders:read';

export interface UserPrincipal {
  kind: 'user';
  userId: string;
  role: Role;
}

/** Partenaire (appli de statistiques) : PAS un utilisateur. Il n'a qu'un droit, sur UN restaurant. */
export interface PartnerPrincipal {
  kind: 'partner';
  tokenId: string;
  partnerName: string;
  restaurantId: string;
  scopes: readonly Scope[];
}

export type Principal = UserPrincipal | PartnerPrincipal;

declare module 'hono' {
  interface ContextVariableMap {
    principal: Principal;
  }
}

/** L'appelant, s'il est un UTILISATEUR (client, livreur, admin). Un jeton partenaire reçoit 403. */
export function currentUser(c: Context): UserPrincipal {
  const principal = c.get('principal');
  if (principal?.kind !== 'user') throw new AppError(403, 'FORBIDDEN', "Vous n'avez pas le droit d'effectuer cette action.");
  return principal;
}
