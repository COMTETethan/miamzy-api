import { beforeEach, describe, expect, it } from 'vitest';
import { computeDiscountCents } from '../src/modules/promotions/discount.js';
import { prisma } from '../src/shared/db/prisma.js';
import { FIXTURE, PROMOS, resetDatabase, seedFixtures, seedPromoCodes } from './helpers/db.js';
import { call, expectError } from './helpers/http.js';

const url = `/api/v1/restaurants/${FIXTURE.restaurantId}/orders`;
// Panier de référence : 2 burgers (2 × 1290) + 1 frites (390) = 2970 c, livraison 250 c.
const cart = [
  { menuItemId: FIXTURE.burgerId, quantity: 2 },
  { menuItemId: FIXTURE.friesId, quantity: 1 },
];
const SUBTOTAL = 2970;
const order = (extra: Record<string, unknown> = {}) => call(url, { method: 'POST', body: { items: cart, ...extra } });

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  await seedPromoCodes();
});

describe('Étape 7 — codes promo sans casser l’existant', () => {
  it('sans code promo : exactement le comportement V1 (mêmes champs, mêmes montants)', async () => {
    const res = await order();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ subtotalCents: SUBTOTAL, deliveryFeeCents: 250, totalCents: SUBTOTAL + 250, currency: 'EUR' });
    // Tous les champs du contrat V1 sont toujours là ; seuls promoCode/discountCents sont AJOUTÉS.
    const v1Fields = ['id', 'status', 'restaurant', 'user', 'items', 'subtotalCents', 'deliveryFeeCents', 'totalCents', 'currency', 'createdAt', 'paidAt'];
    expect(Object.keys(res.body)).toEqual([...v1Fields, 'promoCode', 'discountCents']);
    expect(res.body).toMatchObject({ promoCode: null, discountCents: 0 });
  });

  it('promoCode: null est accepté comme une absence de code', async () => {
    const res = await order({ promoCode: null });
    expect(res.status).toBe(201);
    expect(res.body.totalCents).toBe(SUBTOTAL + 250);
  });

  it('code pourcentage valide : 10 % du sous-total (arrondi à l’inférieur), calculé côté serveur', async () => {
    const res = await order({ promoCode: PROMOS.percent10 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ promoCode: 'BIENVENUE10', subtotalCents: SUBTOTAL, discountCents: 297, deliveryFeeCents: 250, totalCents: SUBTOTAL + 250 - 297 });
    const stored = await prisma.order.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(stored).toMatchObject({ discountCents: 297, totalCents: 2923 });
  });

  it('code montant fixe valide, insensible à la casse et aux espaces', async () => {
    const res = await order({ promoCode: '  miam5 ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ promoCode: 'MIAM5', discountCents: 500, totalCents: SUBTOTAL + 250 - 500 });
  });

  it('montant fixe supérieur au panier : réduction plafonnée, total jamais négatif', async () => {
    const res = await order({ promoCode: PROMOS.hugeFixed });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ discountCents: SUBTOTAL, totalCents: 250 });
    expect(res.body.totalCents).toBeGreaterThanOrEqual(0);
  });

  it.each([
    ['inconnu', 'INEXISTANT', 'UNKNOWN'],
    ['expiré', PROMOS.expired, 'EXPIRED'],
    ['inactif', PROMOS.inactive, 'INACTIVE'],
  ])('code %s → 422 PROMO_CODE_INVALID, et aucune commande créée', async (_label, code, reason) => {
    const res = await order({ promoCode: code });
    expectError(res, 422, 'PROMO_CODE_INVALID');
    expect(res.body.error.details).toMatchObject({ reason });
    expect(await prisma.order.count()).toBe(0);
  });

  it('code mal formé → 400 VALIDATION_ERROR', async () => {
    expectError(await order({ promoCode: 'x' }), 400, 'VALIDATION_ERROR');
  });

  it('le client ne peut pas imposer sa réduction (champ non prévu ignoré, réduction calculée par le serveur)', async () => {
    const res = await order({ discountCents: 2970 });
    expect(res.status).toBe(201);
    expect(res.body.discountCents).toBe(0);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: res.body.id } })).discountCents).toBe(0);
  });

  it('la base refuse une réduction supérieure au sous-total (contrainte CHECK)', async () => {
    const created = await order({ promoCode: PROMOS.fixed500 });
    await expect(
      prisma.order.update({ where: { id: created.body.id }, data: { discountCents: SUBTOTAL + 1, totalCents: 249 } }),
    ).rejects.toThrow(/orders_discount_valid|check constraint/i);
  });

  it('règles de calcul (fonction pure)', () => {
    expect(computeDiscountCents(999, { discountType: 'PERCENTAGE', value: 10 })).toBe(99);
    expect(computeDiscountCents(1000, { discountType: 'PERCENTAGE', value: 100 })).toBe(1000);
    expect(computeDiscountCents(300, { discountType: 'FIXED_AMOUNT', value: 500 })).toBe(300);
    expect(computeDiscountCents(0, { discountType: 'FIXED_AMOUNT', value: 500 })).toBe(0);
  });

  it('les listes et le détail exposent aussi les nouveaux champs', async () => {
    const created = await order({ promoCode: PROMOS.percent10 });
    const detail = await call(`/api/v1/orders/${created.body.id}`);
    expect(detail.body).toMatchObject({ promoCode: 'BIENVENUE10', discountCents: 297 });
    const list = await call('/api/v1/orders');
    expect(list.body.data[0]).toMatchObject({ id: created.body.id, promoCode: 'BIENVENUE10', discountCents: 297 });
  });
});
