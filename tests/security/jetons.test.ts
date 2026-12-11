import { sign } from 'hono/jwt';
import { beforeEach, describe, expect, it } from 'vitest';
import { signAccessToken } from '../../src/shared/auth/tokens.js';
import { FIXTURE, resetDatabase, seedFixtures } from '../helpers/db.js';
import { call, expectError, tokenFor } from '../helpers/http.js';

/** Attaques sur l'authentification (bloc 2, étapes 2 et 3). Chaque test rejoue l'attaque et vérifie le refus. */
const ORDERS = '/api/v1/orders';
const b64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const parts = (token: string) => token.split('.') as [string, string, string];
const payloadOf = (token: string) => JSON.parse(Buffer.from(parts(token)[1], 'base64url').toString()) as Record<string, unknown>;

beforeEach(async () => {
  await resetDatabase();
  await seedFixtures();
});

describe('Attaque : appeler l’API sans jeton ou avec un jeton périmé', () => {
  it('sans jeton ⇒ 401 AUTHENTICATION_REQUIRED sur toutes les routes du TP 1, avec WWW-Authenticate', async () => {
    const routes: [string, string][] = [
      ['GET', ORDERS],
      ['GET', `${ORDERS}/${crypto.randomUUID()}`],
      ['POST', `/api/v1/restaurants/${FIXTURE.restaurantId}/orders`],
      ['POST', `${ORDERS}/${crypto.randomUUID()}/payments`],
      ['GET', `/api/v1/users/${FIXTURE.userId}/profile`],
      ['GET', '/api/v1/route-qui-n-existe-pas'],
    ];
    for (const [method, path] of routes) {
      const res = await call(path, { method, token: null, body: method === 'POST' ? {} : undefined });
      expectError(res, 401, 'AUTHENTICATION_REQUIRED');
      expect(res.headers.get('www-authenticate')).toMatch(/^Bearer/);
    }
  });

  it('jeton expiré ⇒ 401 TOKEN_EXPIRED', async () => {
    const { accessToken } = await signAccessToken({ id: FIXTURE.userId, role: 'CLIENT' }, -10);
    expectError(await call(ORDERS, { token: accessToken }), 401, 'TOKEN_EXPIRED');
  });

  it('jeton sans date d’expiration (pourtant bien signé) ⇒ 401', async () => {
    const valid = payloadOf(await tokenFor());
    delete valid.exp;
    expectError(await call(ORDERS, { token: await sign(valid, process.env.JWT_SECRET!, 'HS256') }), 401, 'INVALID_TOKEN');
  });

  it('en-tête Authorization mal formé ⇒ 401', async () => {
    expectError(await call(ORDERS, { token: null, headers: { authorization: 'Basic YWRtaW46YWRtaW4=' } }), 401, 'INVALID_TOKEN');
  });
});

describe('Attaque : modifier son jeton pour devenir admin (incident 3 du cours)', () => {
  it('rôle changé à la main dans le contenu, signature d’origine ⇒ 401', async () => {
    const [header, , signature] = parts(await tokenFor());
    const forged = b64url({ ...payloadOf(await tokenFor()), role: 'ADMIN' });
    expectError(await call(ORDERS, { token: `${header}.${forged}.${signature}` }), 401, 'INVALID_TOKEN');
  });

  it('jeton non signé (alg: none) ⇒ 401', async () => {
    const forged = `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ ...payloadOf(await tokenFor()), role: 'ADMIN' })}.`;
    expectError(await call(ORDERS, { token: forged }), 401, 'INVALID_TOKEN');
  });

  it('jeton signé avec une autre clé ⇒ 401', async () => {
    const forged = await sign({ ...payloadOf(await tokenFor()), role: 'ADMIN' }, 'une-autre-cle-de-32-caracteres-au-moins!!', 'HS256');
    expectError(await call(ORDERS, { token: forged }), 401, 'INVALID_TOKEN');
  });

  it('jeton signé avec notre clé mais un autre algorithme (HS512) ⇒ 401', async () => {
    const forged = await sign(payloadOf(await tokenFor()), process.env.JWT_SECRET!, 'HS512');
    expectError(await call(ORDERS, { token: forged }), 401, 'INVALID_TOKEN');
  });
});
