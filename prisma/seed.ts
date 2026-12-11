/**
 * Seed reproductible : même graine Faker ⇒ mêmes données et mêmes UUID à chaque exécution.
 * Idempotent : `createMany({ skipDuplicates: true })` ⇒ relancer le seed ne crée aucun doublon.
 */
import { fakerFR as faker } from '@faker-js/faker';
import { PrismaClient, type OrderStatus, type PaymentMethod, type Prisma, type UserRole } from '@prisma/client';
import { hashPassword } from '../src/modules/auth/password.js';

// Les comptes de démo ont un mot de passe CONNU : ce seed ne doit jamais tourner en production.
if (process.env.NODE_ENV === 'production') {
  console.error('Seed refusé : NODE_ENV=production (les comptes de démo ont un mot de passe public).');
  process.exit(1);
}

const prisma = new PrismaClient();

export const SEED = {
  restaurants: 20,
  users: 50,
  orders: 5000,
  // Mot de passe des comptes de DÉMO (données locales, jamais en production). Surchargeable : SEED_PASSWORD.
  password: process.env.SEED_PASSWORD || 'Miamzy-Demo-2026',
  // Identifiants fixes et lisibles pour la démo et le README.
  demoRestaurantId: 'a0000000-0000-4000-8000-000000000001',
  demoUserId: 'b0000000-0000-4000-8000-000000000001',
  referenceDate: new Date('2026-11-01T12:00:00.000Z'),
};

const CUISINES: Record<string, [string, number][]> = {
  Italien: [['Pizza margherita', 1050], ['Pizza 4 fromages', 1290], ['Lasagnes maison', 1390], ['Tiramisu', 650], ['Penne all’arrabbiata', 1190], ['Burrata', 950], ['Panna cotta', 590]],
  Japonais: [['Plateau sushi 12 pièces', 1690], ['Ramen tonkotsu', 1450], ['Gyoza x6', 690], ['Chirashi saumon', 1590], ['Mochi glacé', 490], ['Soupe miso', 350], ['Edamame', 450]],
  Burger: [['Burger maison', 1290], ['Cheeseburger bacon', 1390], ['Veggie burger', 1250], ['Frites maison', 390], ['Onion rings', 450], ['Milkshake vanille', 550], ['Cookie', 290]],
  Indien: [['Butter chicken', 1390], ['Cheese naan', 390], ['Biryani agneau', 1490], ['Dal makhani', 1090], ['Samoussas x3', 590], ['Lassi mangue', 450], ['Riz basmati', 290]],
  Libanais: [['Assiette mezzé', 1490], ['Falafels x6', 690], ['Chawarma poulet', 990], ['Houmous', 550], ['Taboulé', 550], ['Baklava x3', 490], ['Ayran', 300]],
  Mexicain: [['Burrito bœuf', 1190], ['Tacos al pastor x3', 1090], ['Nachos guacamole', 790], ['Quesadilla', 950], ['Churros', 550], ['Horchata', 400], ['Chili con carne', 1250]],
  Français: [['Bœuf bourguignon', 1690], ['Croque-monsieur', 890], ['Quiche lorraine', 950], ['Salade de chèvre chaud', 1190], ['Crème brûlée', 650], ['Tarte Tatin', 690], ['Soupe à l’oignon', 790]],
};

// Codes promo de démonstration (étape 7) : un de chaque cas.
const PROMO_CODES: Prisma.PromoCodeCreateManyInput[] = [
  { id: 'c0000000-0000-4000-8000-000000000001', code: 'BIENVENUE10', discountType: 'PERCENTAGE', value: 10, expiresAt: new Date('2027-12-31T23:59:59.000Z') },
  { id: 'c0000000-0000-4000-8000-000000000002', code: 'MIAM5', discountType: 'FIXED_AMOUNT', value: 500, expiresAt: new Date('2027-12-31T23:59:59.000Z') },
  { id: 'c0000000-0000-4000-8000-000000000003', code: 'GROSLOT', discountType: 'FIXED_AMOUNT', value: 100_000, expiresAt: new Date('2027-12-31T23:59:59.000Z') },
  { id: 'c0000000-0000-4000-8000-000000000004', code: 'NOEL2025', discountType: 'PERCENTAGE', value: 20, expiresAt: new Date('2025-12-26T00:00:00.000Z') },
  { id: 'c0000000-0000-4000-8000-000000000005', code: 'SUSPENDU', discountType: 'PERCENTAGE', value: 15, expiresAt: new Date('2027-12-31T23:59:59.000Z'), isActive: false },
];

