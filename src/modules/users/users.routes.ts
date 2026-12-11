import { Hono } from 'hono';
import * as controller from './users.controller.js';

export const usersRoutes = new Hono().get('/users/me', controller.getMe).get('/users/:userId/profile', controller.getProfile);
