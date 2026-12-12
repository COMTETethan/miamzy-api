import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, sqlQueryLog } from '../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, resetRedis, seedFixtures } from './helpers/db.js';
import { CLIENT, COURIER, OTHER_COURIER, callerFor, expectError, settleSqlEvents } from './helpers/http.js';

const COURIER_LIMIT = 5;
const call = callerFor(createApp({ courierRateLimit: { max: COURIER_LIMIT, windowSeconds: 60 } }));
const position = (id: string) => `/api/v1/couriers/${id}/position`;
// Bloc 2 : chaque livreur envoie SA position avec SON jeton.
const ownerOf = (id: string) => (id === FIXTURE.otherCourierId ? OTHER_COURIER : COURIER);
const send = (id: string, body: unknown, ip?: string) => call(position(id), { method: 'PUT', body, ip, as: ownerOf(id) });

/** Le client FIXTURE.userId a une commande payée que livre Léa : il a le droit de suivre sa position. */
async function clientIsDeliveredByLea() {
  await prisma.order.create({
    data: { userId: FIXTURE.userId, restaurantId: FIXTURE.restaurantId, courierId: FIXTURE.courierUserId, status: 'PAID', paidAt: new Date(), subtotalCents: 1290, deliveryFeeCents: 250, totalCents: 1540 },
  });
}

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  await resetRedis();
  await clientIsDeliveredByLea();
});

describe('Étape 9 — position des livreurs', () => {
  it('un livreur envoie sa position, un client la lit', async () => {
    const put = await send(FIXTURE.courierId, { latitude: 45.764, longitude: 4.8357, accuracyMeters: 8 });
    expect(put.status).toBe(200);
    expect(Object.keys(put.body).sort()).toEqual(['accuracyMeters', 'courierId', 'latitude', 'longitude', 'updatedAt']);

    const get = await call(position(FIXTURE.courierId), { as: CLIENT });
    expect(get.status).toBe(200);
    expect(get.body).toEqual(put.body);
    expect(get.body.latitude).toBe(45.764);
  });

  it('remplace la position au lieu d’en ajouter : une seule ligne par livreur', async () => {
    for (let i = 1; i <= 4; i++) await send(FIXTURE.courierId, { latitude: 45 + i / 100, longitude: 4.8 });
    expect(await prisma.courierPosition.count()).toBe(1);
    const get = await call(position(FIXTURE.courierId), { as: CLIENT });
    expect(get.body.latitude).toBe(45.04);
    expect(get.body.accuracyMeters).toBeNull();
  });

  it('refuse les coordonnées impossibles (422) sans rien écrire', async () => {
    for (const body of [{ latitude: 91, longitude: 4 }, { latitude: 45, longitude: -181 }, { latitude: '45', longitude: 4 }, { latitude: 45 }, { latitude: 45, longitude: 4, vitesse: 3 }]) {
      expectError(await send(FIXTURE.courierId, body), 422, 'VALIDATION_ERROR');
    }
    expect(await prisma.courierPosition.count()).toBe(0);
  });

  it('livreur inconnu : 404 ; position pas encore envoyée : 404 distinct ; id invalide : 400', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    expectError(await send(unknown, { latitude: 45, longitude: 4 }), 404, 'COURIER_NOT_FOUND');
    expectError(await call(position(unknown), { as: CLIENT }), 404, 'COURIER_NOT_FOUND');
    expectError(await call(position(FIXTURE.courierId), { as: CLIENT }), 404, 'COURIER_POSITION_UNKNOWN');
    expectError(await send('pas-un-uuid', { latitude: 45, longitude: 4 }), 400, 'VALIDATION_ERROR');
  });

  it('un livreur qui spamme reçoit des 429 (format uniforme + Retry-After)', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < COURIER_LIMIT + 10; i++) statuses.push((await send(FIXTURE.courierId, { latitude: 45, longitude: 4 }, '203.0.113.5')).status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(COURIER_LIMIT);
    expect(statuses.filter((s) => s === 429)).toHaveLength(10);

    const blocked = await send(FIXTURE.courierId, { latitude: 45, longitude: 4 }, '203.0.113.5');
    expectError(blocked, 429, 'RATE_LIMIT_EXCEEDED');
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
  });

  it('les autres livreurs ne sont pas ralentis, même depuis la MÊME adresse IP', async () => {
    const sharedIp = '203.0.113.6';
    for (let i = 0; i < COURIER_LIMIT + 20; i++) await send(FIXTURE.courierId, { latitude: 45, longitude: 4 }, sharedIp);
    expect((await send(FIXTURE.courierId, { latitude: 45, longitude: 4 }, sharedIp)).status).toBe(429);

    const other = await send(FIXTURE.otherCourierId, { latitude: 48.85, longitude: 2.35 }, sharedIp);
    expect(other.status).toBe(200);
    expect(other.headers.get('ratelimit-remaining')).toBe(String(COURIER_LIMIT - 1));
  });

  it('le spam des livreurs ne consomme pas le quota général de l’IP (les clients lisent toujours)', async () => {
    const sharedIp = '203.0.113.7';
    for (let i = 0; i < COURIER_LIMIT + 20; i++) await send(FIXTURE.courierId, { latitude: 45, longitude: 4 }, sharedIp);
    expect((await call(position(FIXTURE.courierId), { ip: sharedIp, as: CLIENT })).status).toBe(200);
  });

  it('une requête refusée n’envoie AUCUNE requête SQL à PostgreSQL', async () => {
    for (let i = 0; i < COURIER_LIMIT; i++) await send(FIXTURE.courierId, { latitude: 45, longitude: 4 });
    // Prisma émet ses événements « query » après coup : on les laisse arriver avant chaque mesure.
    await settleSqlEvents();
    const before = sqlQueryLog.count;
    expect((await send(FIXTURE.courierId, { latitude: 45, longitude: 4 })).status).toBe(429);
    await settleSqlEvents();
    expect(sqlQueryLog.count - before).toBe(0);
  });

  it('la lecture reste soumise à la limite générale par IP', async () => {
    const limited = callerFor(createApp({ rateLimit: { max: 3, windowSeconds: 60 } }));
    await send(FIXTURE.courierId, { latitude: 45, longitude: 4 });
    const ip = '203.0.113.8';
    for (let i = 0; i < 3; i++) expect((await limited(position(FIXTURE.courierId), { ip, as: CLIENT })).status).toBe(200);
    expectError(await limited(position(FIXTURE.courierId), { ip, as: CLIENT }), 429, 'RATE_LIMIT_EXCEEDED');
  });
});
