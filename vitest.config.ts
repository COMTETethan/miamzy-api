import { randomBytes } from 'node:crypto';
import { defineConfig } from 'vitest/config';

try {
  process.loadEnvFile();
} catch {
  /* pas de .env : on utilise l'environnement (CI) */
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const testRedisUrl = process.env.TEST_REDIS_URL;
if (!testDatabaseUrl || !testRedisUrl) throw new Error('TEST_DATABASE_URL et TEST_REDIS_URL sont obligatoires pour lancer les tests.');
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
      REDIS_URL: testRedisUrl,
      TRUST_PROXY: 'true',
      RATE_LIMIT_MAX: '1000',
      RATE_LIMIT_WINDOW_SECONDS: '60',
      // Clé de signature propre à chaque lancement des tests : aucune clé écrite dans le dépôt.
      JWT_SECRET: randomBytes(48).toString('base64'),
    },
  },
});
