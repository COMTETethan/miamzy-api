import type { Prisma } from '@prisma/client';
import { prisma, type Tx } from '../../shared/db/prisma.js';

// Sélections EXPLICITES : seules ces colonnes sont lues. L'utilisateur n'est jamais chargé en entier
// (ni e-mail, ni téléphone, ni hash), même si une colonne est ajoutée demain à la table users.
const publicUserSelect = { id: true, firstName: true, lastName: true } satisfies Prisma.UserSelect;
const restaurantRefSelect = { id: true, name: true } satisfies Prisma.RestaurantSelect;

export const orderSummarySelect = {
  id: true,
  status: true,
  subtotalCents: true,
  deliveryFeeCents: true,
  totalCents: true,
  discountCents: true,
  createdAt: true,
  promoCode: { select: { code: true } },
  restaurant: { select: restaurantRefSelect },
  user: { select: publicUserSelect },
} satisfies Prisma.OrderSelect;

export const orderDetailSelect = {
  id: true,
  status: true,
  subtotalCents: true,
  deliveryFeeCents: true,
  totalCents: true,
  discountCents: true,
  createdAt: true,
  paidAt: true,
  promoCode: { select: { code: true } },
  restaurant: { select: restaurantRefSelect },
  user: { select: publicUserSelect },
  items: {
    select: { id: true, menuItemId: true, name: true, unitPriceCents: true, quantity: true, lineTotalCents: true },
    orderBy: { name: 'asc' },
  },
} satisfies Prisma.OrderSelect;

/** Vue « statistiques » d'une commande pour un partenaire : AUCUNE donnée sur le client (ni id, ni nom). */
export const restaurantOrderSelect = {
  id: true,
  status: true,
  subtotalCents: true,
  deliveryFeeCents: true,
  discountCents: true,
  totalCents: true,
  createdAt: true,
  _count: { select: { items: true } },
} satisfies Prisma.OrderSelect;
export type RestaurantOrderRow = Prisma.OrderGetPayload<{ select: typeof restaurantOrderSelect }>;

export type OrderSummaryRow = Prisma.OrderGetPayload<{ select: typeof orderSummarySelect }> & { itemsCount: number };
export type OrderDetailRow = Prisma.OrderGetPayload<{ select: typeof orderDetailSelect }>;

export interface NewOrderData {
  userId: string;
  restaurantId: string;
  subtotalCents: number;
  deliveryFeeCents: number;
  discountCents: number;
  totalCents: number;
  promoCodeId: string | null;
  items: { menuItemId: string; name: string; unitPriceCents: number; quantity: number; lineTotalCents: number }[];
}

export const ordersRepository = {
  /** Pagination en base : LIMIT/OFFSET + ORDER BY déterministe (created_at DESC, id DESC). */
  async findPage(where: Prisma.OrderWhereInput, skip: number, take: number): Promise<OrderSummaryRow[]> {
    const orders = await prisma.order.findMany({
      where,
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: orderSummarySelect,
    });
    // Nombre de lignes compté UNIQUEMENT pour les commandes de la page (WHERE order_id IN (...)).
    // Un `_count` Prisma ferait un GROUP BY sur toute la table order_items à chaque page.
    const counts = await prisma.orderItem.groupBy({
      by: ['orderId'],
      where: { orderId: { in: orders.map((o) => o.id) } },
      _count: { _all: true },
    });
    const countByOrder = new Map(counts.map((c) => [c.orderId, c._count._all]));
    return orders.map((o) => ({ ...o, itemsCount: countByOrder.get(o.id) ?? 0 }));
  },

  findRestaurantPage(restaurantId: string, skip: number, take: number): Promise<RestaurantOrderRow[]> {
    return prisma.order.findMany({
      where: { restaurantId },
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: restaurantOrderSelect,
    });
  },

  count(where: Prisma.OrderWhereInput): Promise<number> {
    return prisma.order.count({ where });
  },

  /**
   * Lit une commande SI elle est visible par l'appelant : le filtre de propriété fait partie de la requête SQL
   * (WHERE id = $1 AND user_id = $2). Une commande d'un autre est donc « introuvable », exactement comme une
   * commande qui n'existe pas.
   */
  findVisible(id: string, visibility: Prisma.OrderWhereInput, db: Tx = prisma): Promise<OrderDetailRow | null> {
    return db.order.findFirst({ where: { id, ...visibility }, select: orderDetailSelect });
  },

  /** Changement de statut CONDITIONNEL : n'aboutit que si la commande est encore dans l'état attendu. */
  async updateStatus(id: string, from: string, to: string): Promise<boolean> {
    const data = { status: to as 'DELIVERED' | 'CANCELLED' };
    return (await prisma.order.updateMany({ where: { id, status: from as 'PAID' | 'PENDING' }, data })).count === 1;
  },

  /** Création imbriquée commande + lignes : Prisma l'exécute dans UNE transaction (tout ou rien). */
  create(data: NewOrderData): Promise<OrderDetailRow> {
    const { items, ...order } = data;
    return prisma.order.create({
      data: { ...order, items: { create: items } },
      select: orderDetailSelect,
    });
  },
};

export const catalogRepository = {
  findRestaurant(id: string) {
    return prisma.restaurant.findUnique({ where: { id }, select: { id: true, deliveryFeeCents: true } });
  },

  userExists(id: string): Promise<boolean> {
    return prisma.user.findUnique({ where: { id }, select: { id: true } }).then(Boolean);
  },

  findMenuItems(ids: string[]) {
    return prisma.menuItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, restaurantId: true, name: true, priceCents: true, isAvailable: true },
    });
  },
};
