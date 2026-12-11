import { beforeEach, describe, expect, it } from 'vitest';
import { signPartnerToken } from '../../src/shared/auth/tokens.js';
import { prisma } from '../../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from '../helpers/db.js';
import { ADMIN, CLIENT, call, expectError } from '../helpers/http.js';
import { createPendingOrder } from '../helpers/orders.js';

/** Bloc 2, étape 10 — jeton partenaire en lecture seule (cas 4 de la partie 1, le partenaire nutrition). */
const restaurantOrders = (restaurantId: string) => `/api/v1/restaurants/${restaurantId}/orders`;

async function issue(restaurantId = FIXTURE.restaurantId, partnerName = 'StatResto') {
  const res = await call('/api/v1/admin/partner-tokens', { method: 'POST', as: ADMIN, body: { partnerName, restaurantId, ttlDays: 30 } });
  expect(res.status).toBe(201);
  return res.body as { id: string; accessToken: string; scopes: string[] };
}

let orderId: string;
beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  orderId = await createPendingOrder();
});

describe('Émission du jeton partenaire', () => {
  it('un admin émet un jeton limité à la lecture des commandes d’un restaurant', async () => {
    const token = await issue();
    expect(token.scopes).toEqual(['orders:read']);
    const payload = JSON.parse(Buffer.from(token.accessToken.split('.')[1]!, 'base64url').toString());
    expect(payload).toMatchObject({ typ: 'partner', scope: 'orders:read', rid: FIXTURE.restaurantId, jti: token.id });
  });

  it('un client ne peut pas s’émettre un jeton partenaire (403)', async () => {
    const res = await call('/api/v1/admin/partner-tokens', { method: 'POST', as: CLIENT, body: { partnerName: 'Moi', restaurantId: FIXTURE.restaurantId } });
    expectError(res, 403, 'FORBIDDEN');
  });
});

describe('Attaque : un partenaire qui veut plus que lire les commandes de SON restaurant', () => {
  it('lire les commandes de ce restaurant ⇒ 200, sans aucune donnée client', async () => {
    const { accessToken } = await issue();
    const res = await call(restaurantOrders(FIXTURE.restaurantId), { token: accessToken });
    expect(res.status).toBe(200);
    expect(res.body.data.map((o: { id: string }) => o.id)).toEqual([orderId]);
    expect(JSON.stringify(res.body)).not.toMatch(/user|Camille|Durand|camille@test\.fr/);
  });

  it('créer ou payer une commande ⇒ 403, et rien en base', async () => {
    const { accessToken } = await issue();
    const create = await call(restaurantOrders(FIXTURE.restaurantId), { method: 'POST', token: accessToken, body: { items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }] } });
    expectError(create, 403, 'FORBIDDEN');
    const pay = await call(`/api/v1/orders/${orderId}/payments`, { method: 'POST', token: accessToken, body: { method: 'CARD' }, headers: { 'Idempotency-Key': crypto.randomUUID() } });
    expectError(pay, 403, 'FORBIDDEN');
    expect(await prisma.order.count()).toBe(1);
    expect(await prisma.payment.count()).toBe(0);
  });

  it('les autres routes (commandes des clients, statut, admin, profils) ⇒ 403', async () => {
    const { accessToken } = await issue();
    for (const [method, path, body] of [
      ['GET', '/api/v1/orders', undefined],
      ['GET', `/api/v1/orders/${orderId}`, undefined],
      ['PATCH', `/api/v1/orders/${orderId}/status`, { status: 'CANCELLED' }],
      ['GET', '/api/v1/admin/orders', undefined],
      ['GET', '/api/v1/admin/partner-tokens', undefined],
      ['GET', `/api/v1/users/${FIXTURE.userId}/profile`, undefined],
    ] as const) {
      expectError(await call(path, { method, token: accessToken, body }), 403, 'FORBIDDEN');
    }
  });

  it('lire les commandes d’un AUTRE restaurant ⇒ 403', async () => {
    const { accessToken } = await issue();
    expectError(await call(restaurantOrders(FIXTURE.otherRestaurantId), { token: accessToken }), 403, 'FORBIDDEN');
  });

  it('jeton modifié pour viser un autre restaurant ⇒ 401 (signature) ; jeton bien signé mais inconnu en base ⇒ 401', async () => {
    const { accessToken } = await issue();
    const [h, p, sig] = accessToken.split('.') as [string, string, string];
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), rid: FIXTURE.otherRestaurantId })).toString('base64url');
    expectError(await call(restaurantOrders(FIXTURE.otherRestaurantId), { token: `${h}.${forged}.${sig}` }), 401, 'INVALID_TOKEN');

    const ghost = await signPartnerToken({ id: crypto.randomUUID(), restaurantId: FIXTURE.restaurantId, scope: 'orders:read', expiresAt: new Date(Date.now() + 3600_000) });
    expectError(await call(restaurantOrders(FIXTURE.restaurantId), { token: ghost }), 401, 'TOKEN_REVOKED');
  });
});

describe('Retirer l’accès à un partenaire sans toucher aux autres', () => {
  it('jeton révoqué ⇒ 401 TOKEN_REVOKED ; le jeton d’un autre partenaire marche toujours', async () => {
    const stat = await issue(FIXTURE.restaurantId, 'StatResto');
    const other = await issue(FIXTURE.restaurantId, 'CompteurPlus');
    expect((await call(`/api/v1/admin/partner-tokens/${stat.id}`, { method: 'DELETE', as: ADMIN })).status).toBe(204);

    expectError(await call(restaurantOrders(FIXTURE.restaurantId), { token: stat.accessToken }), 401, 'TOKEN_REVOKED');
    expect((await call(restaurantOrders(FIXTURE.restaurantId), { token: other.accessToken })).status).toBe(200);
  });
});
