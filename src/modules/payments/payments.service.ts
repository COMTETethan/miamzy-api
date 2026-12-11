import type { UserPrincipal as Principal } from '../../shared/auth/principal.js';
import { prisma, type Tx } from '../../shared/db/prisma.js';
import { conflict, notFound, unprocessable } from '../../shared/errors/app-error.js';
import { fingerprint, runIdempotent, type StoredResponse } from './idempotency.js';
import { paymentsRepository } from './payments.repository.js';
import type { CreatePaymentInput } from './payments.schema.js';

export interface PaymentDto {
  id: string;
  orderId: string;
  amountCents: number;
  currency: 'EUR';
  method: string;
  status: string;
  createdAt: string;
}

/**
 * Paie une commande DANS la transaction fournie. Le montant est celui de la commande en base,
 * jamais une valeur envoyée par le client. Le verrou FOR UPDATE sérialise les paiements concurrents.
 */
export async function payOrderInTx(tx: Tx, orderId: string, input: CreatePaymentInput): Promise<PaymentDto> {
  const order = await paymentsRepository.lockOrder(tx, orderId);
  if (!order) throw notFound('ORDER_NOT_FOUND', 'La commande demandée est introuvable.');
  if (order.status === 'PAID' || order.status === 'DELIVERED') {
    throw conflict('ORDER_ALREADY_PAID', 'Cette commande a déjà été payée.');
  }
  if (order.status === 'CANCELLED') {
    throw unprocessable('ORDER_NOT_PAYABLE', 'Cette commande est annulée et ne peut pas être payée.');
  }

  const payment = await paymentsRepository.create(tx, { orderId, amountCents: order.total_cents, method: input.method });
  await paymentsRepository.markOrderPaid(tx, orderId, payment.createdAt);
  return {
    id: payment.id,
    orderId: payment.orderId,
    amountCents: payment.amountCents,
    currency: 'EUR',
    method: payment.method,
    status: payment.status,
    createdAt: payment.createdAt.toISOString(),
  };
}

export const PAYMENT_SCOPE = 'payment:create';

/**
 * Paiement idempotent : la clé est rattachée à l'utilisateur propriétaire de la commande et à
 * l'opération « paiement ». Même clé + même requête ⇒ même réponse, un seul paiement en base.
 */
export async function payOrderIdempotently(principal: Principal, orderId: string, input: CreatePaymentInput, key: string): Promise<StoredResponse> {
  // Seul le PROPRIÉTAIRE paie sa commande : celle d'un autre est « introuvable » (même réponse qu'inexistante).
  const order = await prisma.order.findFirst({ where: { id: orderId, userId: principal.userId }, select: { userId: true } });
  if (!order) throw notFound('ORDER_NOT_FOUND', 'La commande demandée est introuvable.');

  const requestHash = fingerprint('POST', `/api/v1/orders/${orderId}/payments`, input);
  return runIdempotent({ userId: order.userId, scope: PAYMENT_SCOPE, key, requestHash }, async (tx) => ({
    status: 201,
    body: await payOrderInTx(tx, orderId, input),
  }));
}
