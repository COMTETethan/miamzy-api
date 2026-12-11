import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from '../helpers/db.js';
import { ADMIN, CLIENT, COURIER, call, expectError } from '../helpers/http.js';
import { createPendingOrder } from '../helpers/orders.js';

/** Attaques « j'envoie des champs ou des valeurs que l'API n'attend pas » (bloc 2, étape 7 — cas 6 de la partie 1). */
const ordersUrl = `/api/v1/restaurants/${FIXTURE.restaurantId}/orders`;

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
});

describe('Attaque : se donner un rôle (mass assignment)', () => {
  it('modifier son profil en envoyant "role": "ADMIN" ⇒ le rôle ne change pas', async () => {
    const res = await call('/api/v1/users/me', { method: 'PATCH', as: CLIENT, body: { firstName: 'Camille', role: 'ADMIN' } });
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('CLIENT');
    expect((await prisma.user.findUniqueOrThrow({ where: { id: FIXTURE.userId } })).role).toBe('CLIENT');
    // Et le nouveau jeton n'en sait rien non plus : la route admin reste fermée.
    expectError(await call('/api/v1/admin/orders', { as: CLIENT }), 403, 'FORBIDDEN');
  });

  it('ni l’e-mail, ni le hash, ni l’identifiant ne se modifient par cette route', async () => {
    const before = await prisma.user.findUniqueOrThrow({ where: { id: FIXTURE.userId } });
    await call('/api/v1/users/me', {
      method: 'PATCH',
      as: CLIENT,
      body: { email: 'pirate@test.fr', passwordHash: 'x', id: FIXTURE.adminId, phone: '+33611111111' },
    });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: FIXTURE.userId } });
    expect({ email: after.email, passwordHash: after.passwordHash, phone: after.phone }).toEqual({
      email: before.email,
      passwordHash: before.passwordHash,
      phone: '+33611111111',
    });
  });

  it('s’inscrire en envoyant "role": "ADMIN" ⇒ compte CLIENT', async () => {
    const res = await call('/api/v1/auth/register', {
      method: 'POST',
      token: null,
      body: { firstName: 'Eve', lastName: 'Pirate', email: 'eve@test.fr', phone: '+33600000011', password: 'mot-de-passe-solide', role: 'ADMIN' },
    });
    expect(res.body.role).toBe('CLIENT');
    expect((await prisma.user.findUniqueOrThrow({ where: { email: 'eve@test.fr' } })).role).toBe('CLIENT');
  });
});

describe('Attaque : imposer son prix', () => {
  it('prix envoyé (ligne et total) ⇒ ignoré, prix de la carte appliqué et stocké', async () => {
    const res = await call(ordersUrl, {
      method: 'POST',
      as: CLIENT,
      body: { items: [{ menuItemId: FIXTURE.burgerId, quantity: 2, unitPriceCents: 1, lineTotalCents: 2 }], totalCents: 1, subtotalCents: 1, status: 'PAID' },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subtotalCents: 2 * 1290, totalCents: 2 * 1290 + FIXTURE.deliveryFeeCents, status: 'PENDING' });
    expect(res.body.items[0].unitPriceCents).toBe(1290);
    const stored = await prisma.order.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(stored.totalCents).toBe(2 * 1290 + FIXTURE.deliveryFeeCents);
  });
});

describe('Attaque : des valeurs hors de ce qui est permis', () => {
  it('quantité négative (ou nulle, ou démesurée) ⇒ 422 INVALID_QUANTITY et rien en base', async () => {
    for (const quantity of [-3, 0, 51]) {
      const res = await call(ordersUrl, { method: 'POST', as: CLIENT, body: { items: [{ menuItemId: FIXTURE.burgerId, quantity }] } });
      expectError(res, 422, 'INVALID_QUANTITY');
    }
    expect(await prisma.order.count()).toBe(0);
  });

  it('statut de commande qui n’existe pas ⇒ 422 INVALID_ORDER_STATUS', async () => {
    const orderId = await createPendingOrder();
    for (const who of [COURIER, ADMIN]) {
      const res = await call(`/api/v1/orders/${orderId}/status`, { method: 'PATCH', as: who, body: { status: 'REMBOURSEE' } });
      expectError(res, 422, 'INVALID_ORDER_STATUS');
    }
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PENDING');
  });
});
