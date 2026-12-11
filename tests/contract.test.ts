import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { FIXTURE, resetDatabase, seedFixtures } from './helpers/db.js';
import { ADMIN, call, COURIER } from './helpers/http.js';
import { createPendingOrder } from './helpers/orders.js';

interface Schema { required?: string[]; properties?: Record<string, unknown> }
const spec = parse(readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8')) as { components: { schemas: Record<string, Schema> } };
const schema = (name: string) => spec.components.schemas[name]!;

/** Les clés de la réponse sont EXACTEMENT celles déclarées dans le contrat (ni manquante, ni en trop). */
function expectMatchesContract(body: Record<string, unknown>, name: string) {
  const s = schema(name);
  expect(Object.keys(body).sort(), `réponse vs schéma ${name}`).toEqual(Object.keys(s.properties ?? {}).sort());
  for (const field of s.required ?? []) expect(body, `${name}.${field}`).toHaveProperty(field);
}

let orderId: string;
beforeAll(async () => {
  await resetDatabase();
  await seedFixtures();
  orderId = await createPendingOrder();
});

describe('Contrat OpenAPI respecté par l’implémentation', () => {
  it('POST /auth/register → Account ; POST /auth/login → AccessToken', async () => {
    const credentials = { email: 'contrat@test.fr', password: 'mot-de-passe-de-test' };
    const created = await call('/api/v1/auth/register', {
      method: 'POST',
      token: null,
      body: { firstName: 'Contrat', lastName: 'Test', phone: '+33600000009', ...credentials },
    });
    expectMatchesContract(created.body, 'Account');
    const login = await call('/api/v1/auth/login', { method: 'POST', token: null, body: credentials });
    expectMatchesContract(login.body, 'AccessToken');
  });

  it('GET /orders → OrderPage / OrderSummary / Pagination', async () => {
    const res = await call('/api/v1/orders');
    expectMatchesContract(res.body, 'OrderPage');
    expectMatchesContract(res.body.pagination, 'Pagination');
    expectMatchesContract(res.body.data[0], 'OrderSummary');
  });

  it('GET /orders/{id} → Order / OrderItem', async () => {
    const res = await call(`/api/v1/orders/${orderId}`);
    expectMatchesContract(res.body, 'Order');
    expectMatchesContract(res.body.items[0], 'OrderItem');
  });

  it('POST /orders/{id}/payments → Payment', async () => {
    const res = await call(`/api/v1/orders/${orderId}/payments`, { method: 'POST', body: { method: 'CARD' }, headers: { 'Idempotency-Key': crypto.randomUUID() } });
    expectMatchesContract(res.body, 'Payment');
  });

  it('GET /users/{id}/profile → PublicUserProfile', async () => {
    expectMatchesContract((await call(`/api/v1/users/${FIXTURE.userId}/profile`)).body, 'PublicUserProfile');
  });

  it('PUT et GET /couriers/{id}/position → CourierPosition', async () => {
    const put = await call(`/api/v1/couriers/${FIXTURE.courierId}/position`, { method: 'PUT', as: COURIER, body: { latitude: 45.76, longitude: 4.83 } });
    expectMatchesContract(put.body, 'CourierPosition');
    expectMatchesContract((await call(`/api/v1/couriers/${FIXTURE.courierId}/position`, { as: COURIER })).body, 'CourierPosition');
  });

  it('GET /restaurants?q= → RestaurantPage / Restaurant', async () => {
    const res = await call('/api/v1/restaurants?q=burger');
    expectMatchesContract(res.body, 'RestaurantPage');
    expectMatchesContract(res.body.data[0], 'Restaurant');
  });

  it('POST /admin/partner-tokens → PartnerToken ; GET /restaurants/{id}/orders → RestaurantOrder', async () => {
    const issued = await call('/api/v1/admin/partner-tokens', { method: 'POST', as: ADMIN, body: { partnerName: 'Contrat', restaurantId: FIXTURE.restaurantId } });
    const { accessToken, tokenType, ...token } = issued.body;
    expect([typeof accessToken, tokenType]).toEqual(['string', 'Bearer']);
    expectMatchesContract(token, 'PartnerToken');
    const orders = await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/orders`, { token: accessToken });
    expectMatchesContract(orders.body.data[0], 'RestaurantOrder');
  });

  it('GET /restaurants/{id}/menu → RestaurantMenu ; GET /users/me (livreur) → Account avec courierId', async () => {
    expectMatchesContract((await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/menu`)).body, 'RestaurantMenu');
    const me = await call('/api/v1/users/me', { as: COURIER });
    expectMatchesContract(me.body, 'Account');
    expect(me.body.courierId).toBe(FIXTURE.courierId);
  });

  it('erreurs → ErrorResponse', async () => {
    const res = await call('/api/v1/orders/00000000-0000-4000-8000-000000000000');
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(Object.keys(res.body.error).sort()).toEqual([...(schema('ErrorResponse').properties!.error as Schema).required!].sort());
  });
});
