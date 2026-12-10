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
  deliveryFeeCents: 250,
};

/** Jeu de données minimal et connu, recréé avant chaque test. */
export async function seedFixtures(): Promise<void> {
  await prisma.user.createMany({
    data: [
      { id: FIXTURE.userId, firstName: 'Camille', lastName: 'Durand', email: 'camille@test.fr', phone: '+33600000001', passwordHash: '$argon2id$fake-hash-for-tests' },
      { id: FIXTURE.otherUserId, firstName: 'Noé', lastName: 'Martin', email: 'noe@test.fr', phone: '+33600000002', passwordHash: '$argon2id$fake-hash-for-tests' },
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
