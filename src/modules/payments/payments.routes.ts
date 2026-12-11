import { Hono } from 'hono';
import { allow } from '../../shared/auth/policy.js';
import * as controller from './payments.controller.js';

export const paymentsRoutes = new Hono().post('/orders/:orderId/payments', allow('CLIENT'), controller.createPayment);
