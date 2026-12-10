/** Calculs de prix — fonctions pures, en centimes entiers, testables sans base. */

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

export function computeTotals(lines: PricedLine[], deliveryFeeCents: number) {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  return { subtotalCents, deliveryFeeCents, totalCents: subtotalCents + deliveryFeeCents };
}
