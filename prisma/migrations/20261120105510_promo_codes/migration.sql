-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "discount_cents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "promo_code_id" UUID;

-- CreateTable
CREATE TABLE "promo_codes" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "discount_type" "DiscountType" NOT NULL,
    "value" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promo_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "promo_codes_code_key" ON "promo_codes"("code");

-- CreateIndex
CREATE INDEX "orders_promo_code_id_idx" ON "orders"("promo_code_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_promo_code_id_fkey" FOREIGN KEY ("promo_code_id") REFERENCES "promo_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Contraintes métier des promotions (ajoutées à la main).
-- ---------------------------------------------------------------------------
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_value_valid" CHECK (
  ("discount_type" = 'PERCENTAGE' AND "value" BETWEEN 1 AND 100)
  OR ("discount_type" = 'FIXED_AMOUNT' AND "value" > 0)
);
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_code_uppercase" CHECK ("code" = upper("code"));

-- Le total intègre désormais la réduction. Pour toutes les commandes existantes discount_cents = 0,
-- donc la nouvelle règle est strictement équivalente à l'ancienne (aucune donnée à migrer).
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_consistent";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_consistent" CHECK ("total_cents" = "subtotal_cents" + "delivery_fee_cents" - "discount_cents");
-- La réduction ne porte que sur les articles : elle ne dépasse jamais le sous-total ⇒ total jamais négatif.
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_valid" CHECK ("discount_cents" >= 0 AND "discount_cents" <= "subtotal_cents");
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_requires_promo" CHECK ("discount_cents" = 0 OR "promo_code_id" IS NOT NULL);
