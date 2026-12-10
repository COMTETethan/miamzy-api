import { defineConfig } from 'vitest/config';

try {
  process.loadEnvFile();
} catch {
  /* pas de .env : on utilise l'environnement (CI) */
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL est obligatoire pour lancer les tests.');
if (testDatabaseUrl === process.env.DATABASE_URL) throw new Error('La base de test doit être différente de la base de développement.');

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    setupFiles: ['tests/setup.ts'],
    // Une seule base de test partagée : les fichiers s'exécutent l'un après l'autre.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL: testDatabaseUrl,
    },
  },
});
