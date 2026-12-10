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
