/** Règles de réduction — fonctions pures, en centimes entiers. */

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';

export interface Discount {
  discountType: DiscountType;
  value: number; // pourcentage (1–100) ou centimes
}

/**
 * Réduction appliquée au SOUS-TOTAL des articles (jamais aux frais de livraison).
 * - pourcentage : arrondi à l'inférieur (on ne donne jamais plus que le pourcentage annoncé) ;
 * - montant fixe : plafonné au sous-total.
 * Résultat toujours entre 0 et le sous-total ⇒ le total final ne peut jamais être négatif.
 */
export function computeDiscountCents(subtotalCents: number, discount: Discount): number {
  const raw = discount.discountType === 'PERCENTAGE' ? Math.floor((subtotalCents * discount.value) / 100) : discount.value;
  return Math.min(Math.max(raw, 0), subtotalCents);
}
