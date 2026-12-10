/** Calculs de prix — fonctions pures, en centimes entiers, testables sans base. */
import { computeDiscountCents, type Discount } from '../promotions/discount.js';

export interface PricedLine {
  menuItemId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  priceCents: number;
}

export function priceLine(item: CatalogItem, quantity: number): PricedLine {
  return {
    menuItemId: item.id,
    name: item.name,
    unitPriceCents: item.priceCents,
    quantity,
    lineTotalCents: item.priceCents * quantity,
  };
}

/** total = sous-total + frais de livraison − réduction (réduction ≤ sous-total, donc total ≥ 0). */
export function computeTotals(lines: PricedLine[], deliveryFeeCents: number, discount: Discount | null = null) {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const discountCents = discount ? computeDiscountCents(subtotalCents, discount) : 0;
  return { subtotalCents, deliveryFeeCents, discountCents, totalCents: subtotalCents + deliveryFeeCents - discountCents };
}
