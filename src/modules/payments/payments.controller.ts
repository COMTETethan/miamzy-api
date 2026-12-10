import type { Context } from 'hono';
import { prisma } from '../../shared/db/prisma.js';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { orderIdParamSchema } from '../orders/orders.schema.js';
import { createPaymentBodySchema } from './payments.schema.js';
import { payOrderInTx } from './payments.service.js';

export async function createPayment(c: Context) {
  const { orderId } = validate(orderIdParamSchema, c.req.param(), 'params');
  const body = validate(createPaymentBodySchema, await readJsonBody(c), 'body');
  const payment = await prisma.$transaction((tx) => payOrderInTx(tx, orderId, body));
  return c.json(payment, 201);
}
