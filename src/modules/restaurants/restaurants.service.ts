import { restaurantsRepository } from './restaurants.repository.js';
import type { SearchRestaurantsQuery } from './restaurants.schema.js';

export async function searchRestaurants({ q, page, limit }: SearchRestaurantsQuery) {
  const [rows, total] = await restaurantsRepository.search(q, (page - 1) * limit, limit);
  return {
    data: rows.map((r) => ({ id: r.id, name: r.name, city: r.city, deliveryFeeCents: r.deliveryFeeCents })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}
