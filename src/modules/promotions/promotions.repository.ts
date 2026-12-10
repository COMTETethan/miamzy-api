import { prisma } from '../../shared/db/prisma.js';

export const promotionsRepository = {
  findByCode(code: string) {
    return prisma.promoCode.findUnique({
      where: { code },
      select: { id: true, code: true, discountType: true, value: true, expiresAt: true, isActive: true },
    });
  },
};
