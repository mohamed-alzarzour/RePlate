-- AlterEnum
ALTER TYPE "CourierApplicationStatus" ADD VALUE IF NOT EXISTS 'SUSPENDED';

-- AlterTable
ALTER TABLE "restaurants"
ADD COLUMN "closedEarlyUntil" TIMESTAMP(3),
ADD COLUMN "closedEarlyReason" TEXT;

-- CreateTable
CREATE TABLE "delivery_pricing_rules" (
    "id" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "city" TEXT NOT NULL DEFAULT '',
    "currencyCode" TEXT NOT NULL DEFAULT 'TRY',
    "currencySymbol" TEXT NOT NULL DEFAULT '₺',
    "tiers" JSONB NOT NULL,
    "maxDistanceKm" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "outOfRangePolicy" TEXT NOT NULL DEFAULT 'SURCHARGE',
    "overflowFee" DOUBLE PRECISION NOT NULL DEFAULT 80,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedByAdminId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_pricing_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_pricing_rules_region_idx" ON "delivery_pricing_rules"("region");

-- CreateIndex
CREATE INDEX "delivery_pricing_rules_city_idx" ON "delivery_pricing_rules"("city");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_pricing_rules_region_city_key" ON "delivery_pricing_rules"("region", "city");

-- AddForeignKey
ALTER TABLE "delivery_pricing_rules" ADD CONSTRAINT "delivery_pricing_rules_updatedByAdminId_fkey" FOREIGN KEY ("updatedByAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
