import { toDisplayName } from '../orders/orders.mapper.js';

/**
 * DTO PUBLIC du profil — liste blanche. Seuls ces champs peuvent sortir de l'API.
 * Ni e-mail, ni téléphone, ni hash de mot de passe : ils ne sont même pas lus en base.
 */
export interface PublicUserProfileDto {
  id: string;
  firstName: string;
  displayName: string;
  memberSince: string;
  ordersCount: number;
}

export interface PublicProfileRow {
  id: string;
  firstName: string;
  lastName: string;
  createdAt: Date;
  _count: { orders: number };
}

export function toPublicUserProfile(row: PublicProfileRow): PublicUserProfileDto {
  return {
    id: row.id,
    firstName: row.firstName,
    displayName: toDisplayName(row.firstName, row.lastName),
    memberSince: row.createdAt.toISOString(),
    ordersCount: row._count.orders,
  };
}

/**
 * DTO du compte, renvoyé UNIQUEMENT à son propriétaire (inscription, « mon compte »).
 * Liste blanche : le hash du mot de passe n'en fait jamais partie.
 */
export interface AccountDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: 'CLIENT' | 'COURIER' | 'ADMIN';
  createdAt: string;
  /** Fiche livreur rattachée (rôle COURIER) : l'identifiant à utiliser pour envoyer sa position. */
  courierId: string | null;
}

export interface AccountRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: 'CLIENT' | 'COURIER' | 'ADMIN';
  createdAt: Date;
  courierProfile: { id: string } | null;
}

export function toAccountDto(row: AccountRow): AccountDto {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
    courierId: row.courierProfile?.id ?? null,
  };
}
