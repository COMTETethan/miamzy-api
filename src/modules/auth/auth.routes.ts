import { Hono } from 'hono';
import * as controller from './auth.controller.js';

export const authRoutes = new Hono().post('/auth/register', controller.register);
