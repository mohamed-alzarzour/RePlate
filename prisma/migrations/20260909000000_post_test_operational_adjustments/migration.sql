-- Post-Test Operational Adjustments Migration (Additive, Zero-Downtime Safe)
-- 1. Timed & permanent ban metadata on users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "bannedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "banExpiresAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "banReason" TEXT,
  ADD COLUMN IF NOT EXISTS "bannedByAdminId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_bannedByAdminId_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_bannedByAdminId_fkey"
      FOREIGN KEY ("bannedByAdminId") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 2. Restaurant daily auto-open vs manual-open setting
ALTER TABLE "restaurants"
  ADD COLUMN IF NOT EXISTS "autoOpenEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "manualOpenDate" TEXT;

-- 3. Revertable approved modification requests
ALTER TYPE "ModificationStatus" ADD VALUE IF NOT EXISTS 'REVERTED';

ALTER TABLE "modification_requests"
  ADD COLUMN IF NOT EXISTS "revertedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "revertedByAdminId" TEXT,
  ADD COLUMN IF NOT EXISTS "revertReason" TEXT;

-- 4. Admin-only Partner & Courier Portal Activity Logs
CREATE TABLE IF NOT EXISTS "portal_activity_logs" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "restaurantId" TEXT,
  "orderId" TEXT,
  "city" TEXT,
  "action" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "details" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "portal_activity_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "portal_activity_logs_actorId_createdAt_idx"
  ON "portal_activity_logs"("actorId", "createdAt");

CREATE INDEX IF NOT EXISTS "portal_activity_logs_restaurantId_createdAt_idx"
  ON "portal_activity_logs"("restaurantId", "createdAt");

CREATE INDEX IF NOT EXISTS "portal_activity_logs_city_actorRole_createdAt_idx"
  ON "portal_activity_logs"("city", "actorRole", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'portal_activity_logs_actorId_fkey'
  ) THEN
    ALTER TABLE "portal_activity_logs"
      ADD CONSTRAINT "portal_activity_logs_actorId_fkey"
      FOREIGN KEY ("actorId") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'portal_activity_logs_restaurantId_fkey'
  ) THEN
    ALTER TABLE "portal_activity_logs"
      ADD CONSTRAINT "portal_activity_logs_restaurantId_fkey"
      FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
