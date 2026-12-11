import { notFound } from '../../shared/errors/app-error.js';
import { restaurantsRepository } from './restaurants.repository.js';
import type { SearchRestaurantsQuery } from './restaurants.schema.js';

export async function searchRestaurants({ q, page, limit }: SearchRestaurantsQuery) {
  const [rows, total] = await restaurantsRepository.search(q, (page - 1) * limit, limit);
  return {
    data: rows.map((r) => ({ id: r.id, name: r.name, city: r.city, deliveryFeeCents: r.deliveryFeeCents })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/** Carte d'un restaurant (pour composer une commande). Les prix affichés sont ceux qui seront facturés. */
export async function getMenu(restaurantId: string) {
  const row = await restaurantsRepository.findMenu(restaurantId);
  if (!row) throw notFound('RESTAURANT_NOT_FOUND', 'Le restaurant demandé est introuvable.');
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    deliveryFeeCents: row.deliveryFeeCents,
    items: row.menuItems.map((m) => ({ id: m.id, name: m.name, priceCents: m.priceCents, isAvailable: m.isAvailable })),
  };
}
