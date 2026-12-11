import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, sqlQueryLog } from '../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, resetRedis, seedFixtures } from './helpers/db.js';
import { callerFor, expectError, settleSqlEvents } from './helpers/http.js';

const LIMIT = 5;
const call = callerFor(createApp({ rateLimit: { max: LIMIT, windowSeconds: 60 } }));
const PROFILE = `/api/v1/users/${FIXTURE.userId}/profile`;

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
  await resetRedis();
});

describe('Étape 6 — rate limiting par IP (Redis)', () => {
  it(`au-delà de ${LIMIT} requêtes : 429 au format uniforme + Retry-After`, async () => {
    const ip = '203.0.113.10';
    const statuses: number[] = [];
    for (let i = 0; i < LIMIT; i++) statuses.push((await call(PROFILE, { ip })).status);
    expect(statuses).toEqual(Array(LIMIT).fill(200));

    const blocked = await call(PROFILE, { ip });
    expectError(blocked, 429, 'RATE_LIMIT_EXCEEDED');
    const retryAfter = Number(blocked.headers.get('retry-after'));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(blocked.headers.get('ratelimit-remaining')).toBe('0');
  });

  it('un deuxième client (autre IP) n’est pas bloqué par le premier', async () => {
    const greedy = '203.0.113.20';
    const polite = '198.51.100.7';
    for (let i = 0; i < LIMIT + 3; i++) await call(PROFILE, { ip: greedy });
    expect((await call(PROFILE, { ip: greedy })).status).toBe(429);

    const other = await call(PROFILE, { ip: polite });
    expect(other.status).toBe(200);
    expect(other.headers.get('ratelimit-remaining')).toBe(String(LIMIT - 1));
  });

  it('une requête refusée n’envoie AUCUNE requête SQL à PostgreSQL', async () => {
    const ip = '203.0.113.30';
    for (let i = 0; i < LIMIT; i++) await call(PROFILE, { ip });

    // Prisma émet ses événements « query » après coup : on les laisse arriver avant chaque mesure.
    await settleSqlEvents();
    const before = sqlQueryLog.count;
    const blocked = await call(PROFILE, { ip });
    expect(blocked.status).toBe(429);
    await settleSqlEvents();
    expect(sqlQueryLog.count - before, sqlQueryLog.last.slice(-3).join(" | ")).toBe(0);

    // Contre-épreuve : la même route, pour un client non bloqué, interroge bien PostgreSQL.
    const allowed = await call(PROFILE, { ip: '198.51.100.99' });
    expect(allowed.status).toBe(200);
    await settleSqlEvents();
    expect(sqlQueryLog.count - before).toBeGreaterThan(0);
  });

  it('le compteur est partagé entre deux instances de l’API (via Redis)', async () => {
    const instanceB = callerFor(createApp({ rateLimit: { max: LIMIT, windowSeconds: 60 } }));
    const ip = '203.0.113.40';
    for (let i = 0; i < 3; i++) await call(PROFILE, { ip });
    for (let i = 0; i < 2; i++) await instanceB(PROFILE, { ip });
    expect((await call(PROFILE, { ip })).status).toBe(429);
    expect((await instanceB(PROFILE, { ip })).status).toBe(429);
  });

  it('une requête POST bloquée ne crée rien (le corps n’est même pas lu)', async () => {
    const ip = '203.0.113.50';
    for (let i = 0; i < LIMIT; i++) await call('/api/v1/orders?limit=1', { ip });
    const res = await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/orders`, {
      ip,
      method: 'POST',
      body: { userId: FIXTURE.userId, items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }] },
    });
    expectError(res, 429, 'RATE_LIMIT_EXCEEDED');
    expect(await prisma.order.count()).toBe(0);
  });
});
