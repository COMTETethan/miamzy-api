import { expect } from 'vitest';
import { createApp } from '../../src/app.js';

let ipCounter = 0;

/** IP simulée unique par test (le rate limiter lit X-Forwarded-For quand TRUST_PROXY=true). */
export const freshIp = () => `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;

export interface CallOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string>;
  ip?: string;
}

/** Crée une fonction d'appel vers une instance de l'API en mémoire (aucun port ouvert). */
export function callerFor(app: ReturnType<typeof createApp>) {
  return (path: string, options: CallOptions = {}) => request(app, path, options);
}

export const call = callerFor(createApp());

async function request(app: ReturnType<typeof createApp>, path: string, options: CallOptions) {
  const headers: Record<string, string> = { 'x-forwarded-for': options.ip ?? freshIp(), ...options.headers };
  let body: string | undefined;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers['content-type'] ??= 'application/json';
  }
  const res = await app.request(path, { method: options.method ?? 'GET', headers, body });
  const text = await res.text();
  // `any` assumé : corps JSON arbitraire, dont la forme est justement vérifiée par les assertions des tests.
  const json: any = text ? JSON.parse(text) : null;
  return { status: res.status, headers: res.headers, body: json };
}

/** Vérifie le statut ET la forme UNIQUE des erreurs : { error: { code, message, details, timestamp, path } }. */
export function expectError(res: Awaited<ReturnType<typeof request>>, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get('content-type')).toMatch(/application\/json/);
  expect(Object.keys(res.body)).toEqual(['error']);
  expect(Object.keys(res.body.error).sort()).toEqual(['code', 'details', 'message', 'path', 'timestamp']);
  expect(res.body.error.code).toBe(code);
  expect(res.body.error.message).toEqual(expect.any(String));
  expect(new Date(res.body.error.timestamp).toISOString()).toBe(res.body.error.timestamp);
}
