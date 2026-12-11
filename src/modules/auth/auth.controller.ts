import type { Context } from 'hono';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { loginBodySchema, registerBodySchema } from './auth.schema.js';
import * as authService from './auth.service.js';
import { assertNotLocked, attemptOf } from './login-guard.js';

export async function register(c: Context) {
  const body = validate(registerBodySchema, await readJsonBody(c), 'body');
  const account = await authService.register(body);
  c.header('Location', `/api/v1/users/${account.id}/profile`);
  return c.json(account, 201);
}

export async function login(c: Context) {
  const body = validate(loginBodySchema, await readJsonBody(c), 'body');
  c.header('Cache-Control', 'no-store'); // un jeton ne doit pas rester dans un cache
  const attempt = attemptOf(c, body.email);
  // Compte ou IP bloqué : 429 tout de suite, AVANT de regarder le mot de passe (même le bon est refusé).
  await assertNotLocked(attempt, c);
  return c.json(await authService.login(body, attempt), 200);
}
