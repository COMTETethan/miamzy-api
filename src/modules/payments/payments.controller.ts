import type { Context } from 'hono';
import { currentUser } from '../../shared/auth/principal.js';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { orderIdParamSchema } from '../orders/orders.schema.js';
import { IDEMPOTENCY_KEY_HEADER, requireIdempotencyKey } from './idempotency.js';
import { createPaymentBodySchema } from './payments.schema.js';
import { payOrderIdempotently } from './payments.service.js';

export async function createPayment(c: Context) {
  const idempotencyKey = requireIdempotencyKey(c.req.header(IDEMPOTENCY_KEY_HEADER));
  const { orderId } = validate(orderIdParamSchema, c.req.param(), 'params');
  const body = validate(createPaymentBodySchema, await readJsonBody(c), 'body');

  const result = await payOrderIdempotently(currentUser(c), orderId, body, idempotencyKey);
  if (result.replayed) c.header('Idempotent-Replayed', 'true');
  // Corps renvoyé tel qu'il a été mémorisé : un rejeu est identique à l'octet près.
  return c.body(result.body, result.status as 201, { 'Content-Type': 'application/json' });
}
