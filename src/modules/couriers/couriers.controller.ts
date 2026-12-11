import type { Context } from 'hono';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { courierIdParamSchema, positionBodySchema } from './couriers.schema.js';
import * as couriersService from './couriers.service.js';

export async function putPosition(c: Context) {
  const { courierId } = validate(courierIdParamSchema, c.req.param(), 'params');
  const body = validate(positionBodySchema, await readJsonBody(c), 'body');
  return c.json(await couriersService.updatePosition(c.get('principal'), courierId, body), 200);
}

export async function getPosition(c: Context) {
  const { courierId } = validate(courierIdParamSchema, c.req.param(), 'params');
  return c.json(await couriersService.getPosition(c.get('principal'), courierId), 200);
}
