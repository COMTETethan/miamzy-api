import type { Prisma } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.js';
import type { PublicProfileRow } from './users.dto.js';

// Sélection explicite : les colonnes sensibles (email, phone, password_hash) ne quittent jamais PostgreSQL.
const publicProfileSelect = {
  id: true,
  firstName: true,
  lastName: true,
  createdAt: true,
  _count: { select: { orders: true } },
} satisfies Prisma.UserSelect;

export const usersRepository = {
  findPublicProfile(id: string): Promise<PublicProfileRow | null> {
    return prisma.user.findUnique({ where: { id }, select: publicProfileSelect });
  },
};
