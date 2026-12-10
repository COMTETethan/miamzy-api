import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../src/shared/db/prisma.js';
import { FIXTURE, resetDatabase, seedFixtures } from './helpers/db.js';
import { call, expectError } from './helpers/http.js';
import { createPendingOrder } from './helpers/orders.js';

const SENSITIVE_KEYS = ['email', 'phone', 'password', 'passwordHash', 'password_hash'];

/** Toutes les clés présentes à n'importe quelle profondeur d'un objet JSON. */
function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => [k, ...allKeys(v)]);
  return [];
}

/** Vérifie qu'aucune clé sensible ni aucune VALEUR sensible réelle de l'utilisateur n'apparaît dans la réponse. */
async function expectNoLeak(body: unknown) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: FIXTURE.userId } });
  const raw = JSON.stringify(body);
  expect(allKeys(body).filter((k) => SENSITIVE_KEYS.includes(k))).toEqual([]);
  for (const secret of [user.email, user.phone, user.passwordHash, user.lastName]) expect(raw).not.toContain(secret);
}

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
});

describe('Étape 5 — profil sans fuite', () => {
  it('la table users contient bien email, téléphone et mot de passe haché', async () => {
    const columns = await prisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'users'`;
    expect(columns.map((c) => c.column_name)).toEqual(expect.arrayContaining(['email', 'phone', 'password_hash']));
  });

  it('le profil renvoie EXACTEMENT les champs publics (liste blanche), sans email/téléphone/hash', async () => {
    const res = await call(`/api/v1/users/${FIXTURE.userId}/profile`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['displayName', 'firstName', 'id', 'memberSince', 'ordersCount']);
    expect(res.body).toMatchObject({ id: FIXTURE.userId, firstName: 'Camille', displayName: 'Camille D.', ordersCount: 0 });
    await expectNoLeak(res.body);
  });

  it('les réponses de commandes (création, détail, liste) ne contiennent pas l’utilisateur complet', async () => {
    const orderId = await createPendingOrder();
    const detail = await call(`/api/v1/orders/${orderId}`);
    expect(detail.body.user).toEqual({ id: FIXTURE.userId, displayName: 'Camille D.' });
    await expectNoLeak(detail.body);
    await expectNoLeak((await call('/api/v1/orders')).body);
  });

  it('une colonne ajoutée DEMAIN à la table users n’est pas exposée automatiquement', async () => {
    await prisma.$executeRawUnsafe(`ALTER TABLE users ADD COLUMN IF NOT EXISTS iban TEXT DEFAULT 'FR7630006000011234567890189'`);
    try {
      const orderId = await createPendingOrder();
      for (const path of [`/api/v1/users/${FIXTURE.userId}/profile`, `/api/v1/orders/${orderId}`, '/api/v1/orders']) {
        const raw = JSON.stringify((await call(path)).body);
        expect(raw).not.toContain('FR7630006000011234567890189');
        expect(raw).not.toContain('iban');
      }
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE users DROP COLUMN IF EXISTS iban');
    }
  });

  it('utilisateur inexistant → 404 USER_NOT_FOUND', async () => {
    expectError(await call('/api/v1/users/00000000-0000-4000-8000-000000000000/profile'), 404, 'USER_NOT_FOUND');
  });
});
