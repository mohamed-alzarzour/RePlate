# RePlate — Stage 1 Publish-Ready Functional Completeness & Zero-Dead-End Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate every functional dead end, financial leak, security bypass, and region-hardcoding trap across RePlate so every role (Customer, Partner, Courier, Tier-3 City Admin, Tier-2 Regional Admin, Tier-1 Global Super Admin) has complete, self-healing workflows adaptable to any country, currency, and timezone worldwide without requiring post-publish code fixes.

**Architecture:** One additive, backward-compatible Prisma migration (`20260908000000_stage1_publish_ready_completeness`) establishes all missing relational columns (`Order.handoffPin`, `Order.disputeStatus`, `Order.refundedAmount`, `Order.courierAssignedAt`, `OrderGroup.idempotencyKey`, `DeliveryPricingRule` commercial + timezone fields, `Restaurant.timezone`/`isFeatured`, `Coupon`/`Offer` regional scoping, `Review` report/moderation fields, `SupportTicket.restaurantId`, `AuditLog.adminScopeRegion`, `User.pendingEmail*`, `SystemSetting`). Implementation then executes across **5 independently shippable, TDD-verified phases (F1 → F5)** where every phase passes `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, and `npm run build`.

**Tech Stack:** Next.js 16.2.9 (App Router, Turbopack), TypeScript 5, Prisma 7 + PostgreSQL 16, NextAuth v5, Stripe SDK, Tailwind CSS v4, Vitest 3.

**Spec:** `docs/superpowers/specs/2026-12-10-publish-ready-functional-zero-dead-ends-design.md`

## Global Constraints
- **Preserve Role Names & Hierarchy:** Keep `UserRole.ADMIN` with 3-tier pyramid (`GLOBAL`, `REGION`, `CITY`); never rename seeded admin accounts.
- **Last-Super-Admin Invariant:** Never allow deactivating, downgrading, or revoking the last active `GLOBAL` Super Admin (`activeGlobalCount >= 1`).
- **Strict TDD & Fresh Verification Gate:** Every task starts with failing tests (`vitest`), implements minimal clean code, passes all tests, and every phase concludes with fresh `npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0 && npm run build` (0 warnings, 0 errors).
- **React 19 Purity:** Never call impure functions (`Date.now()`) during render and never trigger synchronous `setState` inside `useEffect` (avoid `react-hooks/purity` and `react-hooks/set-state-in-effect`).
- **Backward Compatibility:** Keep legacy unit tests passing when partial Prisma mocks omit optional newly added models (e.g., guard `prisma.systemSetting?.findUnique` / `prisma.deliveryPricingRule?.findMany`).
- **Git Hygiene:** Commit atomically after each logical task/phase; NEVER stage `.agent/` or `.env`; NEVER push unless explicitly requested.

---

## Master File Structure Overview

### Schema & Core Domain Services
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260908000000_stage1_publish_ready_completeness/migration.sql`
- Create: `src/lib/services/order-cancellation.ts` (shared `cancelOrderWithRefund`, `recomputeOrderGroupStatus`)
- Create: `src/lib/currency.ts` (ISO 4217 minor units `0/2/3`, Stripe currency support matrix, `formatMoney`)
- Create: `src/lib/system-settings.ts` (typed `SystemSetting` getter/setter with defaults)
- Create: `src/lib/world-countries.ts` (country-to-cities & default IANA timezone mapping for global adaptability)
- Modify: `src/lib/services/order-inventory.ts` (also release `CouponUsage` + decrement `Coupon.usedCount`; add `reserveOrderInventoryForReactivation`)
- Modify: `src/lib/services/order-status.ts` (add `deliveryType`-aware transition validator)
- Modify: `src/lib/payment.ts` (ISO-decimal-aware minor units, dynamic currency, `metadata.orderId` on refunds)
- Modify: `src/lib/search-params.ts` (IANA `timezone` parameter in `isRestaurantOpenNow` & `computeNextOpeningDate`, fixing overnight post-midnight reopen)
- Modify: `src/lib/rescue-utils.ts` (per-timezone rescue windows & post-midnight shift anchoring)
- Modify: `src/lib/delivery-pricing.ts` & `src/lib/delivery-pricing-server.ts` (regional `serviceFeeRate`, `taxRate`, `minOrderFloor`, `timezone`, country fallback)
- Modify: `src/lib/auditLog.ts`, `src/lib/audit-log-formatter.ts`, `src/app/admin/logs/AuditLogsViewer.tsx` (register & format all Stage 1 audit actions + `'DELIVERY_PRICING'`/`'REVIEW'`/`'SYSTEM'` targets)
- Modify: `src/lib/admin-auth.ts`, `src/lib/admin-hierarchy.ts`, `src/lib/route-access.ts` (custom-country Regional Admin matching, historical revoked-admin log visibility, tightened portal access)

---

## Phase F0: Schema Migration & Audit Taxonomy Foundation

