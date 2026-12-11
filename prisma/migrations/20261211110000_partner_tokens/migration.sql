-- Bloc 2, étape 10 : jetons partenaires en lecture seule, révocables un par un.
-- CreateTable
CREATE TABLE "partner_tokens" (
    "id" UUID NOT NULL,
    "partner_name" VARCHAR(100) NOT NULL,
    "restaurant_id" UUID NOT NULL,
    "scope" VARCHAR(50) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "partner_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "partner_tokens_restaurant_id_idx" ON "partner_tokens"("restaurant_id");

-- AddForeignKey
ALTER TABLE "partner_tokens" ADD CONSTRAINT "partner_tokens_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "partner_tokens" ADD CONSTRAINT "partner_tokens_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

