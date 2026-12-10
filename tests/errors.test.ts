import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from './helpers/db.js';
import { call, expectError } from './helpers/http.js';

const ordersUrl = `/api/v1/restaurants/${FIXTURE.restaurantId}/orders`;

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
});

describe('Étape 2 — erreurs au format unique', () => {
  it('commande inexistante → 404 ORDER_NOT_FOUND', async () => {
    const res = await call('/api/v1/orders/00000000-0000-4000-8000-000000000000');
    expectError(res, 404, 'ORDER_NOT_FOUND');
    expect(res.body.error.path).toBe('/api/v1/orders/00000000-0000-4000-8000-000000000000');
  });

  it('panier vide → 422 EMPTY_CART avec un message qui dit quoi corriger, et rien en base', async () => {
    const res = await call(ordersUrl, { method: 'POST', body: { userId: FIXTURE.userId, items: [] } });
    expectError(res, 422, 'EMPTY_CART');
    expect(res.body.error.message).toMatch(/au moins un article/);
    expect(await prisma.order.count()).toBe(0);
  });

  it('JSON illisible → 400 INVALID_JSON (jamais 500)', async () => {
    const res = await call(ordersUrl, { method: 'POST', rawBody: '{"userId": "abc", items: [', headers: { 'content-type': 'application/json' } });
    expectError(res, 400, 'INVALID_JSON');
  });

  it('corps qui n’est pas du JSON → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const res = await call(ordersUrl, { method: 'POST', rawBody: 'userId=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expectError(res, 415, 'UNSUPPORTED_MEDIA_TYPE');
  });

  it('données invalides → 400 VALIDATION_ERROR avec le détail des champs', async () => {
    const res = await call(ordersUrl, { method: 'POST', body: { userId: 'pas-un-uuid', items: [{ menuItemId: FIXTURE.burgerId, quantity: 0 }] } });
    expectError(res, 400, 'VALIDATION_ERROR');
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['userId', 'items.0.quantity']));
  });

  it('identifiant mal formé dans l’URL → 400 et pas 500', async () => {
    expectError(await call('/api/v1/orders/123'), 400, 'VALIDATION_ERROR');
  });

  it('article d’un autre restaurant → 422 MENU_ITEM_NOT_IN_RESTAURANT', async () => {
    const res = await call(ordersUrl, { method: 'POST', body: { userId: FIXTURE.userId, items: [{ menuItemId: FIXTURE.sushiId, quantity: 1 }] } });
    expectError(res, 422, 'MENU_ITEM_NOT_IN_RESTAURANT');
    expect(res.body.error.details).toEqual({ menuItemIds: [FIXTURE.sushiId] });
  });

  it('restaurant inexistant → 404 RESTAURANT_NOT_FOUND', async () => {
    const res = await call('/api/v1/restaurants/00000000-0000-4000-8000-000000000000/orders', {
      method: 'POST',
      body: { userId: FIXTURE.userId, items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }] },
    });
    expectError(res, 404, 'RESTAURANT_NOT_FOUND');
  });

  it('route inconnue → 404 ROUTE_NOT_FOUND au même format', async () => {
    expectError(await call('/api/v1/commandes'), 404, 'ROUTE_NOT_FOUND');
  });
});
