import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from '../helpers/db.js';
import { ADMIN, CLIENT, COURIER, OTHER_CLIENT, OTHER_COURIER, call, expectError } from '../helpers/http.js';
import { createPendingOrder } from '../helpers/orders.js';

/** Attaques « je change un identifiant dans l'URL » (bloc 2, étape 4 — IDOR, cas 1 de la partie 1). */
let mine: string;
let theirs: string;
beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  mine = await createPendingOrder(FIXTURE.userId);
  theirs = await createPendingOrder(FIXTURE.otherUserId);
});

describe('Attaque : lire les commandes des autres', () => {
  it('la liste ne contient que les commandes du client connecté', async () => {
    const res = await call('/api/v1/orders', { as: CLIENT });
    expect(res.body.data.map((o: { id: string }) => o.id)).toEqual([mine]);
    expect(res.body.pagination.total).toBe(1);
  });

  it('la commande d’un autre ⇒ 404, exactement comme une commande inexistante', async () => {
    const other = await call(`/api/v1/orders/${theirs}`, { as: CLIENT });
    const missing = await call('/api/v1/orders/00000000-0000-4000-8000-000000000000', { as: CLIENT });
    expectError(other, 404, 'ORDER_NOT_FOUND');
    expect(other.body.error.message).toBe(missing.body.error.message);
    expect((await call(`/api/v1/orders/${mine}`, { as: CLIENT })).status).toBe(200);
  });

  it('un livreur ne voit que les commandes qu’il livre ; un admin voit tout', async () => {
    await prisma.order.update({ where: { id: theirs }, data: { courierId: FIXTURE.courierUserId } });
    expect((await call('/api/v1/orders', { as: COURIER })).body.data.map((o: { id: string }) => o.id)).toEqual([theirs]);
    expect((await call('/api/v1/orders', { as: OTHER_COURIER })).body.data).toEqual([]);
    expectError(await call(`/api/v1/orders/${mine}`, { as: COURIER }), 404, 'ORDER_NOT_FOUND');
    expect((await call('/api/v1/orders', { as: ADMIN })).body.pagination.total).toBe(2);
  });
});

describe('Attaque : lire le profil d’un autre', () => {
  it('le profil d’un autre ⇒ même réponse qu’un profil inexistant (404)', async () => {
    expectError(await call(`/api/v1/users/${FIXTURE.otherUserId}/profile`, { as: CLIENT }), 404, 'USER_NOT_FOUND');
    expectError(await call('/api/v1/users/00000000-0000-4000-8000-000000000000/profile', { as: CLIENT }), 404, 'USER_NOT_FOUND');
    expect((await call(`/api/v1/users/${FIXTURE.userId}/profile`, { as: CLIENT })).status).toBe(200);
  });

  it('« mon compte » se déduit du jeton : impossible de viser quelqu’un d’autre', async () => {
    const me = await call('/api/v1/users/me', { as: OTHER_CLIENT });
    expect(me.body).toMatchObject({ id: FIXTURE.otherUserId, email: 'noe@test.fr', role: 'CLIENT' });
    expect(Object.keys(me.body)).not.toContain('passwordHash');
  });
});

describe('Attaque : payer (ou faire payer) la commande d’un autre', () => {
  it('payer la commande d’un autre ⇒ refusé (404) et rien en base', async () => {
    const res = await call(`/api/v1/orders/${theirs}/payments`, {
      method: 'POST',
      as: CLIENT,
      body: { method: 'CARD' },
      headers: { 'Idempotency-Key': crypto.randomUUID() },
    });
    expectError(res, 404, 'ORDER_NOT_FOUND');
    expect(await prisma.payment.count()).toBe(0);
    expect(await prisma.idempotencyKey.count()).toBe(0);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: theirs } })).status).toBe('PENDING');
  });

  it('créer une commande « au nom » d’un autre (userId dans le corps) ⇒ créée pour l’appelant', async () => {
    const res = await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/orders`, {
      method: 'POST',
      as: CLIENT,
      body: { userId: FIXTURE.otherUserId, items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }] },
    });
    expect(res.status).toBe(201);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: res.body.id } })).userId).toBe(FIXTURE.userId);
  });
});

describe('Attaque : suivre ou usurper un livreur', () => {
  const position = `/api/v1/couriers/${FIXTURE.courierId}/position`;

  it('un livreur ne peut pas envoyer la position d’un autre (404)', async () => {
    expectError(await call(position, { method: 'PUT', as: OTHER_COURIER, body: { latitude: 45, longitude: 4 } }), 404, 'COURIER_NOT_FOUND');
    expect(await prisma.courierPosition.count()).toBe(0);
  });

  it('un client qui n’est pas livré par ce livreur ne peut pas le suivre (404)', async () => {
    expect((await call(position, { method: 'PUT', as: COURIER, body: { latitude: 45, longitude: 4 } })).status).toBe(200);
    expectError(await call(position, { as: CLIENT }), 404, 'COURIER_NOT_FOUND');
    expect((await call(position, { as: ADMIN })).status).toBe(200);
  });
});
