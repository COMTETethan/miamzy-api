import type { Hono, MiddlewareHandler } from 'hono';
import { AppError } from '../errors/app-error.js';
import type { Role, Scope } from './principal.js';

/**
 * Règles d'accès déclarées ROUTE PAR ROUTE, à côté de la route (on lit qui a le droit en lisant la route).
 * Refus par défaut : `assertEveryRouteHasPolicy` empêche l'API de démarrer si une route n'a pas de règle.
 */
export interface Policy {
  /** Rôles autorisés (comptes utilisateurs). */
  roles?: readonly Role[];
  /** Droits acceptés d'un jeton PARTENAIRE (étape 10). Absent ⇒ aucun jeton partenaire n'est accepté. */
  scopes?: readonly Scope[];
  /** Route sans authentification (inscription, connexion). */
  public?: true;
}

const POLICY = Symbol('policy');
type PolicyMiddleware = MiddlewareHandler & { [POLICY]: Policy };

export const forbidden = () => new AppError(403, 'FORBIDDEN', "Vous n'avez pas le droit d'effectuer cette action.");

function tag(handler: MiddlewareHandler, policy: Policy): PolicyMiddleware {
  return Object.assign(handler, { [POLICY]: policy });
}

/** Autorise les rôles listés et/ou les jetons partenaires portant l'un des droits listés ; sinon 403. */
export function permit(policy: { roles?: readonly Role[]; scopes?: readonly Scope[] }): MiddlewareHandler {
  const { roles = [], scopes = [] } = policy;
  return tag(async (c, next) => {
    const principal = c.get('principal');
    const allowed =
      principal?.kind === 'user'
        ? roles.includes(principal.role)
        : principal?.kind === 'partner' && principal.scopes.some((scope) => scopes.includes(scope));
    if (!allowed) throw forbidden();
    await next();
  }, policy);
}

/** Autorise les rôles listés (comptes utilisateurs uniquement : un jeton partenaire reçoit 403). */
export function allow(...roles: Role[]): MiddlewareHandler {
  return permit({ roles });
}

/** Marque explicitement une route comme publique (aucun jeton exigé). */
export function publicRoute(): MiddlewareHandler {
  return tag(async (_c, next) => next(), { public: true });
}

export const ALL_ROLES: readonly Role[] = ['CLIENT', 'COURIER', 'ADMIN'];

/**
 * Vérifie au démarrage que CHAQUE route métier de /api/v1 déclare une règle d'accès (allow / publicRoute).
 * Une route oubliée ne peut donc pas être ouverte par accident : l'API refuse de démarrer.
 */
export function assertEveryRouteHasPolicy(app: Hono, prefix = '/api/v1/'): void {
  const routes = new Map<string, boolean>();
  for (const route of app.routes) {
    if (route.method === 'ALL' || !route.path.startsWith(prefix)) continue;
    const key = `${route.method} ${route.path}`;
    routes.set(key, (routes.get(key) ?? false) || POLICY in route.handler);
  }
  const unprotected = [...routes].filter(([, hasPolicy]) => !hasPolicy).map(([key]) => key);
  if (unprotected.length > 0) throw new Error(`Routes sans règle d'accès (refus par défaut) : ${unprotected.join(', ')}`);
}

/** Règles déclarées, pour les afficher (preuves) ou les tester. */
export function listPolicies(app: Hono, prefix = '/api/v1/'): { method: string; path: string; policy: Policy }[] {
  return app.routes
    .filter((r) => r.method !== 'ALL' && r.path.startsWith(prefix) && POLICY in r.handler)
    .map((r) => ({ method: r.method, path: r.path, policy: (r.handler as PolicyMiddleware)[POLICY] }));
}
