import type { Context } from 'hono';
import { z } from 'zod';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { updateProfileBodySchema } from './users.schema.js';
import * as usersService from './users.service.js';

const userIdParamSchema = z.object({ userId: z.uuid({ message: 'userId doit être un UUID.' }) });

export async function getProfile(c: Context) {
  const { userId } = validate(userIdParamSchema, c.req.param(), 'params');
  return c.json(await usersService.getPublicProfile(c.get('principal'), userId), 200);
}

export async function getMe(c: Context) {
  return c.json(await usersService.getMyAccount(c.get('principal')), 200);
}

export async function updateMe(c: Context) {
  const body = validate(updateProfileBodySchema, await readJsonBody(c), 'body');
  return c.json(await usersService.updateMyProfile(c.get('principal'), body), 200);
}
