import type { PaymentMethod } from '@prisma/client';
import type { Tx } from '../../shared/db/prisma.js';

export const paymentsRepository = {
  /** Verrouille la ligne de la commande (SELECT ... FOR UPDATE) jusqu'à la fin de la transaction. */
  async lockOrder(tx: Tx, orderId: string) {
    const rows = await tx.$queryRaw<{ id: string; status: string; total_cents: number }[]>`
      SELECT id, status::text AS status, total_cents FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  },

  create(tx: Tx, data: { orderId: string; amountCents: number; method: PaymentMethod }) {
    return tx.payment.create({
      data,
      select: { id: true, orderId: true, amountCents: true, method: true, status: true, createdAt: true },
    });
  },

  markOrderPaid(tx: Tx, orderId: string, paidAt: Date) {
    return tx.order.update({ where: { id: orderId }, data: { status: 'PAID', paidAt }, select: { id: true } });
  },
};