### Task 1: Additive Stage 1 Prisma Migration & Audit Action Registration

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260908000000_stage1_publish_ready_completeness/migration.sql`
- Modify: `src/lib/auditLog.ts`
- Modify: `src/lib/audit-log-formatter.ts`
- Modify: `src/app/admin/logs/AuditLogsViewer.tsx`
- Test: `src/lib/__tests__/audit-log-formatter.test.ts`

**Interfaces:**
- Produces:
  - Schema fields on `DeliveryPricingRule` (`serviceFeeRate`, `taxRate`, `minOrderFloor`, `timezone`), `Restaurant` (`timezone`, `isFeatured`, `featuredRank`), `Order` (`handoffPin`, `disputeStatus`, `disputeResolutionNote`, `refundedAmount`, `courierAssignedAt`), `OrderGroup` (`idempotencyKey`), `NightlyRescueClaim` (`expiringNotifiedAt`, non-unique `pickupCode` index), `Coupon` (`region`, `currency`), `Offer` (`region`), `Review` (`reportCount`, `reportedReason`, `hiddenReason`, `hiddenByAdminId`), `SupportTicket` (`restaurantId`), `AuditLog` (`adminScopeRegion`), `User` (`pendingEmail`, `pendingEmailToken`, `pendingEmailExpires`), and model `SystemSetting`.
  - Audit actions: `'ORDER_COURIER_REASSIGNED'`, `'ORDER_PARTIAL_REFUNDED'`, `'ORDER_DISPUTE_RESOLVED'`, `'REVIEW_HIDDEN'`, `'REVIEW_RESTORED'`, `'USER_EMAIL_VERIFIED'`, `'USER_SESSIONS_REVOKED'`, `'RESTAURANT_OWNER_TRANSFERRED'`, `'TICKET_TRIAGED'`, `'SYSTEM_BROADCAST_SENT'`.
  - Audit target types: `'REVIEW'`, `'DELIVERY_PRICING'`, `'SYSTEM'`.

- [ ] **Step 1: Add Stage 1 schema fields and `SystemSetting` model to `prisma/schema.prisma`**
  Add the exact columns listed under `Produces` above, dropping `@unique` on `NightlyRescueClaim.pickupCode` in favor of `@@index([pickupCode])`, and adding `@@index([status, paymentStatus, createdAt])` on `Order`.

- [ ] **Step 2: Author SQL migration `prisma/migrations/20260908000000_stage1_publish_ready_completeness/migration.sql`**
  Write idempotent `ALTER TABLE ... ADD COLUMN`, `DROP INDEX IF EXISTS "nightly_rescue_claims_pickupCode_key"`, `CREATE INDEX`, and `CREATE TABLE "system_settings"`.

- [ ] **Step 3: Validate, generate Prisma client, and apply migration locally**
  Run: `npx prisma validate && npx prisma generate && npx prisma migrate deploy`
  Expected: `The schema at prisma/schema.prisma is valid`, client generated, migration applied cleanly.

- [ ] **Step 4: Register new audit actions & target types in `auditLog.ts`, `audit-log-formatter.ts`, and `AuditLogsViewer.tsx`**
  Add all 10 new actions to `ALL_AUDIT_ACTIONS`, add `'REVIEW'` to `TargetType`, add human-readable formatters in `audit-log-formatter.ts`, and add `'DELIVERY_PRICING'`, `'REVIEW'`, `'SYSTEM'` to `TARGET_TYPES` filter in `AuditLogsViewer.tsx`.

- [ ] **Step 5: Add unit test in `src/lib/__tests__/audit-log-formatter.test.ts` and run tests**
  Test formatting of `ORDER_COURIER_REASSIGNED`, `REVIEW_HIDDEN`, `RESTAURANT_OWNER_TRANSFERRED`, and `SETTINGS_CHANGED`.
  Run: `npx vitest run src/lib/__tests__/audit-log-formatter.test.ts`
  Expected: PASS.

- [ ] **Step 6: Commit**
  ```bash
  git add prisma/schema.prisma prisma/migrations/20260908000000_stage1_publish_ready_completeness src/lib/auditLog.ts src/lib/audit-log-formatter.ts src/app/admin/logs/AuditLogsViewer.tsx src/lib/__tests__/audit-log-formatter.test.ts
  git commit -m "feat(db,audit): add Stage 1 schema fields, SystemSetting table, and extended audit taxonomy"
  ```

---

## Phase F1: Financial Integrity, Checkout Hardening, Coupons & Multi-Restaurant Refund Safety

### Task 2: Cart Coupon Contract Fix & Atomic Coupon Usage Release

**Files:**
- Modify: `src/app/api/coupons/validate/route.ts`
- Modify: `src/app/cart/page.tsx`
- Modify: `src/lib/services/order-inventory.ts`
- Modify: `src/app/api/checkout/route.ts`
- Test: `tests/stage1-f1-financial.test.ts`

**Interfaces:**
- Consumes: `Coupon.region`, `Coupon.currency`
- Produces:
  - `POST /api/coupons/validate` accepts `{ code, subtotal, region?, currency? }` (and tolerates legacy `cartTotal` alias) and returns `{ valid: true, discount, coupon: { code, discountType, value, minOrderAmount, currency, region, discountAmount } }`.
  - `releaseOrderInventory(tx, orderId, items, reason, now, options?)` additionally deletes `CouponUsage` rows for `orderId` and decrements `Coupon.usedCount` (`Math.max(0, usedCount - 1)`).

- [ ] **Step 1: Write failing tests in `tests/stage1-f1-financial.test.ts`**
  1. `POST /api/coupons/validate` returns `discount` & `coupon.discountAmount` + `coupon.minOrderAmount` when given `subtotal`, and rejects region/currency-mismatched coupons with `400`.
  2. `releaseOrderInventory()` deletes `CouponUsage` and decrements `Coupon.usedCount` when cancelling an order with `couponId`.
  3. Stripe `createPaymentIntent` failure rollback in `POST /api/checkout` releases coupon usage and sets `OrderGroup.status = 'CANCELLED'`.

- [ ] **Step 2: Run test to verify failure**
  Run: `npx vitest run tests/stage1-f1-financial.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement coupon contract alignment, cart fix, and coupon release**
  - Update `src/app/api/coupons/validate/route.ts` to accept `subtotal` (or fallback `cartTotal`), enforce `coupon.region` / `coupon.currency` when provided, and return `coupon.discountAmount` + `coupon.minOrderAmount` alongside top-level `discount`.
  - Update `src/app/cart/page.tsx` to send `{ code, subtotal: grandSubtotal, region, currency }`.
  - Update `src/lib/services/order-inventory.ts` to accept optional `couponId?: string | null` and atomically release `CouponUsage` + decrement `Coupon.usedCount` (using `updateMany({ where: { id: couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } })`).
  - Update `POST /api/checkout` Stripe-failure rollback block to also call `releaseOrderInventory` with `couponId` and set `orderGroup.status = 'CANCELLED'`.

- [ ] **Step 4: Run test to verify PASS & commit**
  Run: `npx vitest run tests/stage1-f1-financial.test.ts tests/checkout-api.test.ts`
  Expected: PASS.
  ```bash
  git add src/app/api/coupons/validate/route.ts src/app/cart/page.tsx src/lib/services/order-inventory.ts src/app/api/checkout/route.ts tests/stage1-f1-financial.test.ts
  git commit -m "fix(coupons): align cart coupon contract and release coupon usage on cancel or rollback"
  ```

---

### Task 3: Unified `cancelOrderWithRefund()`, `OrderGroup` Partial-Refund Isolation & Checkout Guards

**Files:**
- Create: `src/lib/services/order-cancellation.ts`
- Modify: `src/lib/payment.ts`
- Modify: `src/app/api/webhooks/stripe/route.ts`
- Modify: `src/app/api/orders/[orderId]/cancel/route.ts`
- Modify: `src/app/api/restaurant/orders/[id]/route.ts`
- Modify: `src/app/api/admin/route.ts`
- Modify: `src/app/api/orders/[orderId]/route.ts`
- Modify: `src/app/api/checkout/route.ts`
- Modify: `src/app/api/orders/[orderId]/reorder/route.ts`
- Modify: `src/presentation/components/features/restaurant/OrdersManagement.tsx`
- Test: `tests/stage1-f1-financial.test.ts`

**Interfaces:**
- Produces:
  - `cancelOrderWithRefund({ orderId, actorId, actorRole, reason, autoRefundStripe, releaseStock })` in `src/lib/services/order-cancellation.ts`
  - `recomputeOrderGroupStatus(tx, orderGroupId)` in `src/lib/services/order-cancellation.ts`
  - `reserveOrderInventoryForReactivation(tx, orderId, items, now)` in `src/lib/services/order-inventory.ts`

