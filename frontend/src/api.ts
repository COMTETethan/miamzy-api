/**
 * Client HTTP de l'API Miamzy.
 *
 * Sécurité :
 * - le jeton est gardé EN MÉMOIRE uniquement (pas de localStorage / sessionStorage / cookie) : un script injecté
 *   ne peut pas le lire dans le stockage du navigateur, et il disparaît en fermant l'onglet ;
 * - les requêtes partent vers la même origine (/api, relayé par Vite) : pas de CORS, pas d'autre domaine ;
 * - le journal des appels n'enregistre jamais un jeton, un mot de passe ni un corps de requête.
 */

export interface ApiErrorBody {
  error: { code: string; message: string; details: unknown; timestamp: string; path: string };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
    readonly headers: Headers,
  ) {
    super(message);
  }
}

export interface JournalEntry {
  id: number;
  at: Date;
  method: string;
  path: string;
  status: number;
  ms: number;
  code?: string;
  auth: 'session' | 'aucun' | 'autre jeton';
}

let sessionToken: string | null = null;
let onSessionLost: ((reason: string) => void) | null = null;
const journal: JournalEntry[] = [];
let journalSnapshot: readonly JournalEntry[] = [];
const journalListeners = new Set<() => void>();
let nextId = 1;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}
export function onSessionInvalid(callback: (reason: string) => void) {
  onSessionLost = callback;
}
export function getJournal(): readonly JournalEntry[] {
  return journalSnapshot; // nouvelle référence à chaque changement (exigé par useSyncExternalStore)
}
export function subscribeJournal(listener: () => void) {
  journalListeners.add(listener);
  return () => journalListeners.delete(listener);
}

export interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  /** undefined = jeton de la session ; null = aucun jeton ; chaîne = ce jeton-là (tests, partenaire). */
  token?: string | null;
}

export interface ApiResponse<T> {
  status: number;
  data: T;
  headers: Headers;
}

export async function api<T>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const token = options.token === undefined ? sessionToken : options.token;
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const started = performance.now();
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: 'omit', // aucun cookie : l'authentification passe uniquement par l'en-tête
    cache: 'no-store',
    redirect: 'error',
  });
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;
  const errorCode = res.ok ? undefined : (data as ApiErrorBody | null)?.error?.code;

  journal.unshift({
    id: nextId++,
    at: new Date(),
    method,
    path: path.split('?')[0] + (path.includes('?') ? '?…' : ''),
    status: res.status,
    ms: Math.round(performance.now() - started),
    code: errorCode,
    auth: options.token === undefined ? (token ? 'session' : 'aucun') : token ? 'autre jeton' : 'aucun',
  });
  journal.length = Math.min(journal.length, 60);
  journalSnapshot = [...journal];
  journalListeners.forEach((listener) => listener());

  if (!res.ok) {
    const body = data as ApiErrorBody | null;
    const error = new ApiError(res.status, body?.error?.code ?? 'HTTP_ERROR', body?.error?.message ?? `Erreur ${res.status}`, body?.error?.details ?? null, res.headers);
    // Jeton de SESSION expiré ou refusé : on revient à l'écran de connexion.
    if (res.status === 401 && options.token === undefined && sessionToken) onSessionLost?.(error.message);
    throw error;
  }
  return { status: res.status, data: data as T, headers: res.headers };
}

/** Lit la partie centrale d'un JWT pour l'AFFICHAGE (expiration, rôle). Ce n'est pas une vérification : seule l'API vérifie. */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(json, (c) => c.charCodeAt(0)))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function base64UrlJson(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const euros = (cents: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
export const dateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
