import { beforeAll, describe, expect, it } from 'vitest';
import { prisma, sqlQueryLog } from '../src/shared/db/prisma.js';
import { resetDatabase, seedFixtures, seedOrders } from './helpers/db.js';
import { call, expectError } from './helpers/http.js';

const TOTAL = 250;

beforeAll(async () => {
  await resetDatabase();
  await seedFixtures();
  await seedOrders(TOTAL);
});

describe('Étape 3 — pagination des commandes', () => {
  it('sans paramètre : une seule page de 20, métadonnées calculées en base', async () => {
    const res = await call('/api/v1/orders');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(20);
    expect(res.body.pagination).toEqual({ page: 1, limit: 20, total: TOTAL, totalPages: 13 });
  });

  it('limit=100000 est plafonné à 100 (et la valeur appliquée est renvoyée)', async () => {
    const res = await call('/api/v1/orders?limit=100000');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(100);
    expect(res.body.pagination).toMatchObject({ limit: 100, total: TOTAL, totalPages: 3 });
  });

  it('la page suivante est accessible, sans recouvrement, dans un ordre déterministe', async () => {
    const p1 = await call('/api/v1/orders?page=1&limit=50');
    const p2 = await call('/api/v1/orders?page=2&limit=50');
    const ids1 = p1.body.data.map((o: { id: string }) => o.id);
    const ids2 = p2.body.data.map((o: { id: string }) => o.id);
    expect(ids2).toHaveLength(50);
    expect(ids1.filter((id: string) => ids2.includes(id))).toEqual([]);
    const dates = [...p1.body.data, ...p2.body.data].map((o: { createdAt: string }) => o.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    // Même requête deux fois ⇒ même résultat.
    expect((await call('/api/v1/orders?page=1&limit=50')).body.data.map((o: { id: string }) => o.id)).toEqual(ids1);
  });

  it('la dernière page est partielle et au-delà la liste est vide', async () => {
    expect((await call('/api/v1/orders?page=3&limit=100')).body.data).toHaveLength(50);
    expect((await call('/api/v1/orders?page=4&limit=100')).body.data).toHaveLength(0);
  });

  it('la requête SQL envoyée à PostgreSQL contient LIMIT/OFFSET (pas de lecture complète)', async () => {
    sqlQueryLog.last.length = 0;
    await call('/api/v1/orders?page=2&limit=100000');
    const select = sqlQueryLog.last.find((q) => q.includes('FROM "public"."orders"') && q.includes('ORDER BY'));
    expect(select).toMatch(/ORDER BY "public"\."orders"\."created_at" DESC, "public"\."orders"\."id" DESC LIMIT \$\d+ OFFSET \$\d+/);
  });

  it('paramètres invalides → 400', async () => {
    expectError(await call('/api/v1/orders?page=0'), 400, 'VALIDATION_ERROR');
    expectError(await call('/api/v1/orders?limit=abc'), 400, 'VALIDATION_ERROR');
  });
});
