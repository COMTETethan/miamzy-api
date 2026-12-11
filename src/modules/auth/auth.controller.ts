import type { Context } from 'hono';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { registerBodySchema } from './auth.schema.js';
import * as authService from './auth.service.js';

export async function register(c: Context) {
  const body = validate(registerBodySchema, await readJsonBody(c), 'body');
  const account = await authService.register(body);
  c.header('Location', `/api/v1/users/${account.id}/profile`);
  return c.json(account, 201);
}
