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

/**
 * Ligne de panier : le client envoie un article et une quantité, RIEN d'autre. Un prix, un nom ou un total envoyé
 * est ignoré (z.object retire les champs non prévus) : le prix est toujours celui de la carte, en base.
 * La quantité doit être un entier ; sa plage (1 à 50) est une règle métier vérifiée par le service (422).
 */
const cartLineSchema = z.object({
  menuItemId: z.uuid({ message: 'menuItemId doit être un UUID.' }),
  quantity: z.int({ message: 'quantity doit être un nombre entier.' }),
});
export const MIN_QUANTITY = 1;
export const MAX_QUANTITY = 50;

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

/** Statuts connus. Le corps est lu comme une simple chaîne : une valeur inconnue est une erreur MÉTIER (422). */
export const ORDER_STATUSES = ['PENDING', 'PAID', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export const updateStatusBodySchema = z.object({
  status: z.string({ message: 'status est obligatoire.' }).trim().max(30),
});
