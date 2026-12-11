import { Hono } from 'hono';
import { ALL_ROLES, allow, permit } from '../../shared/auth/policy.js';
import * as controller from './orders.controller.js';

/**
 * Qui peut appeler quoi (le filtrage « ses commandes / celles qu'il livre » est fait dans le service).
 * Une route sans `allow(...)` empêche l'API de démarrer (voir assertEveryRouteHasPolicy).
 */
export const ordersRoutes = new Hono()
  .get('/orders', allow(...ALL_ROLES), controller.listOrders)
  .get('/orders/:orderId', allow(...ALL_ROLES), controller.getOrder)
  .patch('/orders/:orderId/status', allow('COURIER', 'ADMIN'), controller.updateStatus)
  .post('/restaurants/:restaurantId/orders', allow('CLIENT'), controller.createOrder)
  // Étape 10 : lecture des commandes d'un restaurant — admin, ou jeton partenaire « orders:read » (de CE restaurant).
  .get('/restaurants/:restaurantId/orders', permit({ roles: ['ADMIN'], scopes: ['orders:read'] }), controller.listRestaurantOrders);

/** Routes d'administration : réservées au rôle ADMIN. */
export const adminOrdersRoutes = new Hono().get('/admin/orders', allow('ADMIN'), controller.listAllOrders);
