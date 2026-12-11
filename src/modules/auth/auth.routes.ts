import { Hono } from 'hono';
import * as controller from './auth.controller.js';

/** Les DEUX seules routes publiques de /api/v1 (montées avant le middleware d'authentification). */
export const authRoutes = new Hono().post('/auth/register', controller.register).post('/auth/login', controller.login);
