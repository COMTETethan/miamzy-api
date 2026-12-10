import { createHash } from 'node:crypto';
import { env } from '../../config/env.js';
import { prisma, type Tx } from '../../shared/db/prisma.js';
import { badRequest, conflict } from '../../shared/errors/app-error.js';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
const KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,255}$/;

/** 400 si la clé est absente ou mal formée. */
export function requireIdempotencyKey(value: string | undefined): string {
  if (value === undefined || value.trim() === '') {
    throw badRequest('IDEMPOTENCY_KEY_MISSING', "L'en-tête Idempotency-Key est obligatoire pour payer une commande (UUID v4 recommandé).");
  }
  if (!KEY_PATTERN.test(value)) {
    throw badRequest('IDEMPOTENCY_KEY_INVALID', "L'en-tête Idempotency-Key doit contenir 8 à 255 caractères parmi [A-Za-z0-9_.:-].");
  }
  return value;
}

/** Empreinte stable de la requête : même clé + empreinte différente ⇒ 409. */
export function fingerprint(method: string, path: string, body: unknown): string {
  return createHash('sha256').update(JSON.stringify({ method, path, body })).digest('hex');
}

export interface StoredResponse {
  status: number;
  body: string; // JSON sérialisé, renvoyé tel quel
  replayed: boolean;
}

export interface IdempotentRequest {
  userId: string;
  scope: string;
  key: string;
  requestHash: string;
}

/**
 * Exécute `operation` au plus une fois par (utilisateur, scope, clé), garanti par PostgreSQL :
 *
 * 1. Dans UNE transaction, `INSERT … ON CONFLICT DO NOTHING` réserve la clé (contrainte UNIQUE).
 * 2. Une requête concurrente avec la même clé est BLOQUÉE par PostgreSQL sur cet INSERT tant que la
 *    première transaction n'est pas terminée — même si elle arrive sur une autre instance de l'API.
 * 3. Si la première valide (COMMIT), la seconde voit le conflit et renvoie la réponse mémorisée.
 *    Si la première échoue (ROLLBACK), la réservation disparaît et la seconde peut s'exécuter.
 * 4. L'opération métier, la réservation et la réponse mémorisée sont validées ensemble (tout ou rien).
 */
export async function runIdempotent(
  request: IdempotentRequest,
  operation: (tx: Tx) => Promise<{ status: number; body: unknown }>,
): Promise<StoredResponse> {
  const { userId, scope, key, requestHash } = request;
  const expiresAt = new Date(Date.now() + env.IDEMPOTENCY_TTL_HOURS * 3600 * 1000);

  return prisma.$transaction(
    async (tx) => {
      // Une clé expirée est libérée : elle peut servir à une nouvelle opération.
      await tx.$executeRaw`DELETE FROM idempotency_keys
        WHERE user_id = ${userId}::uuid AND scope = ${scope} AND key = ${key} AND expires_at <= now()`;

      const reserved = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO idempotency_keys (id, user_id, scope, key, request_hash, expires_at)
        VALUES (gen_random_uuid(), ${userId}::uuid, ${scope}, ${key}, ${requestHash}, ${expiresAt})
        ON CONFLICT (user_id, scope, key) DO NOTHING
        RETURNING id`;

      if (reserved.length === 0) return replay(tx, request);

      const result = await operation(tx);
      const body = JSON.stringify(result.body);
      await tx.idempotencyKey.update({
        where: { id: reserved[0]!.id },
        data: { responseStatus: result.status, responseBody: body },
      });
      return { status: result.status, body, replayed: false };
    },
    { timeout: 15_000, maxWait: 10_000 },
  );
}

async function replay(tx: Tx, { userId, scope, key, requestHash }: IdempotentRequest): Promise<StoredResponse> {
  const existing = await tx.idempotencyKey.findUnique({
    where: { userId_scope_key: { userId, scope, key } },
    select: { requestHash: true, responseStatus: true, responseBody: true },
  });
  if (!existing || existing.requestHash !== requestHash) {
    throw conflict('IDEMPOTENCY_KEY_REUSED', "Cette clé d'idempotence a déjà été utilisée avec une requête différente.");
  }
  if (existing.responseStatus === null || existing.responseBody === null) {
    // Ne peut pas arriver : la réponse est écrite dans la même transaction que la réservation.
    throw conflict('IDEMPOTENCY_REQUEST_IN_PROGRESS', 'Une requête avec cette clé est déjà en cours de traitement.');
  }
  return { status: existing.responseStatus, body: existing.responseBody, replayed: true };
}

/** Purge des clés expirées (appelée périodiquement par le serveur). */
export function purgeExpiredIdempotencyKeys(): Promise<number> {
  return prisma.$executeRaw`DELETE FROM idempotency_keys WHERE expires_at <= now()`;
}
