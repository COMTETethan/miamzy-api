import { Hono } from 'hono';
import { allow } from '../../shared/auth/policy.js';
import * as controller from './partners.controller.js';

/** Gestion des jetons partenaires : réservée aux admins. */
export const partnersRoutes = new Hono()
  .post('/admin/partner-tokens', allow('ADMIN'), controller.createPartnerToken)
  .get('/admin/partner-tokens', allow('ADMIN'), controller.listPartnerTokens)
  .delete('/admin/partner-tokens/:tokenId', allow('ADMIN'), controller.revokePartnerToken);
