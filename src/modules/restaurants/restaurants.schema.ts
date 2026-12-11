import { z } from 'zod';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '../orders/orders.schema.js';

/** `q` est une simple chaîne de 1 à 50 caractères : tout caractère est permis, il ne sera JAMAIS interprété comme du SQL. */
export const searchRestaurantsQuerySchema = z.object({
  q: z.string({ message: 'q est obligatoire.' }).trim().min(1, { message: 'q doit contenir au moins 1 caractère.' }).max(50),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(DEFAULT_PAGE_SIZE)
    .transform((limit) => Math.min(limit, MAX_PAGE_SIZE)),
});
export type SearchRestaurantsQuery = z.output<typeof searchRestaurantsQuerySchema>;