- [ ] **Step 1: Write failing tests in `tests/stage1-f1-financial.test.ts`**
  1. `charge.refunded` webhook with `refund.metadata.orderId = 'ord_A'` refunds ONLY `ord_A` and leaves sibling `ord_B` in the same `OrderGroup` completely untouched (`CONFIRMED`/`COMPLETED`).
  2. Restaurant cancelling a paid Stripe order (`PATCH /api/restaurant/orders/[id]`) automatically refunds Stripe, records `Payment(REFUNDED)`, clears pre-pickup `courierId`, notifies courier + customer, and emits SSE.
  3. `POST /api/checkout` rejects `APPLE_PAY`/`GOOGLE_PAY`/`PAYPAL` (`400`), rejects orders outside `operatingHours` (`400`), rejects disallowed `paymentMethod` (`400`), enforces required `MenuItemOption` choices (`400`), and deduplicates repeated requests carrying the same `Idempotency-Key` header.
  4. `POST /api/admin` `reactivate_order` rejects `paymentStatus === 'FAILED'` or `'PROCESSING'` (`400`), re-reserves `MenuItem.soldCount`, and restores `NightlyRescueClaim.status` to `'CONFIRMED'`.
  5. `POST /api/orders/[orderId]/cancel` uses atomic conditional update (`where: { id, status: { in: ['PENDING', 'CONFIRMED'] } }`) preventing mid-flight race conditions.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f1-financial.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `order-cancellation.ts`, scoped Stripe webhook, and checkout/reactivation fixes**
  - Update `src/lib/payment.ts` `refundPayment()` to accept `metadata?: Record<string, string>` (passing `orderId`, `orderGroupId`) and dynamic `currency` (no hardcoded `'try'`).
  - Create `src/lib/services/order-cancellation.ts` with `cancelOrderWithRefund()` and `recomputeOrderGroupStatus()`.
  - Update `src/app/api/webhooks/stripe/route.ts`:
    - On `payment_intent.succeeded`: mark `paymentStatus: 'COMPLETED'`, keep `status: 'PENDING'` (sending urgent kitchen notification + SSE chime so kitchen consents before dispatch!), activate `NightlyRescueClaim` `PENDING → CONFIRMED`, recompute `OrderGroup.status`.
    - On `charge.refunded`: resolve target `orderId` from refund metadata (`charge.refunds?.data` metadata `orderId`), updating ONLY the targeted child order(s) and `refundedAmount`, never touching unrefunded sibling orders.
  - Wire `cancelOrderWithRefund()` into:
    - `PATCH /api/restaurant/orders/[id]` (auto-refund Stripe, clear pre-pickup `courierId` + notify courier, enforce `deliveryType`-specific transitions).
    - `POST /api/orders/[orderId]/cancel` (atomic conditional lock, handle multi-restaurant `PROCESSING` group cancel cleanly, emit SSE).
    - `POST /api/admin` (`cancel_order` auto-refunds paid Stripe orders if not already refunded; `refund_order` releases stock on pre-delivery refunds; `reactivate_order` blocks `FAILED`/`PROCESSING` payments and calls `reserveOrderInventoryForReactivation()`).
    - `PATCH /api/orders/[orderId]` (stop bypassing inventory/refund/jurisdiction checks).
  - Add idempotency check (`Idempotency-Key` → `OrderGroup.idempotencyKey`), `paymentMethod` restriction, `operatingHours`, `restaurant.paymentMethods`, and required `MenuItemOption` checks in `POST /api/checkout`, plus live-option revalidation in `POST /api/orders/[orderId]/reorder`.
  - Add structured cancellation reason modal in `OrdersManagement.tsx`, hide Cancel on `PICKED_UP`/`ON_THE_WAY`, and label `PICKUP` completion `"Mark Handed Over"`.

- [ ] **Step 4: Run tests & full Phase F1 verification gate**
  Run: `npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0`
  Expected: 0 TS errors, all tests PASS, 0 lint warnings.

- [ ] **Step 5: Commit Phase F1**
  ```bash
  git add src/lib/services/order-cancellation.ts src/lib/services/order-inventory.ts src/lib/payment.ts src/app/api/webhooks/stripe/route.ts src/app/api/orders/ src/app/api/restaurant/orders/ src/app/api/admin/route.ts src/app/api/checkout/route.ts src/presentation/components/features/restaurant/OrdersManagement.tsx tests/stage1-f1-financial.test.ts
  git commit -m "feat(payments,orders): unify cancel-with-refund, isolate multi-restaurant refunds, and harden checkout"
  ```

---

## Phase F2: Global Adaptability — Multi-Currency, Per-Region Timezones, Commercial Levers & Custom Countries

### Task 4: ISO Currency Engine, Per-Region Timezones & Country-Aware Regional Scope

**Files:**
- Create: `src/lib/currency.ts`
- Create: `src/lib/world-countries.ts`
- Modify: `src/lib/search-params.ts`
- Modify: `src/lib/rescue-utils.ts`
- Modify: `src/lib/delivery-pricing.ts`
- Modify: `src/lib/delivery-pricing-server.ts`
- Modify: `src/lib/admin-hierarchy.ts`
- Modify: `src/lib/admin-auth.ts`
- Modify: `src/app/api/admin/manage-admins/route.ts`
- Test: `tests/stage1-f2-global-regions.test.ts`

**Interfaces:**
- Produces:
  - `toMinorUnits(amount: number, currencyCode: string): number`, `fromMinorUnits(minor: number, currencyCode: string): number`, `isStripeCardCurrencySupported(currencyCode: string): boolean`, `formatMoney(amount: number, currencyCode?: string, symbolOverride?: string): string` in `src/lib/currency.ts`.
  - `getCountryPresetCities(countryOrRegion: string): string[]`, `getDefaultTimezoneForRegion(regionOrCountry: string): string`, `isCityInCountryOrRegion(city: string, scopeRegion: string): boolean` in `src/lib/world-countries.ts`.
  - `isRestaurantOpenNow(hours, now, closedEarlyUntil, timezone?)` & `computeNextOpeningDate(hours, now, timezone?)` (supporting overnight `18:00–02:00` shifts closed after midnight!).

- [ ] **Step 1: Write failing tests in `tests/stage1-f2-global-regions.test.ts`**
  1. `toMinorUnits(20, 'EUR') === 2000`, `toMinorUnits(20, 'TND') === 20000`, `toMinorUnits(500, 'JPY') === 500`; `isStripeCardCurrencySupported('TND') === false`, `isStripeCardCurrencySupported('EUR') === true`.
  2. `computeNextOpeningDate()` for an `18:00–02:00` overnight restaurant closed at `00:30` local time reopens at **today's `18:00`** (not tomorrow!), and works accurately in `Europe/Berlin`, `Africa/Tunis`, and `America/New_York`.
  3. Creating a Regional Admin with `adminScopeRegion: 'Germany'` resolves German preset cities (`Berlin`, `Munich`, `Hamburg`, ...) and permits creating a `CITY` Admin for `'Berlin'` (`201`) while blocking `'Istanbul'` (`403`).

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f2-global-regions.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `currency.ts`, `world-countries.ts`, timezone-aware opening hours, and country-aware hierarchy**
  - Create `src/lib/currency.ts` and wire into `src/lib/payment.ts`.
  - Create `src/lib/world-countries.ts` mapping major countries (`Turkey`, `Germany`, `United Kingdom`, `France`, `Spain`, `Italy`, `Netherlands`, `Tunisia`, `Morocco`, `Egypt`, `Saudi Arabia`, `United Arab Emirates`, `Qatar`, `United States`, `Canada`, `Japan`, `Brazil`, etc.) to cities & default IANA timezones, and integrate into `getPresetCitiesForRegion` (`src/lib/admin-hierarchy.ts`) and `findCityOutsideRegionalScope` (`src/app/api/admin/manage-admins/route.ts`).
  - Update `src/lib/search-params.ts` (`isRestaurantOpenNow`, `computeNextOpeningDate`) and `src/lib/rescue-utils.ts` to take IANA `timezone` via `Intl.DateTimeFormat` and handle post-midnight overnight shifts.
  - Extend `DeliveryPricingConfig` (`src/lib/delivery-pricing.ts` & `delivery-pricing-server.ts`) with `serviceFeeRate`, `taxRate`, `minOrderFloor`, and `timezone`.

- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/stage1-f2-global-regions.test.ts src/lib/__tests__/delivery-pricing.test.ts src/lib/__tests__/operating-hours.test.ts src/lib/__tests__/admin-hierarchy.test.ts`
  Expected: PASS.
  ```bash
  git add src/lib/currency.ts src/lib/world-countries.ts src/lib/payment.ts src/lib/search-params.ts src/lib/rescue-utils.ts src/lib/delivery-pricing.ts src/lib/delivery-pricing-server.ts src/lib/admin-hierarchy.ts src/lib/admin-auth.ts src/app/api/admin/manage-admins/route.ts tests/stage1-f2-global-regions.test.ts
  git commit -m "feat(global): add ISO currency engine, per-region IANA timezones, and country-aware regional scope"
  ```

---

### Task 5: End-to-End Currency, Regional Tax/Service Fee, Region-Scoped Coupons/Offers & Featured Stores

**Files:**
- Modify: `src/app/api/admin/delivery-pricing/route.ts` & `src/app/admin/pricing/page.tsx`
- Modify: `src/app/api/delivery-fee/route.ts` & `src/app/api/checkout/route.ts` & `src/lib/checkout-calculator.ts`
- Modify: `src/app/api/admin/coupons/route.ts` & `src/app/api/admin/offers/route.ts` & `src/app/admin/marketing/page.tsx`
- Modify: `src/app/api/admin/restaurants/route.ts`, `src/app/api/admin/restaurants/[id]/route.ts`, `src/app/admin/restaurants/RegionalRestaurantModals.tsx`
- Modify: `src/app/cart/page.tsx`, `src/presentation/components/features/checkout/StripePaymentModal.tsx`
- Modify: `src/app/tracking/[orderId]/page.tsx`, `src/presentation/components/features/tracking/OrderStatusTimeline.tsx`
- Modify: `src/app/api/user/orders/route.ts`, `src/presentation/components/features/profile/OrderHistory.tsx`
- Modify: `src/lib/email.ts`, `src/emails/OrderConfirmation.tsx`
- Modify: `src/app/admin/orders/page.tsx`, `src/presentation/components/features/admin/OrderDetailModal.tsx`, `src/presentation/components/features/admin/AdminDashboard.tsx`
- Test: `tests/stage1-f2-global-regions.test.ts`

- [ ] **Step 1: Write failing tests in `tests/stage1-f2-global-regions.test.ts`**
  1. `POST /api/checkout` uses regional `currencyCode`, `serviceFeeRate`, and `taxRate` for **both** `DELIVERY` and `PICKUP` orders, rejects mixed-currency baskets (`400`), and rejects Stripe card payment when `isStripeCardCurrencySupported(currency)` is false (e.g. `TND` → `400` suggesting Cash).
  2. `POST /api/admin/coupons` & `POST /api/admin/offers` (region-wide when `restaurantId` is null): allowed for Tier-2 Regional Admin scoped strictly to their region (`201`), blocked (`403`) for Tier-3 City Admin and Tier-1 Global Admin, and cross-region edit/delete returns `403`.
  3. `PATCH /api/admin/restaurants/[id]` allows Tier-2 Regional Admin to toggle `isFeatured`/`featuredRank` AND transfer `ownerEmail` (with `RESTAURANT_OWNER_TRANSFERRED` audit log); blocks `adminNotes` wipe in `PATCH /api/admin/manage-admins` for non-Global callers.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f2-global-regions.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement regional commercial levers & end-to-end currency propagation**
  - Add `serviceFeeRate`, `taxRate`, `minOrderFloor`, and `timezone` inputs to `PUT /api/admin/delivery-pricing` and `/admin/pricing/page.tsx`.
  - Resolve regional pricing rule in `POST /api/checkout` & `GET /api/delivery-fee` for ALL fulfillment types; pass `serviceFeeRate` & `taxRate` into `calculateRestaurantOrderTotals`; pass real `currency` to Stripe; return `cardSupported` in `/api/delivery-fee`.
  - Enforce Tier-2 Regional scoping on `Coupon` (`region`, `currency`) and `Offer` (`region`, allowing region-wide offers with `restaurantId: null` for Tier-2 Regional Admins); add `isReadOnlyOversight` banner & button guards in `/admin/marketing/page.tsx`.
  - Fix `'BURGER'` → `'BURGERS'` and `'COFFEE_TEA'` → `'COFFEE'` in `RegionalRestaurantModals.tsx`; add `isFeatured`/`featuredRank` and **Transfer Ownership** (`ownerEmail`) controls; strip `adminNotes` mutation for non-Global callers in `PATCH /api/admin/manage-admins` and hide the textarea in `admins/page.tsx`.
  - Replace hardcoded `₺` with `formatMoney(amount, currency)` across Cart, `StripePaymentModal`, Tracking, `OrderStatusTimeline`, `OrderHistory` (exposing `currency` in `GET /api/user/orders`), `OrderConfirmation.tsx`, and Admin order/dashboard views.

- [ ] **Step 4: Run full Phase F2 verification gate & commit**
  Run: `npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0 && npm run build`
  Expected: Exit 0 across all checks.
  ```bash
  git add src/app/api/admin/delivery-pricing/ src/app/admin/pricing/ src/app/api/delivery-fee/ src/app/api/checkout/route.ts src/lib/checkout-calculator.ts src/app/api/admin/coupons/ src/app/api/admin/offers/ src/app/admin/marketing/ src/app/api/admin/restaurants/ src/app/admin/restaurants/RegionalRestaurantModals.tsx src/app/api/admin/manage-admins/route.ts src/app/admin/users/admins/page.tsx src/app/cart/page.tsx src/presentation/components/features/checkout/StripePaymentModal.tsx src/app/tracking/ src/presentation/components/features/tracking/OrderStatusTimeline.tsx src/app/api/user/orders/route.ts src/presentation/components/features/profile/OrderHistory.tsx src/lib/email.ts src/emails/OrderConfirmation.tsx src/app/admin/orders/page.tsx src/presentation/components/features/admin/OrderDetailModal.tsx src/presentation/components/features/admin/AdminDashboard.tsx tests/stage1-f2-global-regions.test.ts
  git commit -m "feat(regions,currency): enforce regional currency, tax/service fees, scoped coupons/offers, and featured stores"
  ```

---

## Phase F3: PIN-Verified Rescue Delivery & Pickup, Courier Isolation, Cron Watchdogs & Zero-Limbo Partner Moderation

### Task 6: PIN-Verified Nightly Rescue (Delivery + Pickup) & Payment-Gated Verification

**Files:**
- Modify: `src/app/api/checkout/route.ts`
- Modify: `src/app/api/orders/[orderId]/route.ts`
- Modify: `src/app/api/user/orders/route.ts`
- Modify: `src/app/api/restaurant/rescue/verify-pickup/route.ts`
- Modify: `src/presentation/components/features/restaurant/RescuePickupVerifier.tsx`
- Modify: `src/app/api/courier/orders/[id]/status/route.ts`
- Modify: `src/app/courier/CourierPortalClient.tsx`
- Modify: `src/app/api/restaurant/orders/route.ts` & `src/app/api/restaurant/orders/stream/route.ts`
- Test: `tests/stage1-f3-rescue-courier-partner.test.ts`

**Interfaces:**
- Produces:
  - Single 6-digit `Order.handoffPin` (`RP-XXXXXX`) shared across all rescue claims in an order, masked until `paymentStatus === 'COMPLETED'` (for card orders) or `CASH`.
  - `PATCH /api/courier/orders/[id]/status` accepts optional `handoffPin?: string`, REQUIRED when `order.isRescueOrder && nextStatus === 'DELIVERED'` (rejecting missing/wrong PIN with `400`).
  - `POST /api/restaurant/rescue/verify-pickup` rejects `PENDING`/`NO_SHOW`/`CANCELLED` claims, checks branch `restaurantId`, supports audited manual counter override (`manualOverride: { orderNumber, phoneLast4, reason }`), and emits SSE.

- [ ] **Step 1: Write failing tests in `tests/stage1-f3-rescue-courier-partner.test.ts`**
  1. Card rescue checkout (`PROCESSING`) hides `handoffPin`/`pickupCodes` in response; `POST /api/restaurant/rescue/verify-pickup` rejects `PENDING` unpaid claim with `400`.
  2. Courier marking a `DELIVERY` rescue order `DELIVERED` without `handoffPin` or with wrong PIN fails `400`; with matching `handoffPin` succeeds `200`, sets all `NightlyRescueClaim.status = 'PICKED_UP'` and `Order.status = 'DELIVERED'`.
  3. `GET /api/restaurant/orders` excludes unpaid `paymentStatus: 'PROCESSING'` card drafts.
  4. `GET /api/restaurant/rescue/verify-pickup` never leaks plaintext `pickupCode` in the response payload.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f3-rescue-courier-partner.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement PIN-verified rescue delivery & pickup flows**
  - Generate ONE retry-safe `handoffPin` per rescue order in `POST /api/checkout`, store on `Order.handoffPin` & all child `NightlyRescueClaim.pickupCode`s, withhold from API/tracking until `CONFIRMED` for card orders, include in `OrderConfirmation` email & `GET /api/user/orders` once confirmed.
  - Enforce `handoffPin` verification in `PATCH /api/courier/orders/[id]/status` when `order.isRescueOrder && nextStatus === 'DELIVERED'`; add a sleek **"Enter Customer Rescue PIN"** modal inside `CourierPortalClient.tsx` when clicking **Mark Delivered** on rescue orders (with **Contact City Admin** button if customer's phone died).
  - Harden `POST /api/restaurant/rescue/verify-pickup` (block `PENDING`/`NO_SHOW`/wrong branch, mark all order claims `PICKED_UP` + `Order` `DELIVERED`, emit SSE, support audited manual counter override) and strip plaintext `pickupCode` from `GET`.
  - Filter out `paymentStatus: 'PROCESSING'` orders from `GET /api/restaurant/orders` and `orders/stream`.

- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/stage1-f3-rescue-courier-partner.test.ts`
  Expected: PASS.
  ```bash
  git add src/app/api/checkout/route.ts src/app/api/orders/\[orderId\]/route.ts src/app/api/user/orders/route.ts src/app/api/restaurant/rescue/verify-pickup/route.ts src/presentation/components/features/restaurant/RescuePickupVerifier.tsx src/app/api/courier/orders/\[id\]/status/route.ts src/app/courier/CourierPortalClient.tsx src/app/api/restaurant/orders/ tests/stage1-f3-rescue-courier-partner.test.ts
  git commit -m "feat(rescue,courier): implement payment-gated PIN verification for both delivery and self-pickup"
  ```

