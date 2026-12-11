import type { Context } from 'hono';
import { currentUser } from '../../shared/auth/principal.js';
import { z } from 'zod';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { updateProfileBodySchema } from './users.schema.js';
import * as usersService from './users.service.js';

const userIdParamSchema = z.object({ userId: z.uuid({ message: 'userId doit être un UUID.' }) });

export async function getProfile(c: Context) {
  const { userId } = validate(userIdParamSchema, c.req.param(), 'params');
  return c.json(await usersService.getPublicProfile(currentUser(c), userId), 200);
}

export async function getMe(c: Context) {
  return c.json(await usersService.getMyAccount(currentUser(c)), 200);
}

export async function updateMe(c: Context) {
  const body = validate(updateProfileBodySchema, await readJsonBody(c), 'body');
  return c.json(await usersService.updateMyProfile(currentUser(c), body), 200);
}
