-- CreateTable
CREATE TABLE "couriers" (
    "id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "couriers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courier_positions" (
    "courier_id" UUID NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy_meters" DOUBLE PRECISION,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "courier_positions_pkey" PRIMARY KEY ("courier_id")
);

-- AddForeignKey
ALTER TABLE "courier_positions" ADD CONSTRAINT "courier_positions_courier_id_fkey" FOREIGN KEY ("courier_id") REFERENCES "couriers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Contraintes métier (ajoutées à la main) : un téléphone qui bugue ne peut pas écrire de coordonnées absurdes.
-- ---------------------------------------------------------------------------
ALTER TABLE "courier_positions" ADD CONSTRAINT "courier_positions_latitude_valid" CHECK ("latitude" BETWEEN -90 AND 90);
ALTER TABLE "courier_positions" ADD CONSTRAINT "courier_positions_longitude_valid" CHECK ("longitude" BETWEEN -180 AND 180);
ALTER TABLE "courier_positions" ADD CONSTRAINT "courier_positions_accuracy_valid" CHECK ("accuracy_meters" IS NULL OR "accuracy_meters" >= 0);
