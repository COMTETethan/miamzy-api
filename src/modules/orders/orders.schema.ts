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

/**
 * Corps de création de commande. Bloc 2 : `userId` n'en fait plus partie (le client est celui du jeton) ;
 * `z.object` IGNORE les champs non prévus (ex. un `userId` envoyé par une ancienne application).
 */
export const createOrderBodySchema = z.object({
  // Le panier vide est volontairement accepté ici : c'est une règle MÉTIER (422 EMPTY_CART), vérifiée dans le service.
  items: z
    .array(cartLineSchema)
    .max(50)
    .refine((items) => new Set(items.map((i) => i.menuItemId)).size === items.length, {
      message: 'Un même menuItemId ne peut apparaître qu’une fois : regroupez les quantités.',
    }),
  // Étape 7 : champ FACULTATIF (ajout rétrocompatible). Absent ou null ⇒ comportement V1 inchangé.
  promoCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{3,32}$/, { message: 'promoCode doit contenir 3 à 32 caractères alphanumériques.' })
    .nullish(),
});
export type CreateOrderInput = z.output<typeof createOrderBodySchema>;
