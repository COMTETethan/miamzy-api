import type { Context } from 'hono';
import { currentUser } from '../../shared/auth/principal.js';
import { readJsonBody, validate } from '../../shared/validation/validate.js';
import { createPartnerTokenBodySchema, partnerTokenIdParamSchema } from './partners.schema.js';
import * as partnersService from './partners.service.js';

export async function createPartnerToken(c: Context) {
  const body = validate(createPartnerTokenBodySchema, await readJsonBody(c), 'body');
  c.header('Cache-Control', 'no-store');
  return c.json(await partnersService.createPartnerToken(currentUser(c), body), 201);
}

export async function listPartnerTokens(c: Context) {
  return c.json(await partnersService.listPartnerTokens(), 200);
}

export async function revokePartnerToken(c: Context) {
  const { tokenId } = validate(partnerTokenIdParamSchema, c.req.param(), 'params');
  await partnersService.revokePartnerToken(tokenId);
  return c.body(null, 204);
}
