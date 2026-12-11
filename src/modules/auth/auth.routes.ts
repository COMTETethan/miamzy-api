import { Hono } from 'hono';
import { publicRoute } from '../../shared/auth/policy.js';
import * as controller from './auth.controller.js';

/** Les DEUX seules routes publiques de /api/v1 (montées avant le middleware d'authentification). */
export const authRoutes = new Hono()
  .post('/auth/register', publicRoute(), controller.register)
  .post('/auth/login', publicRoute(), controller.login);
