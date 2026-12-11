import { Hono } from 'hono';
import { ALL_ROLES, allow } from '../../shared/auth/policy.js';
import * as controller from './users.controller.js';

// Les règles fines (son propre profil sauf admin) sont dans le service ; ici : qui peut appeler la route.
export const usersRoutes = new Hono()
  .get('/users/me', allow(...ALL_ROLES), controller.getMe)
  .patch('/users/me', allow(...ALL_ROLES), controller.updateMe)
  .get('/users/:userId/profile', allow(...ALL_ROLES), controller.getProfile);
