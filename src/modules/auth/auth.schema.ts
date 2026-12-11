import { z } from 'zod';

/**
 * Inscription. Liste BLANCHE : seuls ces champs sont lus. Tout autre champ envoyé (« role », « isAdmin »…)
 * est ignoré : le rôle n'est jamais choisi par le client, le serveur impose CLIENT.
 */
export const registerBodySchema = z.object({
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.email({ message: 'email doit être une adresse e-mail valide.' }).trim().toLowerCase().max(255),
  phone: z.string().trim().regex(/^\+?[0-9 .-]{6,30}$/, { message: 'phone doit être un numéro de téléphone.' }),
  // 12 caractères minimum ; 128 maximum pour borner le coût du hachage.
  password: z.string().min(12, { message: 'Le mot de passe doit faire au moins 12 caractères.' }).max(128),
});
export type RegisterInput = z.output<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(255),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.output<typeof loginBodySchema>;
