import { unprocessable } from '../../shared/errors/app-error.js';
import type { Discount } from './discount.js';
import { promotionsRepository } from './promotions.repository.js';

export interface ApplicablePromotion extends Discount {
  id: string;
  code: string;
}

export type PromoRejection = 'UNKNOWN' | 'INACTIVE' | 'EXPIRED';

const MESSAGES: Record<PromoRejection, string> = {
  UNKNOWN: "Ce code promo n'existe pas.",
  INACTIVE: "Ce code promo n'est plus actif.",
  EXPIRED: 'Ce code promo a expiré.',
};

/** Normalise la saisie client : insensible à la casse et aux espaces autour. */
export const normalizePromoCode = (code: string) => code.trim().toUpperCase();

/** Retourne la promotion applicable, ou lève 422 PROMO_CODE_INVALID avec la raison précise. */
export async function resolvePromotion(rawCode: string, now = new Date()): Promise<ApplicablePromotion> {
  const code = normalizePromoCode(rawCode);
  const promo = await promotionsRepository.findByCode(code);
  const reason: PromoRejection | null = !promo ? 'UNKNOWN' : !promo.isActive ? 'INACTIVE' : promo.expiresAt <= now ? 'EXPIRED' : null;
  if (reason || !promo) {
    const r = reason ?? 'UNKNOWN';
    throw unprocessable('PROMO_CODE_INVALID', MESSAGES[r], { promoCode: code, reason: r });
  }
  return { id: promo.id, code: promo.code, discountType: promo.discountType, value: promo.value };
}
