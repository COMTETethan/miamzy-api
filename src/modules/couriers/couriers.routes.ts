import { Hono, type MiddlewareHandler } from 'hono';
import { ALL_ROLES, allow } from '../../shared/auth/policy.js';
import * as controller from './couriers.controller.js';

/**
 * Lecture publique de la position : soumise au rate limit général par IP (comme les autres routes de lecture).
 */
export const courierReadRoutes = new Hono().get('/couriers/:courierId/position', allow(...ALL_ROLES), controller.getPosition);

/**
 * Envoi de position (le téléphone du livreur, toutes les 5 s). Cette route a SES PROPRES limiteurs, passés en
 * paramètre, et doit être montée AVANT le limiteur général par IP : un livreur qui s'emballe ne consomme pas
 * le quota IP des autres, et les autres livreurs n'ont pas à partager le compteur d'un seul.
 */
export function courierWriteRoutes(...middlewares: MiddlewareHandler[]) {
  // `.on(['PUT'], …)` plutôt que `.put(…)` : seule cette forme accepte un nombre variable de middlewares
  // (`.put(chemin, ...middlewares, handler)` est refusé par le typage de Hono). Même comportement.
  return new Hono().on(['PUT'], ['/couriers/:courierId/position'], ...middlewares, allow('COURIER'), controller.putPosition);
}
