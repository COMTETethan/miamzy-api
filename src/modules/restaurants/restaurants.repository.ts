import type { Prisma } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.js';

/** Échappe les jokers de LIKE (\, %, _) : « 100% » cherche le texte « 100% », pas « 100 suivi de n'importe quoi ». */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

const restaurantSelect = { id: true, name: true, city: true, deliveryFeeCents: true } satisfies Prisma.RestaurantSelect;

export const restaurantsRepository = {
  /**
   * Recherche par nom. La requête SQL est construite par Prisma avec des PARAMÈTRES :
   *   SELECT … FROM restaurants WHERE name ILIKE $1 ORDER BY name, id LIMIT $2 OFFSET $3
   * Le texte reçu voyage SÉPARÉMENT de la requête ($1 = '%texte%') : il ne peut jamais en devenir une partie.
   */
  findMenu(restaurantId: string) {
    return prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        ...restaurantSelect,
        menuItems: { select: { id: true, name: true, priceCents: true, isAvailable: true }, orderBy: { name: 'asc' } },
      },
    });
  },

  search(q: string, skip: number, take: number) {
    const where = { name: { contains: escapeLike(q), mode: 'insensitive' } } satisfies Prisma.RestaurantWhereInput;
    return prisma.$transaction([
      prisma.restaurant.findMany({ where, select: restaurantSelect, orderBy: [{ name: 'asc' }, { id: 'asc' }], skip, take }),
      prisma.restaurant.count({ where }),
    ]);
  },
};
