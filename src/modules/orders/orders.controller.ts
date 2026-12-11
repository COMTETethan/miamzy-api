import type { Context } from 'hono';
import { currentUser } from '../../shared/auth/principal.js';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { createOrderBodySchema, listOrdersQuerySchema, orderIdParamSchema, restaurantIdParamSchema, updateStatusBodySchema } from './orders.schema.js';
import * as ordersService from './orders.service.js';

export async function listOrders(c: Context) {
  const query = validate(listOrdersQuerySchema, c.req.query(), 'query');
  return c.json(await ordersService.listOrders(currentUser(c), query), 200);
}

export async function getOrder(c: Context) {
  const { orderId } = validate(orderIdParamSchema, c.req.param(), 'params');
  return c.json(await ordersService.getOrder(currentUser(c), orderId), 200);
}

export async function createOrder(c: Context) {
  const { restaurantId } = validate(restaurantIdParamSchema, c.req.param(), 'params');
  const body = validate(createOrderBodySchema, await readJsonBody(c), 'body');
  const order = await ordersService.createOrder(currentUser(c), restaurantId, body);
  c.header('Location', `/api/v1/orders/${order.id}`);
  return c.json(order, 201);
}

export async function listAllOrders(c: Context) {
  const query = validate(listOrdersQuerySchema, c.req.query(), 'query');
  return c.json(await ordersService.listAllOrders(query), 200);
}

export async function updateStatus(c: Context) {
  const { orderId } = validate(orderIdParamSchema, c.req.param(), 'params');
  const { status } = validate(updateStatusBodySchema, await readJsonBody(c), 'body');
  return c.json(await ordersService.updateStatus(currentUser(c), orderId, status), 200);
}

export async function listRestaurantOrders(c: Context) {
  const { restaurantId } = validate(restaurantIdParamSchema, c.req.param(), 'params');
  const query = validate(listOrdersQuerySchema, c.req.query(), 'query');
  return c.json(await ordersService.listRestaurantOrders(c.get('principal'), restaurantId, query), 200);
}
