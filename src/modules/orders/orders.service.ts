import { notFound, unprocessable } from '../../shared/errors/app-error.js';
import { toOrderDto, toOrderSummaryDto, type OrderDto } from './orders.mapper.js';
import { catalogRepository, ordersRepository } from './orders.repository.js';
import type { CreateOrderInput, ListOrdersQuery } from './orders.schema.js';
import { resolvePromotion, type ApplicablePromotion } from '../promotions/promotions.service.js';
import { computeTotals, priceLine, type PricedLine } from './pricing.js';

export async function listOrders({ page, limit }: ListOrdersQuery) {
  const [rows, total] = await Promise.all([ordersRepository.findPage((page - 1) * limit, limit), ordersRepository.count()]);
  return {
    data: rows.map(toOrderSummaryDto),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getOrder(orderId: string): Promise<OrderDto> {
  const row = await ordersRepository.findById(orderId);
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

export async function createOrder(restaurantId: string, input: CreateOrderInput): Promise<OrderDto> {
  if (input.items.length === 0) {
    throw unprocessable('EMPTY_CART', 'Le panier est vide : ajoutez au moins un article dans « items ».');
  }
  const restaurant = await catalogRepository.findRestaurant(restaurantId);
  if (!restaurant) throw notFound('RESTAURANT_NOT_FOUND', 'Le restaurant demandé est introuvable.');
  if (!(await catalogRepository.userExists(input.userId))) {
    throw unprocessable('UNKNOWN_USER', "L'utilisateur indiqué dans « userId » n'existe pas.");
  }

  const lines = await priceCart(restaurantId, input.items);
  const promotion: ApplicablePromotion | null = input.promoCode ? await resolvePromotion(input.promoCode) : null;
  const totals = computeTotals(lines, restaurant.deliveryFeeCents, promotion);
  const row = await ordersRepository.create({
    userId: input.userId,
    restaurantId,
    ...totals,
    promoCodeId: promotion?.id ?? null,
    items: lines,
  });
  return toOrderDto(row);
}
