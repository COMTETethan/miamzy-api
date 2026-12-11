import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/shared/db/prisma.js';
import { resetDatabase, seedFixtures } from '../helpers/db.js';
import { call, expectError } from '../helpers/http.js';

/** Attaques par injection SQL sur la recherche (bloc 2, étape 8 — cas 7 de la partie 1). */
const search = (q: string) => call(`/api/v1/restaurants?q=${encodeURIComponent(q)}`);
const names = (res: Awaited<ReturnType<typeof search>>) => res.body.data.map((r: { name: string }) => r.name);

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures(); // « Burger Test », « Sushi Test »
  await prisma.restaurant.createMany({
    data: [
      { name: 'Pizzeria Napoli', city: 'Lyon' },
      { name: 'La Pizza du Coin', city: 'Lyon' },
      { name: 'Promo 100% Bio', city: 'Lyon' },
    ],
  });
});

describe('Recherche de restaurants', () => {
  it('?q=piz renvoie les pizzerias (insensible à la casse)', async () => {
    const res = await search('piz');
    expect(res.status).toBe(200);
    expect(names(res).sort()).toEqual(['La Pizza du Coin', 'Pizzeria Napoli']);
  });

  it('q manquant ⇒ 400', async () => {
    expectError(await call('/api/v1/restaurants'), 400, 'VALIDATION_ERROR');
  });
});

describe('Attaque : injection SQL dans q', () => {
  it("?q=' OR '1'='1 ⇒ 0 résultat, pas toute la table", async () => {
    const res = await search("' OR '1'='1");
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
  });

  it('les autres charges classiques ne renvoient rien et ne cassent rien', async () => {
    for (const payload of ["%' OR '1'='1", "'; DROP TABLE restaurants; --", "' UNION SELECT email FROM users --", '\\']) {
      const res = await search(payload);
      expect(res.status, payload).toBe(200);
      expect(res.body.data, payload).toEqual([]);
    }
    expect(await prisma.restaurant.count()).toBe(5);
    expect(await prisma.user.count()).toBeGreaterThan(0);
  });

  it('les jokers LIKE sont du texte : « % » et « _ » ne renvoient pas toute la table', async () => {
    expect(names(await search('%'))).toEqual(['Promo 100% Bio']);
    expect(names(await search('_'))).toEqual([]);
  });

  it('aucune requête du projet n’est construite en collant du texte (pas de $queryRawUnsafe / $executeRawUnsafe dans src/)', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));
    const offenders = files('src').filter((file) => /\$(queryRaw|executeRaw)Unsafe/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