---

### Task 7: Courier City Isolation, Dispute Pipeline, Appeal Reliability, Cron Watchdogs & Partner Moderation

**Files:**
- Modify: `src/app/api/courier/available-orders/route.ts`, `src/app/api/courier/orders/[id]/accept/route.ts`, `src/app/api/courier/location/route.ts`, `src/app/courier/CourierPortalClient.tsx`
- Modify: `src/app/api/admin/courier-applications/route.ts`, `src/app/api/admin/couriers/[id]/route.ts`, `src/app/api/courier/apply/messages/route.ts`, `src/app/profile/become-courier/page.tsx`
- Modify: `src/app/api/cron/rescue-lifecycle/route.ts`, `src/app/api/rescue/route.ts`, `src/app/api/rescue/impact/route.ts`, `src/app/api/restaurant/rescue-bulk/route.ts`
- Modify: `src/app/api/restaurant/early-close/route.ts`, `src/app/api/restaurant/[id]/route.ts`, `src/app/restaurant/dashboard/RestaurantDashboardClient.tsx`
- Modify: `src/app/api/restaurant/route.ts`, `src/app/api/restaurant/menu/[itemId]/route.ts`, `src/app/api/restaurant/offers/route.ts`, `src/app/api/restaurant/analytics/route.ts`
- Modify: `src/presentation/components/features/restaurant/MenuManagement.tsx`, `src/presentation/components/features/restaurant/RestaurantSettings.tsx`
- Test: `tests/stage1-f3-rescue-courier-partner.test.ts`

