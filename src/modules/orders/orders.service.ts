import type { Prisma } from '@prisma/client';
import type { Principal as AnyPrincipal, UserPrincipal as Principal } from '../../shared/auth/principal.js';
import { forbidden } from '../../shared/auth/policy.js';
import { unauthorized } from '../../shared/auth/tokens.js';
import { conflict, notFound, unprocessable } from '../../shared/errors/app-error.js';
import { toOrderDto, toOrderSummaryDto, type OrderDto } from './orders.mapper.js';
import { catalogRepository, ordersRepository } from './orders.repository.js';
import { MAX_QUANTITY, MIN_QUANTITY, ORDER_STATUSES, type CreateOrderInput, type ListOrdersQuery, type OrderStatusValue } from './orders.schema.js';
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

export function listOrders(principal: Principal, query: ListOrdersQuery) {
  return listOrdersWhere(visibleOrders(principal), query);
}

/** Route ADMIN : toutes les commandes de tous les clients (le rôle est contrôlé par la route). */
export function listAllOrders(query: ListOrdersQuery) {
  return listOrdersWhere({}, query);
}

async function listOrdersWhere(where: Prisma.OrderWhereInput, { page, limit }: ListOrdersQuery) {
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
  // Quantité négative, nulle ou démesurée : la requête est lisible mais la valeur n'a pas de sens ⇒ 422.
  const badQuantities = input.items.filter((line) => line.quantity < MIN_QUANTITY || line.quantity > MAX_QUANTITY);
  if (badQuantities.length > 0) {
    throw unprocessable('INVALID_QUANTITY', `Chaque quantité doit être comprise entre ${MIN_QUANTITY} et ${MAX_QUANTITY}.`, {
      menuItemIds: badQuantities.map((line) => line.menuItemId),
    });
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

/**
 * Transitions de statut autorisées, PAR RÔLE. Tout ce qui n'est pas listé est refusé.
 * Livreur : il marque « livrée » une commande payée qu'il livre. Admin : livrer, ou annuler une commande non payée.
 */
const TRANSITIONS: Record<'COURIER' | 'ADMIN', Partial<Record<OrderStatusValue, OrderStatusValue[]>>> = {
  COURIER: { DELIVERED: ['PAID'] },
  ADMIN: { DELIVERED: ['PAID'], CANCELLED: ['PENDING'] },
};

export async function updateStatus(principal: Principal, orderId: string, rawStatus: string): Promise<OrderDto> {
  if (principal.role === 'CLIENT') throw forbidden(); // déjà refusé par la route : seconde ligne de défense
  const status = rawStatus.toUpperCase();
  if (!ORDER_STATUSES.includes(status as OrderStatusValue)) {
    throw unprocessable('INVALID_ORDER_STATUS', `Statut inconnu. Valeurs possibles : ${ORDER_STATUSES.join(', ')}.`, { allowed: ORDER_STATUSES });
  }
  const current = await ordersRepository.findVisible(orderId, visibleOrders(principal));
  if (!current) throw notFound('ORDER_NOT_FOUND', 'La commande demandée est introuvable.');

  const allowedFrom = TRANSITIONS[principal.role][status as OrderStatusValue] ?? [];
  if (!allowedFrom.includes(current.status) || !(await ordersRepository.updateStatus(orderId, current.status, status))) {
    throw conflict('INVALID_STATUS_TRANSITION', `Impossible de passer cette commande de ${current.status} à ${status}.`, {
      from: current.status,
      to: status,
    });
  }
  return toOrderDto((await ordersRepository.findVisible(orderId, {}))!);
}

/**
 * Commandes d'UN restaurant (étape 10) : pour un admin, ou pour un jeton partenaire limité à CE restaurant.
 * Un partenaire qui demande un autre restaurant reçoit 403 : son jeton ne couvre pas cette ressource.
 * Réponse minimale : montants, statut, dates — rien sur les clients (une appli de statistiques n'en a pas besoin).
 */
export async function listRestaurantOrders(principal: AnyPrincipal, restaurantId: string, { page, limit }: ListOrdersQuery) {
  if (principal.kind === 'partner' && principal.restaurantId !== restaurantId) throw forbidden();
  if (!(await catalogRepository.findRestaurant(restaurantId))) throw notFound('RESTAURANT_NOT_FOUND', 'Le restaurant demandé est introuvable.');
  const [rows, total] = await Promise.all([
    ordersRepository.findRestaurantPage(restaurantId, (page - 1) * limit, limit),
    ordersRepository.count({ restaurantId }),
  ]);
  return {
    data: rows.map((row) => ({
      id: row.id,
      status: row.status,
      itemsCount: row._count.items,
      subtotalCents: row.subtotalCents,
      deliveryFeeCents: row.deliveryFeeCents,
      discountCents: row.discountCents,
      totalCents: row.totalCents,
      currency: 'EUR' as const,
      createdAt: row.createdAt.toISOString(),
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
