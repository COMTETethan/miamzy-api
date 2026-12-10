import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export const orderIdParamSchema = z.object({ orderId: z.uuid({ message: "orderId doit être un UUID." }) });
export const restaurantIdParamSchema = z.object({ restaurantId: z.uuid({ message: 'restaurantId doit être un UUID.' }) });

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  // Au-delà du maximum on PLAFONNE (pas d'erreur) : le client reçoit 100 éléments et la valeur appliquée.
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(DEFAULT_PAGE_SIZE)
    .transform((limit) => Math.min(limit, MAX_PAGE_SIZE)),
});
export type ListOrdersQuery = z.output<typeof listOrdersQuerySchema>;

const cartLineSchema = z.strictObject({
  menuItemId: z.uuid({ message: 'menuItemId doit être un UUID.' }),
  quantity: z.int().min(1).max(50),
});

export const createOrderBodySchema = z.strictObject({
  userId: z.uuid({ message: 'userId doit être un UUID.' }),
  // Le panier vide est volontairement accepté ici : c'est une règle MÉTIER (422 EMPTY_CART), vérifiée dans le service.
  items: z
    .array(cartLineSchema)
    .max(50)
    .refine((items) => new Set(items.map((i) => i.menuItemId)).size === items.length, {
      message: 'Un même menuItemId ne peut apparaître qu’une fois : regroupez les quantités.',
    }),
});
export type CreateOrderInput = z.output<typeof createOrderBodySchema>;