- [ ] **Step 1: Write failing tests in `tests/stage1-f3-rescue-courier-partner.test.ts`**
  1. `GET /api/courier/available-orders` & `POST /api/courier/orders/[id]/accept` strictly scope by `courierProfile.city`, reject offline couriers (`400`), reject couriers holding >= 3 active orders (`409`), and never overwrite `courierProfile.city`.
  2. Post-pickup courier `CANCELLED` ("Not Delivered") sets `disputeStatus: 'PENDING_REVIEW'`, cancels rescue claims, and notifies area City/Regional Admins.
  3. `GET /api/admin/courier-applications` filters `status` & `city` in Prisma `WHERE` (so `SUSPENDED` appeals are never truncated); suspending a courier updates `latestApp.city` to their operating city.
  4. `POST /api/cron/rescue-lifecycle`: expires `PROCESSING` orders > 15 min old, auto-cancels unaccepted `PENDING` orders > 30 min old via `cancelOrderWithRefund()`, auto-releases pre-pickup stale couriers (`courierAssignedAt` > 30 min old), and marks expired `PICKUP` rescue claims `NO_SHOW` (leaving `DELIVERY` rescue orders untouched!).
  5. Editing a `REJECTED` menu item via `PUT /api/restaurant/menu/[itemId]` creates a fresh `PENDING` `ModificationRequest`; deleting a menu item auto-cancels open requests; `rescue-bulk` blocks unapproved dishes (`400`); `early-close` hides rescue listings and returns active-order counts.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f3-rescue-courier-partner.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement all courier, cron watchdog, early-close, and partner moderation fixes**
  - Enforce courier city matching, `isAvailable === true`, concurrent cap (3), non-null `city`, `courierAssignedAt = now`, stop `cityDraft` clobbering, add mid-delivery **"Report Issue / Contact City Admin"** button in `CourierPortalClient.tsx`.
  - Push `WHERE` filters into Prisma on `GET /api/admin/courier-applications`; sync `latestApp.city` on suspend; auto-migrate legacy `APPROVED` appeals on non-courier users in `/api/courier/apply/messages`; prefill rejected reapply form & handle `?activate=1` JWT refresh in `/profile/become-courier`.
  - Upgrade `src/app/api/cron/rescue-lifecycle/route.ts` with: (a) 15-min unpaid card reaper, (b) 30-min unaccepted `PENDING` auto-cancel + refund, (c) 30-min stale pre-pickup courier auto-release, (d) 30-min `RESCUE_EXPIRING` reminder + post-window `PICKUP`-only `NO_SHOW` sweep, (e) deduplicated once-daily `soldCount` reset (stored in `SystemSetting`), (f) skipping inactive/closed-early stores in Step 1 & respecting `SCHEDULED` stores in Step 4.
  - Fix `rescue-bulk` post-midnight window, `approvalStatus === 'APPROVED'` check, and `quantityAvailable >= quantityClaimed`; add `restaurantCity` & `closedEarlyUntil` filter in `GET /api/rescue`; split COD vs. Stripe payout in `GET /api/restaurant/analytics`.
  - Fix `PUT /api/restaurant/menu/[itemId]` & `DELETE /api/restaurant/menu/[itemId]`, return menu modification feedback in `GET /api/restaurant` & `MenuManagement.tsx`, route menu notifications to `?tab=menu`, diff only changed fields in `RestaurantSettings.tsx`/`MenuManagement.tsx` + always `revalidateTag`, remove `"Other"` city, and verify `menuItemId` ownership on `PATCH /api/restaurant/offers`.

- [ ] **Step 4: Run full Phase F3 verification gate & commit**
  Run: `npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0 && npm run build`
  Expected: Exit 0.
  ```bash
  git add src/app/api/courier/ src/app/courier/CourierPortalClient.tsx src/app/api/admin/courier-applications/route.ts src/app/api/admin/couriers/\[id\]/route.ts src/app/profile/become-courier/page.tsx src/app/api/cron/rescue-lifecycle/route.ts src/app/api/rescue/ src/app/api/restaurant/ src/app/restaurant/dashboard/RestaurantDashboardClient.tsx src/presentation/components/features/restaurant/ tests/stage1-f3-rescue-courier-partner.test.ts
  git commit -m "feat(ops): enforce courier city isolation, cron self-healing watchdogs, appeal reliability, and zero-limbo partner moderation"
  ```

---

## Phase F4: Tier-3 City Admin Intervention Toolkit, Unified Support, Review Moderation & Auth/Address Recovery

### Task 8: City Admin Order Intervention (`PATCH /api/admin/orders/[orderId]`), Review Moderation & User Recovery

**Files:**
- Modify: `src/app/api/admin/orders/[orderId]/route.ts`
- Modify: `src/presentation/components/features/admin/OrderDetailModal.tsx`
- Modify: `src/app/admin/orders/page.tsx`
- Create: `src/app/api/admin/reviews/route.ts`
- Create: `src/app/api/admin/reviews/[id]/route.ts`
- Create: `src/app/api/reviews/[id]/route.ts`
- Modify: `src/presentation/components/features/restaurant/ReviewsSection.tsx`
- Modify: `src/app/api/admin/users/[id]/route.ts`
- Modify: `src/app/admin/users/page.tsx`
- Modify: `src/presentation/components/features/admin/UserDetailsModal.tsx`
- Test: `tests/stage1-f4-admin-support-reviews-auth.test.ts`

**Interfaces:**
- Produces:
  - `PATCH /api/admin/orders/[orderId]` actions: `unassign_courier`, `reassign_courier` (`courierId`), `force_status` (`DELIVERED` | `CANCELLED`, `reason`), `partial_refund` (`amount`, `reason`), `resolve_dispute` (`resolutionNote`, optional `refundAmount`).
  - `PATCH` / `DELETE /api/reviews/[id]` (author edit/delete) + `POST /api/reviews/[id]` (`action: 'report'`, `reason`) + `GET /api/admin/reviews` & `PATCH /api/admin/reviews/[id]` (City/Regional hide/restore `isVisible` + atomic `Restaurant.rating`/`reviewCount` recalc).
  - `PATCH /api/admin/users/[id]` additions: audit-logged `emailVerified`, `forceSignOut: true` (`tokenVersion++`), and ban-safety checks (block `409` on in-transit courier, release pre-pickup orders, pause owned active restaurants).

- [ ] **Step 1: Write failing tests in `tests/stage1-f4-admin-support-reviews-auth.test.ts`**
  1. City Admin can `unassign_courier`, `reassign_courier` (only active city courier), `force_status: 'DELIVERED'` (with reason), and `partial_refund` (validating `amount <= order.total - order.refundedAmount` and unique Stripe idempotency key); Global Admin gets `403`.
  2. Customer can edit (`PATCH`) and delete (`DELETE`) their own review and review a 2nd delivered order (`orderId`-scoped); City Admin can hide/restore a reported review (`PATCH /api/admin/reviews/[id]`), recalculating `Restaurant.rating` & `reviewCount`.
  3. Banning a courier holding an in-transit `PICKED_UP` order via `PATCH /api/admin/users/[id]` returns `409`; verifying email writes `USER_EMAIL_VERIFIED` audit log; force sign-out increments `tokenVersion` and writes `USER_SESSIONS_REVOKED`.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f4-admin-support-reviews-auth.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement City Admin order intervention, review moderation, and user recovery**
  - Add `PATCH` handler to `src/app/api/admin/orders/[orderId]/route.ts` and expose clean operational action buttons + dispute badge inside `OrderDetailModal.tsx` & `/admin/orders/page.tsx`.
  - Implement `/api/reviews/[id]/route.ts` and `/api/admin/reviews/**`; fix repeat-order eligibility in `ReviewsSection.tsx` (passing `?orderId=` from `OrderHistory.tsx` & `OrderStatusTimeline.tsx`); add a Reviews Moderation panel accessible from `/admin/restaurants`.
  - Add `emailVerified` toggle + **Force Sign-Out** + safe ban checks in `PATCH /api/admin/users/[id]` & `UserDetailsModal.tsx`, and fix `prompt() === null` cancel bugs.

- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/stage1-f4-admin-support-reviews-auth.test.ts`
  Expected: PASS.
  ```bash
  git add src/app/api/admin/orders/\[orderId\]/route.ts src/presentation/components/features/admin/OrderDetailModal.tsx src/app/admin/orders/page.tsx src/app/api/admin/reviews/ src/app/api/reviews/\[id\]/route.ts src/presentation/components/features/restaurant/ReviewsSection.tsx src/presentation/components/features/profile/OrderHistory.tsx src/presentation/components/features/tracking/OrderStatusTimeline.tsx src/app/api/admin/users/\[id\]/route.ts src/app/admin/users/page.tsx src/presentation/components/features/admin/UserDetailsModal.tsx tests/stage1-f4-admin-support-reviews-auth.test.ts
  git commit -m "feat(city-admin,reviews): add order intervention toolkit, review moderation, and user recovery controls"
  ```

---

### Task 9: Zero-Black-Hole Unified Support, Email Verification UI, Safe Self-Delete & Address Isolation

**Files:**
- Modify: `src/app/api/support/conversations/route.ts`, `src/app/api/admin/support/route.ts`, `src/app/api/support/tickets/[ticketId]/messages/route.ts`, `src/lib/actions/support.ts`
- Modify: `src/app/profile/support/SupportPageClient.tsx`, `src/presentation/components/features/support/ContactSupportButton.tsx`, `src/presentation/components/features/admin/SupportDashboard.tsx`
- Modify: `src/app/restaurant/dashboard/RestaurantDashboardClient.tsx`
- Modify: `src/lib/auth.ts`, `src/lib/actions/auth.ts`, `src/app/login/page.tsx`, `src/app/profile/page.tsx`, `src/app/profile/settings/page.tsx`, `src/app/profile/security/page.tsx`, `src/app/reset-password/page.tsx`
- Modify: `src/app/api/user/profile/route.ts`, `src/app/api/auth/verify-email/route.ts`, `src/app/api/auth/change-password/route.ts`
- Modify: `src/presentation/stores/addressStore.ts`, `src/presentation/components/features/profile/SavedAddresses.tsx`, `src/app/api/user/addresses/route.ts`
- Test: `tests/stage1-f4-admin-support-reviews-auth.test.ts`

- [ ] **Step 1: Write failing tests in `tests/stage1-f4-admin-support-reviews-auth.test.ts`**
  1. Support ticket routing priority: Partner owning Karabük restaurant (living in Istanbul) routes to `'Karabük'`; Courier without personal address routes to `courierProfile.city`; Partner/Courier can attach orders they own/deliver; area admins receive notifications on ticket creation.
  2. `DELETE /api/user/profile` blocks `409` if user holds an in-transit courier order, releases pre-pickup orders, and pauses owned live restaurants; `PATCH /api/user/profile` email change writes `pendingEmail` (does NOT overwrite `user.email` until verified).
  3. `POST /api/user/addresses` rejects `(0, 0)` coordinates for delivery addresses (`400`).

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f4-admin-support-reviews-auth.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement unified support routing, auth/verification UX, and address isolation**
  - Unify region resolution (`order.restaurant.city` → `restaurant.city` → `courierProfile.city` → `ownedRestaurants[0].city` → `address.city` → explicit `city`), allow Partner/Courier order attachment, notify area admins on creation.
  - Wire `?orderId=` & `?restaurantId=` + Order/Branch/City selectors in `SupportPageClient.tsx`, enable reply/reopen on `RESOLVED` tickets, persist `ContactSupportButton` ticket state across toggles, pass `?restaurantId=` from Partner Dashboard, show role badges & `OrderDetailModal` link in `SupportDashboard.tsx`.
  - Add email verification badge + **Resend Verification Email** button + `?verified=` banners in `/profile` & `/login`; implement verify-before-swap `pendingEmail` in `PATCH /api/user/profile` & `GET /api/auth/verify-email`; surface distinct **Account Suspended** banner with configurable support contact on `/login`; guard `DELETE /api/user/profile`; align password hints & fix `/profile/security` link and remove duplicate fake toggles in `/profile`.
  - Scope `useAddressStore` by `userId` (clear on sign-out), reject `(0, 0)` coordinates in `POST /api/user/addresses` & `SavedAddresses.tsx`, and remove hardcoded `country=tr` geocoding restriction.

- [ ] **Step 4: Run full Phase F4 verification gate & commit**
  Run: `npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0 && npm run build`
  Expected: Exit 0.
  ```bash
  git add src/app/api/support/ src/app/api/admin/support/ src/lib/actions/support.ts src/app/profile/support/ src/presentation/components/features/support/ src/presentation/components/features/admin/SupportDashboard.tsx src/app/restaurant/dashboard/RestaurantDashboardClient.tsx src/lib/auth.ts src/lib/actions/auth.ts src/app/login/page.tsx src/app/profile/ src/app/reset-password/page.tsx src/app/api/user/ src/app/api/auth/ src/presentation/stores/addressStore.ts src/presentation/components/features/profile/SavedAddresses.tsx tests/stage1-f4-admin-support-reviews-auth.test.ts
  git commit -m "feat(support,auth,address): eliminate support black holes, add email verification UX, and isolate user addresses"
  ```

---

## Phase F5: Global Governance Radar, Atomic Deactivation Cleanup, City SLA Health, Settings & RBAC Hardening

### Task 10: Governance Health Radar, Atomic Cleanup, Last-Super-Admin Guard & Deadlock-Breaking Overrides

**Files:**
- Create: `src/app/api/admin/governance-health/route.ts`
- Modify: `src/app/api/admin/manage-admins/route.ts`
- Modify: `src/app/api/admin/modification-requests/route.ts` & `src/app/api/admin/modification-requests/[id]/route.ts` & `src/app/admin/requests/page.tsx`
- Modify: `src/app/api/admin/support/route.ts` & `src/app/api/admin/support/[id]/route.ts`
- Modify: `src/app/api/admin/logs/route.ts`
- Modify: `src/app/api/admin/route.ts`
- Modify: `src/presentation/components/features/admin/AdminDashboard.tsx`
- Test: `tests/stage1-f5-governance-hardening.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/admin/governance-health`: returns `{ uncoveredCities, nullRegionTickets, orphanedModRequests, orphanedTickets, brokenRegionalAdmins, citySlaHealth }`.
  - Global Super Admin deadlock-breaking overrides: `PATCH /api/admin/support/[id]` (`action: 'triage_region'`, `region`, or `action: 'reassign_internal'`, `targetAdminId`), `PATCH /api/admin/modification-requests/[id]` (`action: 'unclaim'` for Global/Regional).

- [ ] **Step 1: Write failing tests in `tests/stage1-f5-governance-hardening.test.ts`**
  1. Deactivating/revoking the **last active `GLOBAL` Super Admin** fails with `400`.
  2. Deactivating/revoking a City Admin atomically unclaims their `ModificationRequest`s (`assignedAdminId = null`), resets their `IN_PROGRESS` customer tickets to `OPEN`, flags open `ADMIN_INTERNAL` tickets, and preserves their historical `AuditLog` entries for their Regional Admin.
  3. `GET /api/admin/governance-health` detects uncovered cities (with pending restaurants/courier apps/tickets), `region: null` tickets, and deactivated admins' orphaned work.
  4. Global Super Admin can triage a `region: null` ticket (`triage_region`) and unclaim a stuck `ModificationRequest`, while still receiving `403` on routine operational order/restaurant mutations.
  5. Regional Admin can view and reclaim subordinate City Admins' `ModificationRequest`s and filter `SupportDashboard` by subordinate City Admin.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f5-governance-hardening.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement Governance Radar, atomic deactivation cleanup, Regional SLA & overrides**
  - Add last-Super-Admin guard + atomic `$transaction` cleanup (unclaim mod requests, reset `IN_PROGRESS` tickets to `OPEN` + notify Regional Admin, detach subordinate `supervisorId`s) in `PATCH`/`DELETE /api/admin/manage-admins`.
  - Persist `adminScopeRegion` in `createAuditLog` and update `GET /api/admin/logs` to include historical logs of revoked subordinate admins.
  - Create `GET /api/admin/governance-health` (real uncovered cities, `region: null` tickets, orphaned work, broken regions, and per-city SLA metrics for Regional Admins) and wire into `AdminDashboard.tsx` (replacing hardcoded `uncoveredRegions: []`).
  - Add Global triage/unclaim overrides and Regional reclaim/scope-toggle support in `/api/admin/support/[id]`, `/api/admin/modification-requests/**`, and `/admin/requests/page.tsx` (adding `isReadOnlyOversight` banner for Global Admin).

- [ ] **Step 4: Run tests & commit**
  Run: `npx vitest run tests/stage1-f5-governance-hardening.test.ts`
  Expected: PASS.
  ```bash
  git add src/app/api/admin/governance-health/ src/app/api/admin/manage-admins/route.ts src/app/api/admin/modification-requests/ src/app/admin/requests/page.tsx src/app/api/admin/support/ src/app/api/admin/logs/route.ts src/app/api/admin/route.ts src/lib/auditLog.ts src/presentation/components/features/admin/AdminDashboard.tsx tests/stage1-f5-governance-hardening.test.ts
  git commit -m "feat(governance): add Governance Health Radar, atomic admin deactivation cleanup, City SLA health, and triage overrides"
  ```

---

### Task 11: Platform System Settings, Targeted Broadcasts & Cross-Tier Non-Admin Route RBAC Hardening

**Files:**
- Create: `src/lib/system-settings.ts`
- Create: `src/app/api/admin/settings/route.ts`
- Create: `src/app/api/admin/broadcast/route.ts`
- Create: `src/app/admin/settings/page.tsx`
- Modify: `src/app/admin/AdminNavShell.tsx`
- Modify: `src/app/api/checkout/route.ts` & `src/app/api/auth/register/route.ts` (honor `SystemSetting` maintenance / checkout / signup switches)
- Modify: `src/app/api/restaurant/route.ts`, `src/app/api/restaurant/orders/[id]/route.ts`, `src/app/api/restaurant/menu/route.ts`, `src/app/api/restaurant/menu/[itemId]/route.ts`, `src/app/api/restaurant/offers/route.ts`, `src/app/api/restaurant/early-close/route.ts`, `src/app/api/restaurant/rescue-mode/route.ts`, `src/app/api/restaurant/rescue-bulk/route.ts`, `src/app/api/restaurant/reviews/[reviewId]/reply/route.ts`, `src/app/api/courier/orders/[id]/accept/route.ts`, `src/app/api/courier/orders/[id]/status/route.ts`, `src/app/api/support/conversations/route.ts`, `src/lib/route-access.ts`
- Test: `tests/stage1-f5-governance-hardening.test.ts`

- [ ] **Step 1: Write failing tests in `tests/stage1-f5-governance-hardening.test.ts`**
  1. `PUT /api/admin/settings` & `POST /api/admin/broadcast`: allowed ONLY for `GLOBAL` Super Admin (`200`, logs `SETTINGS_CHANGED` / `SYSTEM_BROADCAST_SENT`); returns `403` for `REGION`/`CITY` admins; when `maintenanceMode: true` or `checkoutEnabled: false`, `POST /api/checkout` returns `503`.
  2. Cross-tier bypass closed: Global Super Admin and out-of-city City Admin calling `PATCH /api/restaurant/orders/[id]`, `POST /api/restaurant/early-close`, or `POST /api/restaurant/reviews/[reviewId]/reply` receive `403` instead of bypassing ownership/jurisdiction.

- [ ] **Step 2: Run test to verify failures**
  Run: `npx vitest run tests/stage1-f5-governance-hardening.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement System Settings, Broadcasts, and Non-Admin RBAC Hardening**
  - Create `src/lib/system-settings.ts`, `/api/admin/settings`, `/api/admin/broadcast`, and `/admin/settings` (adding `Settings` link in Global Super Admin's `AdminNavShell.tsx`).
  - Check `getSystemSettings()` in `POST /api/checkout` and `POST /api/auth/register` (gracefully defaulting to enabled when `prisma.systemSetting` is not mocked in legacy tests).
  - Replace all raw `session.user.role === 'ADMIN'` bypasses in `/api/restaurant/**`, `/api/courier/**`, `/api/orders/[orderId]/cancel`, and `/api/support/conversations` with strict `requireAdmin()` + `requireOperationalAdmin()` + `canAdminAccessCity()` + `createAuditLog()`, and tighten `src/lib/route-access.ts`.

- [ ] **Step 4: Run FINAL Stage 1 Full Verification Gate & Commit**
  Run: `npx prisma validate && npx tsc --noEmit && npm test && npm run lint -- --max-warnings=0 && npm run build`
  Expected: Exit code `0`, 0 TS errors, 0 ESLint warnings, 100% test suites passing, full Next.js production build green.
  ```bash
  git add src/lib/system-settings.ts src/app/api/admin/settings/ src/app/api/admin/broadcast/ src/app/admin/settings/ src/app/admin/AdminNavShell.tsx src/app/api/checkout/route.ts src/app/api/auth/register/route.ts src/app/api/restaurant/ src/app/api/courier/ src/app/api/orders/ src/app/api/support/conversations/route.ts src/lib/route-access.ts tests/stage1-f5-governance-hardening.test.ts
  git commit -m "feat(platform,security): add Global System Settings, targeted broadcasts, and close cross-tier RBAC bypasses"
  ```
