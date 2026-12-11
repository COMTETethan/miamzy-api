import type { Prisma } from '@prisma/client';
import type { Principal } from '../../shared/auth/principal.js';
import { unauthorized } from '../../shared/auth/tokens.js';
import { notFound, unprocessable } from '../../shared/errors/app-error.js';
import { toOrderDto, toOrderSummaryDto, type OrderDto } from './orders.mapper.js';
import { catalogRepository, ordersRepository } from './orders.repository.js';
import type { CreateOrderInput, ListOrdersQuery } from './orders.schema.js';
import { resolvePromotion, type ApplicablePromotion } from '../promotions/promotions.service.js';
import { computeTotals, priceLine, type PricedLine } from './pricing.js';

/**
 * Commandes visibles par l'appelant. L'identité vient TOUJOURS du jeton vérifié, jamais de l'URL ni du corps.
 * Client : les siennes. Livreur : celles qu'il livre. Admin : toutes.
 */
export function visibleOrders(principal: Principal): Prisma.OrderWhereInput {
  switch (principal.role) {
    case 'ADMIN':
      return {};
    case 'COURIER':
      return { courierId: principal.userId };
    case 'CLIENT':
      return { userId: principal.userId };
  }
}

export async function listOrders(principal: Principal, { page, limit }: ListOrdersQuery) {
  const where = visibleOrders(principal);
  const [rows, total] = await Promise.all([ordersRepository.findPage(where, (page - 1) * limit, limit), ordersRepository.count(where)]);
  return {
    data: rows.map(toOrderSummaryDto),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/** 404 pour une commande qui n'existe pas ET pour une commande d'un autre : on ne révèle pas qu'elle existe. */
export async function getOrder(principal: Principal, orderId: string): Promise<OrderDto> {
  const row = await ordersRepository.findVisible(orderId, visibleOrders(principal));
  if (!row) throw notFound('ORDER_NOT_FOUND', 'La commande demandée est introuvable.');
  return toOrderDto(row);
}

/** Vérifie le panier contre la carte du restaurant et calcule les lignes avec les prix EN BASE. */
async function priceCart(restaurantId: string, cart: CreateOrderInput['items']): Promise<PricedLine[]> {
  const catalog = await catalogRepository.findMenuItems(cart.map((line) => line.menuItemId));
  const byId = new Map(catalog.map((item) => [item.id, item]));

  const foreign = cart.filter((line) => byId.get(line.menuItemId)?.restaurantId !== restaurantId).map((l) => l.menuItemId);
  if (foreign.length > 0) {
    throw unprocessable('MENU_ITEM_NOT_IN_RESTAURANT', "Certains articles n'appartiennent pas à la carte de ce restaurant.", {
      menuItemIds: foreign,
    });
  }
  const unavailable = cart.filter((line) => !byId.get(line.menuItemId)?.isAvailable).map((l) => l.menuItemId);
  if (unavailable.length > 0) {
    throw unprocessable('MENU_ITEM_UNAVAILABLE', 'Certains articles ne sont plus disponibles.', { menuItemIds: unavailable });
  }
  return cart.map((line) => priceLine(byId.get(line.menuItemId)!, line.quantity));
}

/** La commande est créée pour l'utilisateur DU JETON : un éventuel « userId » dans le corps est ignoré. */
export async function createOrder(principal: Principal, restaurantId: string, input: CreateOrderInput): Promise<OrderDto> {
  if (input.items.length === 0) {
    throw unprocessable('EMPTY_CART', 'Le panier est vide : ajoutez au moins un article dans « items ».');
  }
  const restaurant = await catalogRepository.findRestaurant(restaurantId);
  if (!restaurant) throw notFound('RESTAURANT_NOT_FOUND', 'Le restaurant demandé est introuvable.');
  if (!(await catalogRepository.userExists(principal.userId))) {
    throw unauthorized('ACCOUNT_NOT_FOUND', "Le compte associé à ce jeton n'existe plus.");
  }

  const lines = await priceCart(restaurantId, input.items);
  const promotion: ApplicablePromotion | null = input.promoCode ? await resolvePromotion(input.promoCode) : null;
  const totals = computeTotals(lines, restaurant.deliveryFeeCents, promotion);
  const row = await ordersRepository.create({
    userId: principal.userId,
    restaurantId,
    ...totals,
    promoCodeId: promotion?.id ?? null,
    items: lines,
  });
  return toOrderDto(row);
}
