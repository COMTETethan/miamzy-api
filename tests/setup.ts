import { afterAll } from 'vitest';
import { prisma } from '../src/shared/db/prisma.js';
import { redis } from '../src/shared/redis.js';

// Ferme proprement les connexions à la fin de chaque fichier de test.
afterAll(async () => {
  await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
});
