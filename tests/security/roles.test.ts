import { Hono } from 'hono';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { allow, assertEveryRouteHasPolicy, listPolicies } from '../../src/shared/auth/policy.js';
import { prisma } from '../../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from '../helpers/db.js';
import { ADMIN, CLIENT, COURIER, OTHER_COURIER, call, expectError } from '../helpers/http.js';
import { createPendingOrder } from '../helpers/orders.js';

/** Attaques « j'appelle une route qui n'est pas pour moi » (bloc 2, étape 5 — cas 5 de la partie 1). */
const ADMIN_ORDERS = '/api/v1/admin/orders';
const status = (orderId: string) => `/api/v1/orders/${orderId}/status`;

let orderId: string;
beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  orderId = await createPendingOrder(FIXTURE.userId);
  await createPendingOrder(FIXTURE.otherUserId);
});

/** Commande payée, attribuée à Léa : prête à être livrée. */
async function paidOrderDeliveredBy(courierUserId: string) {
  await prisma.order.update({ where: { id: orderId }, data: { status: 'PAID', paidAt: new Date(), courierId: courierUserId } });
}

describe('Attaque : appeler la route admin sans être admin', () => {
  it('admin ⇒ 200 et les commandes de TOUS les clients', async () => {
    const res = await call(ADMIN_ORDERS, { as: ADMIN });
    expect(res.status).toBe(200);
    expect(new Set(res.body.data.map((o: { user: { id: string } }) => o.user.id))).toEqual(new Set([FIXTURE.userId, FIXTURE.otherUserId]));
  });

  it('client ⇒ 403 FORBIDDEN ; livreur ⇒ 403 ; sans jeton ⇒ 401', async () => {
    expectError(await call(ADMIN_ORDERS, { as: CLIENT }), 403, 'FORBIDDEN');
    expectError(await call(ADMIN_ORDERS, { as: COURIER }), 403, 'FORBIDDEN');
    expectError(await call(ADMIN_ORDERS, { token: null }), 401, 'AUTHENTICATION_REQUIRED');
  });
});

describe('Attaque : un client qui se déclare lui-même livré', () => {
  it('le livreur de la commande la passe à « livrée » ; un client ⇒ 403 et rien ne change', async () => {
    await paidOrderDeliveredBy(FIXTURE.courierUserId);
    expectError(await call(status(orderId), { method: 'PATCH', as: CLIENT, body: { status: 'DELIVERED' } }), 403, 'FORBIDDEN');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAID');

    const res = await call(status(orderId), { method: 'PATCH', as: COURIER, body: { status: 'DELIVERED' } });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('DELIVERED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('DELIVERED');
  });

  it('un autre livreur ⇒ 404 ; une commande non payée ⇒ 409 ; un livreur ne peut pas annuler ⇒ 409', async () => {
    await paidOrderDeliveredBy(FIXTURE.courierUserId);
    expectError(await call(status(orderId), { method: 'PATCH', as: OTHER_COURIER, body: { status: 'DELIVERED' } }), 404, 'ORDER_NOT_FOUND');
    expectError(await call(status(orderId), { method: 'PATCH', as: COURIER, body: { status: 'CANCELLED' } }), 409, 'INVALID_STATUS_TRANSITION');
    await prisma.order.update({ where: { id: orderId }, data: { status: 'PENDING', paidAt: null } });
    expectError(await call(status(orderId), { method: 'PATCH', as: COURIER, body: { status: 'DELIVERED' } }), 409, 'INVALID_STATUS_TRANSITION');
  });

  it('un admin annule une commande non payée', async () => {
    const res = await call(status(orderId), { method: 'PATCH', as: ADMIN, body: { status: 'CANCELLED' } });
    expect(res.body.status).toBe('CANCELLED');
  });
});

describe('Attaque : utiliser un rôle pour une action qui n’est pas la sienne', () => {
  it('un livreur ou un admin ne crée pas de commande et ne paie pas (403)', async () => {
    const body = { items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }] };
    for (const who of [COURIER, ADMIN]) {
      expectError(await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/orders`, { method: 'POST', as: who, body }), 403, 'FORBIDDEN');
      const pay = await call(`/api/v1/orders/${orderId}/payments`, { method: 'POST', as: who, body: { method: 'CARD' }, headers: { 'Idempotency-Key': crypto.randomUUID() } });
      expectError(pay, 403, 'FORBIDDEN');
    }
    expect(await prisma.payment.count()).toBe(0);
  });

  it('un client n’envoie pas de position de livreur (403)', async () => {
    expectError(await call(`/api/v1/couriers/${FIXTURE.courierId}/position`, { method: 'PUT', as: CLIENT, body: { latitude: 45, longitude: 4 } }), 403, 'FORBIDDEN');
  });
});

describe('Refus par défaut', () => {
  it('chaque route de /api/v1 déclare une règle d’accès', () => {
    const app = createApp();
    expect(() => assertEveryRouteHasPolicy(app)).not.toThrow();
    expect(listPolicies(app).length).toBeGreaterThanOrEqual(10);
  });

  it('une route ajoutée SANS règle empêche l’API de démarrer', () => {
    const app = new Hono();
    app.get('/api/v1/oubliee', (c) => c.text('ouvert'));
    app.get('/api/v1/protegee', allow('ADMIN'), (c) => c.text('ok'));
    expect(() => assertEveryRouteHasPolicy(app)).toThrow(/GET \/api\/v1\/oubliee/);
  });
});
