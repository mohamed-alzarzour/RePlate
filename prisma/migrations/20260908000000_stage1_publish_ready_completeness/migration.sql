-- Stage 1 Publish-Ready Completeness & Global Adaptability Migration

-- 1. User pending email change verification (verify-before-swap)
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "pendingEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingEmailToken" TEXT,
  ADD COLUMN IF NOT EXISTS "pendingEmailExpires" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "users_pendingEmailToken_key" ON "users"("pendingEmailToken");

-- 2. Restaurant timezone & Regional Admin featured merchandising
ALTER TABLE "restaurants"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT,
  ADD COLUMN IF NOT EXISTS "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "featuredRank" INTEGER;

-- 3. Order handoff PIN, dispute review, partial refunds & courier assignment timestamp
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "courierAssignedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "refundedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "handoffPin" TEXT,
  ADD COLUMN IF NOT EXISTS "disputeStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "disputeResolutionNote" TEXT;

CREATE INDEX IF NOT EXISTS "orders_status_paymentStatus_createdAt_idx"
  ON "orders"("status", "paymentStatus", "createdAt");

-- 4. OrderGroup checkout idempotency key
ALTER TABLE "order_groups"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "order_groups_idempotencyKey_key" ON "order_groups"("idempotencyKey");

-- 5. NightlyRescueClaim shared order-level PIN index & expiring reminder dedupe
DROP INDEX IF EXISTS "nightly_rescue_claims_pickupCode_key";

ALTER TABLE "nightly_rescue_claims"
  ADD COLUMN IF NOT EXISTS "expiringNotifiedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "nightly_rescue_claims_pickupCode_idx" ON "nightly_rescue_claims"("pickupCode");

-- 6. Review reporting & admin moderation columns
ALTER TABLE "reviews"
  ADD COLUMN IF NOT EXISTS "reportCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "reportedReason" TEXT,
  ADD COLUMN IF NOT EXISTS "hiddenReason" TEXT,
  ADD COLUMN IF NOT EXISTS "hiddenByAdminId" TEXT;

-- 7. SupportTicket branch linking
ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "restaurantId" TEXT;

CREATE INDEX IF NOT EXISTS "support_tickets_restaurantId_idx" ON "support_tickets"("restaurantId");

-- 8. AuditLog region snapshot (preserves historical regional visibility after revocation)
ALTER TABLE "audit_logs"
  ADD COLUMN IF NOT EXISTS "adminScopeRegion" TEXT;

CREATE INDEX IF NOT EXISTS "audit_logs_adminScopeRegion_idx" ON "audit_logs"("adminScopeRegion");

-- 9. Regional scoping for Coupons & Offers
ALTER TABLE "coupons"
  ADD COLUMN IF NOT EXISTS "region" TEXT,
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'TRY';

CREATE INDEX IF NOT EXISTS "coupons_region_idx" ON "coupons"("region");

ALTER TABLE "offers"
  ADD COLUMN IF NOT EXISTS "region" TEXT;

CREATE INDEX IF NOT EXISTS "offers_region_idx" ON "offers"("region");

-- 10. DeliveryPricingRule commercial levers & regional IANA timezone
ALTER TABLE "delivery_pricing_rules"
  ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Europe/Istanbul',
  ADD COLUMN IF NOT EXISTS "serviceFeeRate" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
  ADD COLUMN IF NOT EXISTS "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0.08,
  ADD COLUMN IF NOT EXISTS "minOrderFloor" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 11. Global Platform System Settings table
CREATE TABLE IF NOT EXISTS "system_settings" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "updatedByAdminId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);
