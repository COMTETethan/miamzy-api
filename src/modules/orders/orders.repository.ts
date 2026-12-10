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
  createdAt: true,
  restaurant: { select: restaurantRefSelect },
  user: { select: publicUserSelect },
  _count: { select: { items: true } },
} satisfies Prisma.OrderSelect;

export const orderDetailSelect = {
  id: true,
  status: true,
  subtotalCents: true,
  deliveryFeeCents: true,
  totalCents: true,
  createdAt: true,
  paidAt: true,
  restaurant: { select: restaurantRefSelect },
  user: { select: publicUserSelect },
  items: {
    select: { id: true, menuItemId: true, name: true, unitPriceCents: true, quantity: true, lineTotalCents: true },
    orderBy: { name: 'asc' },
  },
} satisfies Prisma.OrderSelect;

export type OrderSummaryRow = Prisma.OrderGetPayload<{ select: typeof orderSummarySelect }>;
export type OrderDetailRow = Prisma.OrderGetPayload<{ select: typeof orderDetailSelect }>;

export interface NewOrderData {
  userId: string;
  restaurantId: string;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  items: { menuItemId: string; name: string; unitPriceCents: number; quantity: number; lineTotalCents: number }[];
}

export const ordersRepository = {
  /** Pagination en base : LIMIT/OFFSET + ORDER BY déterministe (created_at DESC, id DESC). */

  findPage(skip: number, take: number): Promise<OrderSummaryRow[]> {
    return prisma.order.findMany({
      skip,
      take,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: orderSummarySelect,
    });
  },

  count(): Promise<number> {
    return prisma.order.count();
  },

  findById(id: string, db: Tx = prisma): Promise<OrderDetailRow | null> {
    return db.order.findUnique({ where: { id }, select: orderDetailSelect });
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