// Livreurs de démonstration (étape 9) : deux livreurs pour la démo « un téléphone qui bugue ».
const COURIERS: Prisma.CourierCreateManyInput[] = [
  // userId (bloc 2) : compte livreur autorisé à envoyer cette position.
  { id: 'd0000000-0000-4000-8000-000000000001', firstName: 'Léa', userId: 'e0000000-0000-4000-8000-000000000001', createdAt: new Date('2026-01-05T09:00:00.000Z') },
  { id: 'd0000000-0000-4000-8000-000000000002', firstName: 'Karim', userId: 'e0000000-0000-4000-8000-000000000002', createdAt: new Date('2026-01-05T09:00:00.000Z') },
];

/**
 * Comptes de démo (bloc 2, étape 1) : e-mails fixes et lisibles pour le README.
 * Les deux clients sont les utilisateurs n° 1 et 2 du jeu Faker (ils ont donc déjà des commandes).
 * Les livreurs et l'admin sont ajoutés à part, sans consommer d'aléa (le reste du jeu ne bouge pas).
 */
export const DEMO_ACCOUNTS = {
  client1: { id: SEED.demoUserId, email: 'client1@miamzy.fr' },
  client2: { email: 'client2@miamzy.fr' }, // utilisateur n° 2 du jeu Faker (identifiant aléatoire mais stable)
  courier1: { id: 'e0000000-0000-4000-8000-000000000001', email: 'livreur1@miamzy.fr', firstName: 'Léa', lastName: 'Moreau' },
  courier2: { id: 'e0000000-0000-4000-8000-000000000002', email: 'livreur2@miamzy.fr', firstName: 'Karim', lastName: 'Benali' },
  admin: { id: 'e0000000-0000-4000-8000-0000000000a1', email: 'admin@miamzy.fr', firstName: 'Alex', lastName: 'Admin' },
};

const STAFF: { id: string; email: string; firstName: string; lastName: string; role: UserRole }[] = [
  { ...DEMO_ACCOUNTS.courier1, role: 'COURIER' },
  { ...DEMO_ACCOUNTS.courier2, role: 'COURIER' },
  { ...DEMO_ACCOUNTS.admin, role: 'ADMIN' },
];

const CITIES =['Paris', 'Lyon', 'Bordeaux', 'Lille', 'Nantes', 'Toulouse', 'Marseille', 'Rennes'];
const METHODS: PaymentMethod[] = ['CARD', 'CARD', 'CARD', 'PAYPAL', 'MEAL_VOUCHER'];

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

function pickStatus(): OrderStatus {
  const r = faker.number.float({ min: 0, max: 1 });
  if (r < 0.7) return 'DELIVERED';
  if (r < 0.8) return 'PAID';
  if (r < 0.9) return 'PENDING';
  return 'CANCELLED';
}

async function buildUsers(): Promise<Prisma.UserCreateManyInput[]> {
  const users: Prisma.UserCreateManyInput[] = [];
  for (let i = 0; i < SEED.users; i++) {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    users.push({
      id: i === 0 ? SEED.demoUserId : faker.string.uuid(),
      firstName,
      lastName,
      email: `${slug(firstName)}.${slug(lastName)}.${i + 1}@example.fr`,
      phone: faker.phone.number({ style: 'international' }),
      passwordHash: '', // rempli plus bas (Argon2id)
      createdAt: faker.date.past({ years: 2, refDate: SEED.referenceDate }),
    });
  }
  // Comptes de démo : l'e-mail est écrasé APRÈS génération (aucun appel Faker en plus).
  users[0]!.email = DEMO_ACCOUNTS.client1.email;
  users[1]!.email = DEMO_ACCOUNTS.client2.email;
  for (const staff of STAFF) {
    users.push({ ...staff, phone: '+33 6 00 00 00 00', passwordHash: '', createdAt: new Date('2025-01-02T09:00:00.000Z') });
  }
  return users;
}

