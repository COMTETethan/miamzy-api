-- Bloc 2, étape 1 : rôle de chaque compte. Les comptes existants deviennent des clients (valeur par défaut).
-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('CLIENT', 'COURIER', 'ADMIN');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'CLIENT';
