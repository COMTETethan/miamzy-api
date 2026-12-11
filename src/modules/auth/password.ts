import argon2 from 'argon2';

/**
 * Hachage des mots de passe : Argon2id, une fonction LENTE exprès (mémoire + temps) et salée automatiquement.
 * Un SHA-256 se calcule des milliards de fois par seconde sur une carte graphique : une base volée serait
 * cassée en quelques heures. Avec Argon2id, chaque essai coûte ~50 ms et 19 Mo de mémoire.
 */
const ARGON2_OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false; // hash illisible (ex. compte de test) : jamais d'exception vers le client
  }
}
