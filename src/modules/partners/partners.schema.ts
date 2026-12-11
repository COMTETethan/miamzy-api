import { z } from 'zod';

export const MAX_PARTNER_TOKEN_DAYS = 90;

/** Émission d'un jeton partenaire par un admin. Le droit (scope) n'est PAS choisi : un seul existe, la lecture. */
export const createPartnerTokenBodySchema = z.object({
  partnerName: z.string().trim().min(2).max(100),
  restaurantId: z.uuid({ message: 'restaurantId doit être un UUID.' }),
  ttlDays: z.int().min(1).max(MAX_PARTNER_TOKEN_DAYS).default(30),
});
export type CreatePartnerTokenInput = z.output<typeof createPartnerTokenBodySchema>;

export const partnerTokenIdParamSchema = z.object({ tokenId: z.uuid({ message: 'tokenId doit être un UUID.' }) });
