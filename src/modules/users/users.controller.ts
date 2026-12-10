import type { Context } from 'hono';
import { z } from 'zod';
import { validate } from '../../shared/validation/validate.js';
import * as usersService from './users.service.js';

const userIdParamSchema = z.object({ userId: z.uuid({ message: 'userId doit être un UUID.' }) });

export async function getProfile(c: Context) {
  const { userId } = validate(userIdParamSchema, c.req.param(), 'params');
  return c.json(await usersService.getPublicProfile(userId), 200);
}
