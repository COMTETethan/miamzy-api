export type Role = 'CLIENT' | 'COURIER' | 'ADMIN';

export interface Account {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: Role;
  createdAt: string;
  courierId: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface OrderSummary {
  id: string;
  status: OrderStatus;
  restaurant: { id: string; name: string };
  user: { id: string; displayName: string };
  itemsCount: number;
  totalCents: number;
  discountCents: number;
  promoCode: string | null;
  createdAt: string;
}

export type OrderStatus = 'PENDING' | 'PAID' | 'DELIVERED' | 'CANCELLED';

export interface Order extends Omit<OrderSummary, 'itemsCount'> {
  items: { id: string; name: string; unitPriceCents: number; quantity: number; lineTotalCents: number }[];
  subtotalCents: number;
  deliveryFeeCents: number;
  paidAt: string | null;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  deliveryFeeCents: number;
}

export interface Menu extends Restaurant {
  items: { id: string; name: string; priceCents: number; isAvailable: boolean }[];
}

export interface Session {
  token: string;
  expiresAt: number;
  account: Account;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING: 'En attente',
  PAID: 'Payée',
  DELIVERED: 'Livrée',
  CANCELLED: 'Annulée',
};

export const ROLE_LABEL: Record<Role, string> = { CLIENT: 'Client', COURIER: 'Livreur', ADMIN: 'Admin' };
