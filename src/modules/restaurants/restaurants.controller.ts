import type { Context } from 'hono';
import { validate } from '../../shared/validation/validate.js';
import { restaurantIdParamSchema } from '../orders/orders.schema.js';
import { searchRestaurantsQuerySchema } from './restaurants.schema.js';
import * as restaurantsService from './restaurants.service.js';

export async function searchRestaurants(c: Context) {
  const query = validate(searchRestaurantsQuerySchema, c.req.query(), 'query');
  return c.json(await restaurantsService.searchRestaurants(query), 200);
}

export async function getMenu(c: Context) {
  const { restaurantId } = validate(restaurantIdParamSchema, c.req.param(), 'params');
  return c.json(await restaurantsService.getMenu(restaurantId), 200);
}
