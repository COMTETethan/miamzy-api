import { z } from 'zod';

export const createPaymentBodySchema = z.strictObject({
  method: z.enum(['CARD', 'PAYPAL', 'MEAL_VOUCHER'], { message: 'method doit valoir CARD, PAYPAL ou MEAL_VOUCHER.' }),
});
export type CreatePaymentInput = z.output<typeof createPaymentBodySchema>;
