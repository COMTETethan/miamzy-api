import type { Prisma } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.js';
import type { PositionInput } from './couriers.schema.js';

// Sélection explicite (même règle que partout : on ne lit que ce qui sort).
const positionSelect = {
  courierId: true,
  latitude: true,
  longitude: true,
  accuracyMeters: true,
  updatedAt: true,
} satisfies Prisma.CourierPositionSelect;

export type PositionRow = Prisma.CourierPositionGetPayload<{ select: typeof positionSelect }>;

export const couriersRepository = {
  /** Compte (rôle COURIER) rattaché à la fiche livreur ; null si la fiche n'existe pas. */
  findOwner(courierId: string): Promise<{ userId: string | null } | null> {
    return prisma.courier.findUnique({ where: { id: courierId }, select: { userId: true } });
  },

  /** Le client a-t-il une commande payée (donc en cours de livraison) confiée à ce livreur ? */
  async isDeliveringTo(courierUserId: string, clientId: string): Promise<boolean> {
    return (await prisma.order.count({ where: { courierId: courierUserId, userId: clientId, status: 'PAID' } })) > 0;
  },

  findPosition(courierId: string): Promise<PositionRow | null> {
    return prisma.courierPosition.findUnique({ where: { courierId }, select: positionSelect });
  },

  /** Crée OU remplace la position : un seul `INSERT … ON CONFLICT DO UPDATE`, atomique même avec plusieurs instances. */
  upsertPosition(courierId: string, input: PositionInput): Promise<PositionRow> {
    const data = { latitude: input.latitude, longitude: input.longitude, accuracyMeters: input.accuracyMeters ?? null, updatedAt: new Date() };
    return prisma.courierPosition.upsert({
      where: { courierId },
      create: { courierId, ...data },
      update: data,
      select: positionSelect,
    });
  },
};
