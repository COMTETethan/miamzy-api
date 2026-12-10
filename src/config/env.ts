import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  IDEMPOTENCY_TTL_HOURS: z.coerce.number().int().min(1).default(24),
});

// En local, charge .env s'il existe (ne remplace jamais une variable déjà définie).
try {
  process.loadEnvFile();
} catch {
  /* pas de fichier .env : on utilise l'environnement du processus */
}

export type Env = z.infer<typeof envSchema>;

/** Valide les variables d'environnement au démarrage : l'API refuse de démarrer si elles sont invalides. */
function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