function buildCatalog() {
  const cuisines = Object.keys(CUISINES);
  const restaurants: Prisma.RestaurantCreateManyInput[] = [];
  const menuItems: Prisma.MenuItemCreateManyInput[] = [];
  for (let i = 0; i < SEED.restaurants; i++) {
    const cuisine = cuisines[i % cuisines.length]!;
    const id = i === 0 ? SEED.demoRestaurantId : faker.string.uuid();
    restaurants.push({
      id,
      // Bloc 2, étape 8 : les restaurants italiens sont des pizzerias (recherche « piz »). Même nombre d'appels Faker.
      name: cuisine === 'Italien' ? `Pizzeria ${faker.company.name()}` : `${faker.company.name()} — ${cuisine}`,
      city: faker.helpers.arrayElement(CITIES),
      deliveryFeeCents: faker.helpers.arrayElement([0, 199, 249, 299, 349]),
      createdAt: faker.date.past({ years: 3, refDate: SEED.referenceDate }),
    });
    CUISINES[cuisine]!.forEach(([name, price], index) => {
      menuItems.push({
        id: faker.string.uuid(),
        restaurantId: id,
        name,
        priceCents: price + faker.number.int({ min: 0, max: 4 }) * 10,
        // Un article indisponible par restaurant (sauf le restaurant de démo, où tout est disponible).
        isAvailable: i === 0 || index !== CUISINES[cuisine]!.length - 1,
      });
    });
  }
  return { restaurants, menuItems };
}

function buildOrders(users: Prisma.UserCreateManyInput[], restaurants: Prisma.RestaurantCreateManyInput[], menuItems: Prisma.MenuItemCreateManyInput[]) {
  const orders: Prisma.OrderCreateManyInput[] = [];
  const items: Prisma.OrderItemCreateManyInput[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];

  for (let i = 0; i < SEED.orders; i++) {
    const restaurant = faker.helpers.arrayElement(restaurants);
    const menu = menuItems.filter((m) => m.restaurantId === restaurant.id);
    const chosen = faker.helpers.arrayElements(menu, { min: 1, max: 4 });
    const orderId = faker.string.uuid();
    const createdAt = faker.date.past({ years: 1, refDate: SEED.referenceDate });
    const status = pickStatus();

    let subtotalCents = 0;
    for (const menuItem of chosen) {
      const quantity = faker.number.int({ min: 1, max: 3 });
      const lineTotalCents = menuItem.priceCents * quantity;
      subtotalCents += lineTotalCents;
      items.push({ id: faker.string.uuid(), orderId, menuItemId: menuItem.id!, name: menuItem.name, unitPriceCents: menuItem.priceCents, quantity, lineTotalCents });
    }
    const deliveryFeeCents = restaurant.deliveryFeeCents ?? 0;
    const totalCents = subtotalCents + deliveryFeeCents;
    const paid = status === 'PAID' || status === 'DELIVERED';
    const paidAt = paid ? new Date(createdAt.getTime() + faker.number.int({ min: 30, max: 300 }) * 1000) : null;

    orders.push({ id: orderId, userId: faker.helpers.arrayElement(users).id!, restaurantId: restaurant.id!, status, subtotalCents, deliveryFeeCents, totalCents, createdAt, paidAt });
    if (paid) payments.push({ id: faker.string.uuid(), orderId, amountCents: totalCents, method: faker.helpers.arrayElement(METHODS), createdAt: paidAt! });
  }
  return { orders, items, payments };
}

async function insertInChunks<T>(label: string, rows: T[], insert: (chunk: T[]) => Promise<{ count: number }>) {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 1000) inserted += (await insert(rows.slice(i, i + 1000))).count;
  console.log(`  ${label.padEnd(12)} ${String(rows.length).padStart(6)} générés, ${String(inserted).padStart(6)} insérés (les autres existaient déjà)`);
}

/**
 * Comptes de démo : mis à jour même dans une base déjà remplie (createMany + skipDuplicates ne touche pas
 * aux lignes existantes). E-mail, rôle et mot de passe sont réimposés à chaque seed. Rien n'est supprimé.
 */
