-- Bloc 2, étape 4 : livreur chargé de chaque commande, et compte associé à chaque fiche livreur.
-- AlterTable
ALTER TABLE "couriers" ADD COLUMN     "user_id" UUID;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "courier_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "couriers_user_id_key" ON "couriers"("user_id");

-- CreateIndex
CREATE INDEX "orders_courier_id_idx" ON "orders"("courier_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "couriers" ADD CONSTRAINT "couriers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

