import { z } from 'zod';

/**
 * Modification de son profil. Liste BLANCHE : prénom, nom, téléphone. Tout autre champ (role, email, passwordHash,
 * id…) est IGNORÉ : il n'est même pas transmis à la base. Le rôle ne se change jamais par cette route.
 */
export const updateProfileBodySchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: z.string().trim().regex(/^\+?[0-9 .-]{6,30}$/, { message: 'phone doit être un numéro de téléphone.' }),
  })
  .partial();
export type UpdateProfileInput = z.output<typeof updateProfileBodySchema>;