async function upsertDemoAccounts(users: Prisma.UserCreateManyInput[]) {
  const demoEmails = new Set(Object.values(DEMO_ACCOUNTS).map((a) => a.email));
  for (const user of users.filter((u) => demoEmails.has(u.email))) {
    const data = { email: user.email, role: user.role ?? 'CLIENT', passwordHash: await hashPassword(SEED.password) };
    await prisma.user.upsert({ where: { id: user.id! }, update: data, create: { ...user, ...data } });
  }
  console.log(`  ${'demo'.padEnd(12)} ${String(demoEmails.size).padStart(6)} comptes de démo à jour`);
}

/**
 * Bloc 2, étape 4 : chaque commande payée ou livrée est attribuée à un livreur (en alternance, sans aléa).
 * Écrit aussi dans une base déjà remplie : seules les commandes sans livreur sont modifiées.
 */
async function assignCouriers(orders: Prisma.OrderCreateManyInput[]) {
  const couriers = [DEMO_ACCOUNTS.courier1.id, DEMO_ACCOUNTS.courier2.id];
  const delivered = orders.filter((o) => o.status === 'PAID' || o.status === 'DELIVERED');
  let assigned = 0;
  for (const [index, courierId] of couriers.entries()) {
    const ids = delivered.filter((_, i) => i % couriers.length === index).map((o) => o.id!);
    assigned += (await prisma.order.updateMany({ where: { id: { in: ids }, courierId: null }, data: { courierId } })).count;
  }
  for (const courier of COURIERS) {
    await prisma.courier.updateMany({ where: { id: courier.id!, userId: null }, data: { userId: courier.userId! } });
  }
  console.log(`  ${'livraisons'.padEnd(12)} ${String(delivered.length).padStart(6)} commandes livrées, ${String(assigned).padStart(6)} attribuées maintenant`);
}

async function main() {
  faker.seed(2026);
  const users = await buildUsers();
  const { restaurants, menuItems } = buildCatalog();
  // Seuls les CLIENTS passent des commandes.
  const { orders, items, payments } = buildOrders(users.filter((u) => !u.role || u.role === 'CLIENT'), restaurants, menuItems);

  // Hachage après génération (ne perturbe pas la séquence aléatoire) ; inutile pour les utilisateurs déjà en base,
  // qui seront ignorés par skipDuplicates.
  const existing = new Set((await prisma.user.findMany({ select: { id: true } })).map((u) => u.id));
  // Un hash PAR compte : chaque hash a son propre sel, deux mots de passe identiques ne se voient pas en base.
  for (const user of users) if (!existing.has(user.id!)) user.passwordHash = await hashPassword(SEED.password);

  console.log('Seed Miamzy :');
  await insertInChunks('users', users, (c) => prisma.user.createMany({ data: c, skipDuplicates: true }));
  await insertInChunks('restaurants', restaurants, (c) => prisma.restaurant.createMany({ data: c, skipDuplicates: true }));
  // Base déjà remplie : les noms sont réalignés sur ceux du seed (renommage des pizzerias, étape 8).
  for (const r of restaurants) await prisma.restaurant.updateMany({ where: { id: r.id!, NOT: { name: r.name } }, data: { name: r.name } });
  await insertInChunks('menu_items', menuItems, (c) => prisma.menuItem.createMany({ data: c, skipDuplicates: true }));
  await insertInChunks('orders', orders, (c) => prisma.order.createMany({ data: c, skipDuplicates: true }));
  await insertInChunks('order_items', items, (c) => prisma.orderItem.createMany({ data: c, skipDuplicates: true }));
  await insertInChunks('payments', payments, (c) => prisma.payment.createMany({ data: c, skipDuplicates: true }));
  await insertInChunks('promo_codes', PROMO_CODES, (c) => prisma.promoCode.createMany({ data: c, skipDuplicates: true }));
  await upsertDemoAccounts(users);
  await insertInChunks('couriers', COURIERS, (c) => prisma.courier.createMany({ data: c, skipDuplicates: true }));
  await assignCouriers(orders);
  console.log(`Démo : restaurant ${SEED.demoRestaurantId}, utilisateur ${SEED.demoUserId}`);
  console.log(`Comptes de démo (mot de passe : ${process.env.SEED_PASSWORD ? 'SEED_PASSWORD' : SEED.password}) :`);
  for (const [name, account] of Object.entries(DEMO_ACCOUNTS)) console.log(`  ${name.padEnd(9)} ${account.email}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
