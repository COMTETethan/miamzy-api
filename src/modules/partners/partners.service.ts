import type { UserPrincipal } from '../../shared/auth/principal.js';
import { signPartnerToken } from '../../shared/auth/tokens.js';
import { prisma } from '../../shared/db/prisma.js';
import { notFound } from '../../shared/errors/app-error.js';
import type { CreatePartnerTokenInput } from './partners.schema.js';

const DAY_MS = 24 * 3600 * 1000;
const tokenSelect = { id: true, partnerName: true, restaurantId: true, scope: true, createdAt: true, expiresAt: true, revokedAt: true } as const;

type TokenRow = { id: string; partnerName: string; restaurantId: string; scope: string; createdAt: Date; expiresAt: Date; revokedAt: Date | null };
const toDto = (row: TokenRow) => ({
  id: row.id,
  partnerName: row.partnerName,
  restaurantId: row.restaurantId,
  scopes: [row.scope],
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt.toISOString(),
  revokedAt: row.revokedAt?.toISOString() ?? null,
});

/** Émet un jeton : la ligne en base (révocable) puis le JWT signé, renvoyé UNE SEULE FOIS (il n'est pas stocké). */
export async function createPartnerToken(admin: UserPrincipal, input: CreatePartnerTokenInput) {
  const restaurant = await prisma.restaurant.findUnique({ where: { id: input.restaurantId }, select: { id: true } });
  if (!restaurant) throw notFound('RESTAURANT_NOT_FOUND', 'Le restaurant demandé est introuvable.');
  const row = await prisma.partnerToken.create({
    data: {
      partnerName: input.partnerName,
      restaurantId: input.restaurantId,
      scope: 'orders:read',
      createdById: admin.userId,
      expiresAt: new Date(Date.now() + input.ttlDays * DAY_MS),
    },
    select: tokenSelect,
  });
  const accessToken = await signPartnerToken({ id: row.id, restaurantId: row.restaurantId, scope: 'orders:read', expiresAt: row.expiresAt });
  return { ...toDto(row), accessToken, tokenType: 'Bearer' as const };
}

export async function listPartnerTokens() {
  return { data: (await prisma.partnerToken.findMany({ select: tokenSelect, orderBy: { createdAt: 'desc' } })).map(toDto) };
}

/** Révoque CE jeton uniquement (les autres partenaires ne sont pas touchés). Idempotent. */
export async function revokePartnerToken(tokenId: string): Promise<void> {
  const { count } = await prisma.partnerToken.updateMany({ where: { id: tokenId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (count === 0 && !(await prisma.partnerToken.findUnique({ where: { id: tokenId }, select: { id: true } }))) {
    throw notFound('PARTNER_TOKEN_NOT_FOUND', 'Ce jeton partenaire est introuvable.');
  }
}
