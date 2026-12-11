import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(100),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),
  // Étape 9 : envoi de position des livreurs (normal = 1 envoi / 5 s = 12 / min ; marge pour la gigue réseau).
  COURIER_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
  COURIER_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).default(60),
  // Filet par IP, très large : des livreurs derrière le même NAT mobile partagent une adresse.
  COURIER_IP_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(600),
  TRUST_PROXY: booleanString,
  IDEMPOTENCY_TTL_HOURS: z.coerce.number().int().min(1).default(24),
  // Bloc 2 — clé de signature des jetons (HS256). Jamais dans le code : uniquement dans l'environnement.
  JWT_SECRET: z
    .string()
    .min(32, { message: 'JWT_SECRET doit faire au moins 32 caractères.' })
    // Une valeur d'exemple ou répétitive (« aaaa… », « change-me-change-me… ») n'est pas aléatoire.
    .refine((secret) => new Set(secret).size >= 16, { message: 'JWT_SECRET doit être aléatoire (générez-le : openssl rand -base64 48).' })
    .refine((secret) => !/change.?me|secret|password|example|exemple/i.test(secret), {
      message: 'JWT_SECRET ressemble à une valeur d’exemple : générez-en une aléatoire.',
    }),
  // Durée de vie du jeton d'accès : 15 minutes au plus (configurable vers le bas pour tester l'expiration).
  JWT_TTL_SECONDS: z.coerce.number().int().min(1).max(900).default(900),
  // Bloc 2, étape 6 — anti force brute : N échecs sur un compte ⇒ compte bloqué pendant LOGIN_LOCK_SECONDS.
  LOGIN_MAX_FAILURES: z.coerce.number().int().min(1).default(5),
  LOGIN_LOCK_SECONDS: z.coerce.number().int().min(1).default(900),
  // Filet par IP (une machine qui essaie un mot de passe sur des milliers de comptes différents).
  LOGIN_IP_MAX_FAILURES: z.coerce.number().int().min(1).default(20),
});

// En local, charge .env s'il existe (ne remplace jamais une variable déjà définie).
try {
  process.loadEnvFile();
} catch {
  /* pas de fichier .env : on utilise l'environnement du processus */
}

export type Env = z.infer<typeof envSchema>;

/** Valide les variables d'environnement au démarrage : l'API refuse de démarrer si elles sont invalides. */
export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${issues}`);
  }
  return parsed.data;
}

export const env = parseEnv();
