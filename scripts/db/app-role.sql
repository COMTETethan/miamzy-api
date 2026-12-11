-- Compte PostgreSQL de l'API, avec le MINIMUM de droits (cours, chapitre 2, notion 7).
-- À exécuter avec le compte PROPRIÉTAIRE des tables (celui des migrations). __APP_DB_PASSWORD__ est remplacé au moment
-- de l'exécution par les scripts (mot de passe alphanumérique, vérifié), jamais écrit ici.
-- Idempotent : peut être relancé après chaque migration.

DO $$
BEGIN
  -- 1. Le rôle : peut se connecter, rien d'autre (ni superutilisateur, ni création de base ou de rôle).
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'miamzy_app') THEN
    CREATE ROLE miamzy_app LOGIN;
  END IF;
  ALTER ROLE miamzy_app WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '__APP_DB_PASSWORD__';
  -- 2. Accès à la base et au schéma, SANS droit d'y créer des objets (pas de CREATE TABLE).
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO miamzy_app', current_database());
END $$;

REVOKE CREATE ON SCHEMA public FROM miamzy_app;
GRANT USAGE ON SCHEMA public TO miamzy_app;

-- 3. Lire et écrire des LIGNES, rien de plus : ni DROP, ni ALTER, ni TRUNCATE (réservés au propriétaire).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO miamzy_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO miamzy_app;
-- Les tables créées PLUS TARD par les migrations (même propriétaire) reçoivent automatiquement les mêmes droits.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO miamzy_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO miamzy_app;

-- 4. L'historique des migrations ne regarde pas l'API.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    REVOKE ALL ON TABLE public._prisma_migrations FROM miamzy_app;
  END IF;
END $$;
