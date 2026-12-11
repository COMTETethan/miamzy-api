import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../src/shared/utils/logger.js';
import { resetDatabase, resetRedis, seedFixtures } from '../helpers/db.js';
import { call, expectError } from '../helpers/http.js';

/** Attaque « j'essaie des mots de passe en série » (bloc 2, étape 6 — incident 2 du cours, cas 2 de la partie 1). */
const EMAIL = 'cible@test.fr';
const PASSWORD = 'le-bon-mot-de-passe';
const login = (password: string, ip = '203.0.113.50', email = EMAIL) =>
  call('/api/v1/auth/login', { method: 'POST', token: null, ip, body: { email, password } });

beforeEach(async () => {
  await resetDatabase();
  await resetRedis();
  await seedFixtures();
  const created = await call('/api/v1/auth/register', {
    method: 'POST',
    token: null,
    body: { firstName: 'Cible', lastName: 'Test', email: EMAIL, phone: '+33600000010', password: PASSWORD },
  });
  expect(created.status).toBe(201);
});
afterEach(() => vi.restoreAllMocks());

describe('Attaque : force brute sur un compte', () => {
  it('5 échecs ⇒ le 6e appel reçoit 429 avec Retry-After, même avec le BON mot de passe', async () => {
    for (let i = 1; i <= 5; i++) expectError(await login(`essai-${i}`), 401, 'INVALID_CREDENTIALS');
    const blocked = await login(PASSWORD);
    expectError(blocked, 429, 'TOO_MANY_LOGIN_ATTEMPTS');
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(800);
    expect(blocked.body).not.toHaveProperty('accessToken');
  });

  it('le blocage suit le compte, pas l’adresse : changer d’IP ne le contourne pas', async () => {
    for (let i = 1; i <= 5; i++) await login(`essai-${i}`, `198.51.100.${i}`);
    expectError(await login(PASSWORD, '198.51.100.99'), 429, 'TOO_MANY_LOGIN_ATTEMPTS');
  });

  it('un compte INCONNU se bloque de la même façon (pas d’indice sur l’existence du compte)', async () => {
    for (let i = 1; i <= 5; i++) expectError(await login('x', undefined, 'personne@test.fr'), 401, 'INVALID_CREDENTIALS');
    expectError(await login('x', undefined, 'personne@test.fr'), 429, 'TOO_MANY_LOGIN_ATTEMPTS');
  });

  it('une IP qui essaie un mot de passe sur beaucoup de comptes est bloquée (filet par IP, 20 échecs)', async () => {
    for (let i = 1; i <= 20; i++) await login('Azerty123!', '203.0.113.77', `victime${i}@test.fr`);
    expectError(await login(PASSWORD, '203.0.113.77'), 429, 'TOO_MANY_LOGIN_ATTEMPTS');
    expect((await login(PASSWORD, '203.0.113.78')).status).toBe(200);
  });

  it('les échecs sont journalisés SANS le mot de passe tenté (ni l’e-mail complet)', async () => {
    const warn = vi.spyOn(logger, 'warn');
    await login('mot-de-passe-tente-secret');
    const logged = JSON.stringify(warn.mock.calls);
    expect(warn).toHaveBeenCalledWith('Échec de connexion', expect.objectContaining({ account: 'c***@test.fr', accountFailures: 1 }));
    expect(logged).not.toContain('mot-de-passe-tente-secret');
    expect(logged).not.toContain(EMAIL);
  });

  it('une connexion réussie remet le compteur du compte à zéro', async () => {
    for (let i = 1; i <= 4; i++) await login(`essai-${i}`);
    expect((await login(PASSWORD)).status).toBe(200);
    for (let i = 1; i <= 4; i++) expectError(await login(`essai-${i}`), 401, 'INVALID_CREDENTIALS');
    expect((await login(PASSWORD)).status).toBe(200);
  });
});
