import { Hono } from 'hono';
import * as controller from './payments.controller.js';

export const paymentsRoutes = new Hono().post('/orders/:orderId/payments', controller.createPayment);
