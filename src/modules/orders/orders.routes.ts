import { Hono } from 'hono';
import * as controller from './orders.controller.js';

export const ordersRoutes = new Hono()
  .get('/orders', controller.listOrders)
  .get('/orders/:orderId', controller.getOrder)
  .post('/restaurants/:restaurantId/orders', controller.createOrder);
