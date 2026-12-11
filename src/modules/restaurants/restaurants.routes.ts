import { Hono } from 'hono';
import { ALL_ROLES, allow } from '../../shared/auth/policy.js';
import * as controller from './restaurants.controller.js';

export const restaurantsRoutes = new Hono()
  .get('/restaurants', allow(...ALL_ROLES), controller.searchRestaurants)
  .get('/restaurants/:restaurantId/menu', allow(...ALL_ROLES), controller.getMenu);
