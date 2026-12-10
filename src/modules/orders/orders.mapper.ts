import type { OrderDetailRow, OrderSummaryRow } from './orders.repository.js';

/** Nom public : « Camille D. » — jamais le nom complet ni les coordonnées. */
export function toDisplayName(firstName: string, lastName: string): string {
  return lastName ? `${firstName} ${lastName.charAt(0).toUpperCase()}.` : firstName;
}

const toUserRef = (user: { id: string; firstName: string; lastName: string }) => ({
  id: user.id,
  displayName: toDisplayName(user.firstName, user.lastName),
});

export function toOrderSummaryDto(row: OrderSummaryRow) {
  return {
    id: row.id,
    status: row.status,
    restaurant: { id: row.restaurant.id, name: row.restaurant.name },
    user: toUserRef(row.user),
    itemsCount: row._count.items,
    subtotalCents: row.subtotalCents,
    deliveryFeeCents: row.deliveryFeeCents,
    totalCents: row.totalCents,
    currency: 'EUR' as const,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toOrderDto(row: OrderDetailRow) {
  return {
    id: row.id,
    status: row.status,
    restaurant: { id: row.restaurant.id, name: row.restaurant.name },
    user: toUserRef(row.user),
    items: row.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.name,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    })),
    subtotalCents: row.subtotalCents,
    deliveryFeeCents: row.deliveryFeeCents,
    totalCents: row.totalCents,
    currency: 'EUR' as const,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
  };
}

export type OrderDto = ReturnType<typeof toOrderDto>;
