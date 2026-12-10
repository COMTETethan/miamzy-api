import { afterAll } from 'vitest';
import { prisma } from '../src/shared/db/prisma.js';

// Ferme proprement les connexions à la fin de chaque fichier de test.
afterAll(async () => {
  await prisma.$disconnect();
});
