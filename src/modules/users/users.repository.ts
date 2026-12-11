import type { Prisma } from '@prisma/client';
import { prisma } from '../../shared/db/prisma.js';
import type { AccountRow, PublicProfileRow } from './users.dto.js';

// Sélection explicite : les colonnes sensibles (email, phone, password_hash) ne quittent jamais PostgreSQL.
const publicProfileSelect = {
  id: true,
  firstName: true,
  lastName: true,
  createdAt: true,
  _count: { select: { orders: true } },
} satisfies Prisma.UserSelect;

// Colonnes du compte renvoyées à son propriétaire : jamais password_hash.
export const accountSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
  courierProfile: { select: { id: true } },
} satisfies Prisma.UserSelect;

export const usersRepository = {
  /** Seul endroit où le hash est lu : pour la vérification du mot de passe, jamais pour une réponse. */
  findCredentials(email: string) {
    return prisma.user.findUnique({ where: { email }, select: { id: true, role: true, passwordHash: true } });
  },

  /** `data` ne contient QUE les champs de la liste blanche (construit champ par champ par le service). */
  updateProfile(id: string, data: { firstName?: string; lastName?: string; phone?: string }): Promise<AccountRow> {
    return prisma.user.update({ where: { id }, data, select: accountSelect });
  },

  findAccount(id: string): Promise<AccountRow | null> {
    return prisma.user.findUnique({ where: { id }, select: accountSelect });
  },

  async emailExists(email: string): Promise<boolean> {
    return (await prisma.user.count({ where: { email } })) > 0;
  },

  createAccount(data: Prisma.UserCreateInput): Promise<AccountRow> {
    return prisma.user.create({ data, select: accountSelect });
  },

  findPublicProfile(id: string): Promise<PublicProfileRow | null> {
    return prisma.user.findUnique({ where: { id }, select: publicProfileSelect });
  },
};
