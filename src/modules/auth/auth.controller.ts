import type { Context } from 'hono';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { loginBodySchema, registerBodySchema } from './auth.schema.js';
import * as authService from './auth.service.js';

export async function register(c: Context) {
  const body = validate(registerBodySchema, await readJsonBody(c), 'body');
  const account = await authService.register(body);
  c.header('Location', `/api/v1/users/${account.id}/profile`);
  return c.json(account, 201);
}

export async function login(c: Context) {
  const body = validate(loginBodySchema, await readJsonBody(c), 'body');
  c.header('Cache-Control', 'no-store'); // un jeton ne doit pas rester dans un cache
  return c.json(await authService.login(body), 200);
}
