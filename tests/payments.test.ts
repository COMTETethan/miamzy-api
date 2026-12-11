import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from './helpers/db.js';
import { call, expectError, OTHER_CLIENT } from './helpers/http.js';
import { createPendingOrder } from './helpers/orders.js';

const pay = (orderId: string, key: string | null, method = 'CARD', as?: { id: string; role: 'CLIENT' }) =>
  call(`/api/v1/orders/${orderId}/payments`, {
    method: 'POST',
    as,
    body: { method },
    headers: key === null ? {} : { 'Idempotency-Key': key },
  });

let orderId: string;
beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  orderId = await createPendingOrder();
});

describe('Étape 4 — paiement idempotent', () => {
  it('3 envois avec la même clé ⇒ 3 réponses identiques et UN SEUL paiement en base', async () => {
    const key = crypto.randomUUID();
    const r1 = await pay(orderId, key);
    const r2 = await pay(orderId, key);
    const r3 = await pay(orderId, key);

    expect(r1.status).toBe(201);
    expect(r1.body).toMatchObject({ orderId, amountCents: 1290 + 2 * 390 + 250, currency: 'EUR', method: 'CARD', status: 'SUCCEEDED' });
    expect([r2.status, r3.status]).toEqual([201, 201]);
    expect(r2.body).toEqual(r1.body);
    expect(r3.body).toEqual(r1.body);
    expect(r1.headers.get('idempotent-replayed')).toBeNull();
    expect(r2.headers.get('idempotent-replayed')).toBe('true');

    expect(await prisma.payment.count({ where: { orderId } })).toBe(1);
    expect(await prisma.idempotencyKey.count()).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAID');
  });

  it('10 requêtes CONCURRENTES avec la même clé ⇒ un seul paiement, 10 réponses identiques', async () => {
    const key = crypto.randomUUID();
    const responses = await Promise.all(Array.from({ length: 10 }, () => pay(orderId, key)));
    expect(responses.map((r) => r.status)).toEqual(Array(10).fill(201));
    expect(new Set(responses.map((r) => r.body.id)).size).toBe(1);
    expect(await prisma.payment.count({ where: { orderId } })).toBe(1);
  });

  it('clé absente ⇒ 400 IDEMPOTENCY_KEY_MISSING et aucun paiement', async () => {
    expectError(await pay(orderId, null), 400, 'IDEMPOTENCY_KEY_MISSING');
    expect(await prisma.payment.count()).toBe(0);
  });

  it('clé mal formée ⇒ 400 IDEMPOTENCY_KEY_INVALID', async () => {
    expectError(await pay(orderId, 'court'), 400, 'IDEMPOTENCY_KEY_INVALID');
  });

  it('même clé avec un contenu différent ⇒ 409 IDEMPOTENCY_KEY_REUSED', async () => {
    const key = crypto.randomUUID();
    expect((await pay(orderId, key, 'CARD')).status).toBe(201);
    expectError(await pay(orderId, key, 'PAYPAL'), 409, 'IDEMPOTENCY_KEY_REUSED');

    const otherOrder = await createPendingOrder();
    expectError(await pay(otherOrder, key, 'CARD'), 409, 'IDEMPOTENCY_KEY_REUSED');
    expect(await prisma.payment.count()).toBe(1);
  });

  it('nouvelle clé ⇒ nouvelle opération (nouveau paiement sur une autre commande)', async () => {
    const otherOrder = await createPendingOrder();
    const r1 = await pay(orderId, crypto.randomUUID());
    const r2 = await pay(otherOrder, crypto.randomUUID());
    expect([r1.status, r2.status]).toEqual([201, 201]);
    expect(r2.body.id).not.toBe(r1.body.id);
    expect(await prisma.payment.count()).toBe(2);
  });

  it('nouvelle clé sur une commande déjà payée ⇒ traitée comme une nouvelle opération, refusée par la règle métier (409)', async () => {
    expect((await pay(orderId, crypto.randomUUID())).status).toBe(201);
    expectError(await pay(orderId, crypto.randomUUID()), 409, 'ORDER_ALREADY_PAID');
    expect(await prisma.payment.count()).toBe(1);
  });

  it('la même clé utilisée par deux utilisateurs différents ne se mélange pas', async () => {
    const key = crypto.randomUUID();
    const otherUsersOrder = await createPendingOrder(FIXTURE.otherUserId);
    const r1 = await pay(orderId, key);
    const r2 = await pay(otherUsersOrder, key, 'CARD', OTHER_CLIENT);
    expect([r1.status, r2.status]).toEqual([201, 201]);
    expect(r2.body.id).not.toBe(r1.body.id);
  });

  it('une clé expirée est libérée', async () => {
    const key = crypto.randomUUID();
    expect((await pay(orderId, key)).status).toBe(201);
    await prisma.idempotencyKey.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    // La commande est déjà payée : la clé expirée est retraitée comme une nouvelle opération ⇒ règle métier.
    expectError(await pay(orderId, key), 409, 'ORDER_ALREADY_PAID');
  });
});
