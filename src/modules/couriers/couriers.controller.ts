import type { Context } from 'hono';
import { currentUser } from '../../shared/auth/principal.js';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { courierIdParamSchema, positionBodySchema } from './couriers.schema.js';
import * as couriersService from './couriers.service.js';

export async function putPosition(c: Context) {
  const { courierId } = validate(courierIdParamSchema, c.req.param(), 'params');
  const body = validate(positionBodySchema, await readJsonBody(c), 'body');
  return c.json(await couriersService.updatePosition(currentUser(c), courierId, body), 200);
}

export async function getPosition(c: Context) {
  const { courierId } = validate(courierIdParamSchema, c.req.param(), 'params');
  return c.json(await couriersService.getPosition(currentUser(c), courierId), 200);
}
