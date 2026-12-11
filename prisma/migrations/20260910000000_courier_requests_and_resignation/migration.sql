-- AlterEnum: Add RESIGNED status to CourierApplicationStatus for voluntary approved courier resignations
ALTER TYPE "CourierApplicationStatus" ADD VALUE IF NOT EXISTS 'RESIGNED';

-- CreateEnum: CourierRequestType
DO $$ BEGIN
  CREATE TYPE "CourierRequestType" AS ENUM ('CITY_CHANGE', 'QUIT_COURIER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum: CourierRequestStatus
DO $$ BEGIN
  CREATE TYPE "CourierRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable: courier_requests
CREATE TABLE IF NOT EXISTS "courier_requests" (
    "id" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "type" "CourierRequestType" NOT NULL,
    "currentCity" TEXT,
    "requestedCity" TEXT,
    "reason" TEXT NOT NULL,
    "status" "CourierRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "reviewedByAdminId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courier_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "courier_requests_courierId_status_idx" ON "courier_requests"("courierId", "status");
CREATE INDEX IF NOT EXISTS "courier_requests_status_type_idx" ON "courier_requests"("status", "type");
CREATE INDEX IF NOT EXISTS "courier_requests_currentCity_idx" ON "courier_requests"("currentCity");
CREATE INDEX IF NOT EXISTS "courier_requests_requestedCity_idx" ON "courier_requests"("requestedCity");

DO $$ BEGIN
  ALTER TABLE "courier_requests"
    ADD CONSTRAINT "courier_requests_courierId_fkey"
    FOREIGN KEY ("courierId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "courier_requests"
    ADD CONSTRAINT "courier_requests_reviewedByAdminId_fkey"
    FOREIGN KEY ("reviewedByAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
