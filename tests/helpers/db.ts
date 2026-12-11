import { prisma } from '../../src/shared/db/prisma.js';

/** Vide toutes les tables métier de la base de TEST (jamais la base de développement). */
export async function resetDatabase(): Promise<void> {
  if (!process.env.DATABASE_URL?.includes('miamzy_test')) throw new Error('resetDatabase refuse de tourner hors base de test');
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

export const FIXTURE = {
  restaurantId: '11111111-1111-4111-8111-111111111111',
  otherRestaurantId: '22222222-2222-4222-8222-222222222222',
  userId: '33333333-3333-4333-8333-333333333333',
  otherUserId: '44444444-4444-4444-8444-444444444444',
  burgerId: '55555555-5555-4555-8555-555555555551', // 1290 c
  friesId: '55555555-5555-4555-8555-555555555552', // 390 c
  unavailableId: '55555555-5555-4555-8555-555555555553',
  sushiId: '66666666-6666-4666-8666-666666666661', // autre restaurant
  courierId: '77777777-7777-4777-8777-777777777771',
  otherCourierId: '77777777-7777-4777-8777-777777777772',
  // Bloc 2 : comptes (rôle COURIER) des deux livreurs, et un admin.
  courierUserId: '88888888-8888-4888-8888-888888888881',
  otherCourierUserId: '88888888-8888-4888-8888-888888888882',
  adminId: '99999999-9999-4999-8999-999999999999',
  deliveryFeeCents: 250,
};

export const PROMOS = {
  percent10: 'BIENVENUE10',
  fixed500: 'MIAM5',
  hugeFixed: 'GROSLOT', // 1 000 € : plus que n'importe quel panier
  expired: 'NOEL2025',
  inactive: 'SUSPENDU',
};

/** Jeu de données minimal et connu, recréé avant chaque test. */
export async function seedFixtures(): Promise<void> {
  await prisma.user.createMany({
    data: [
      { id: FIXTURE.userId, firstName: 'Camille', lastName: 'Durand', email: 'camille@test.fr', phone: '+33600000001', passwordHash: '$argon2id$fake-hash-for-tests' },
      { id: FIXTURE.otherUserId, firstName: 'Noé', lastName: 'Martin', email: 'noe@test.fr', phone: '+33600000002', passwordHash: '$argon2id$fake-hash-for-tests' },
      { id: FIXTURE.courierUserId, firstName: 'Léa', lastName: 'Moreau', email: 'lea@test.fr', phone: '+33600000003', passwordHash: '$argon2id$fake-hash-for-tests', role: 'COURIER' },
      { id: FIXTURE.otherCourierUserId, firstName: 'Karim', lastName: 'Benali', email: 'karim@test.fr', phone: '+33600000004', passwordHash: '$argon2id$fake-hash-for-tests', role: 'COURIER' },
      { id: FIXTURE.adminId, firstName: 'Alex', lastName: 'Admin', email: 'admin@test.fr', phone: '+33600000005', passwordHash: '$argon2id$fake-hash-for-tests', role: 'ADMIN' },
    ],
  });
  await prisma.courier.createMany({
    data: [
      { id: FIXTURE.courierId, firstName: 'Léa', userId: FIXTURE.courierUserId },
      { id: FIXTURE.otherCourierId, firstName: 'Karim', userId: FIXTURE.otherCourierUserId },
    ],
  });
  await prisma.restaurant.createMany({
    data: [
      { id: FIXTURE.restaurantId, name: 'Burger Test', city: 'Lyon', deliveryFeeCents: FIXTURE.deliveryFeeCents },
      { id: FIXTURE.otherRestaurantId, name: 'Sushi Test', city: 'Lyon', deliveryFeeCents: 0 },
    ],
  });
  await prisma.menuItem.createMany({
    data: [
      { id: FIXTURE.burgerId, restaurantId: FIXTURE.restaurantId, name: 'Burger', priceCents: 1290 },
      { id: FIXTURE.friesId, restaurantId: FIXTURE.restaurantId, name: 'Frites', priceCents: 390 },
      { id: FIXTURE.unavailableId, restaurantId: FIXTURE.restaurantId, name: 'Plat épuisé', priceCents: 990, isAvailable: false },
      { id: FIXTURE.sushiId, restaurantId: FIXTURE.otherRestaurantId, name: 'Sushi', priceCents: 1590 },
    ],
  });
}

/** Codes promo connus pour les tests de l'étape 7. */
export async function seedPromoCodes(): Promise<void> {
  const future = new Date(Date.now() + 365 * 24 * 3600 * 1000);
  await prisma.promoCode.createMany({
    data: [
      { code: PROMOS.percent10, discountType: 'PERCENTAGE', value: 10, expiresAt: future },
      { code: PROMOS.fixed500, discountType: 'FIXED_AMOUNT', value: 500, expiresAt: future },
      { code: PROMOS.hugeFixed, discountType: 'FIXED_AMOUNT', value: 100_000, expiresAt: future },
      { code: PROMOS.expired, discountType: 'PERCENTAGE', value: 20, expiresAt: new Date(Date.now() - 1000) },
      { code: PROMOS.inactive, discountType: 'PERCENTAGE', value: 15, expiresAt: future, isActive: false },
    ],
  });
}

/** Crée `count` commandes PENDING (1 burger) avec des dates distinctes, pour tester la pagination. */
export async function seedOrders(count: number): Promise<void> {
  const base = Date.UTC(2026, 0, 1);
  const orders = Array.from({ length: count }, (_, i) => ({
    id: crypto.randomUUID(),
    userId: FIXTURE.userId,
    restaurantId: FIXTURE.restaurantId,
    subtotalCents: 1290,
    deliveryFeeCents: FIXTURE.deliveryFeeCents,
    totalCents: 1290 + FIXTURE.deliveryFeeCents,
    createdAt: new Date(base + i * 60_000),
  }));
  await prisma.order.createMany({ data: orders });
  await prisma.orderItem.createMany({
    data: orders.map((o) => ({ orderId: o.id, menuItemId: FIXTURE.burgerId, name: 'Burger', unitPriceCents: 1290, quantity: 1, lineTotalCents: 1290 })),
  });
}

/** Vide la base Redis de TEST (compteurs de rate limiting). */
export async function resetRedis(): Promise<void> {
  const { redis } = await import('../../src/shared/redis.js');
  if (!process.env.REDIS_URL?.endsWith('/15')) throw new Error('resetRedis refuse de tourner hors base Redis de test');
  await redis.flushdb();
}
