# RePlate — Stage 1: Publish-Ready Functional Completeness & Zero-Dead-End Design Specification

**Date:** 2026-12-10  
**Status:** Approved (Stage 1 of 2 — Functional & Logical Completeness; Stage 2 defines Mass-Scale Technical Architecture for Millions of Users)  
**Source Audit:** Complete codebase scan across Customer, Checkout/Payments, Multi-Currency, Nightly Rescue, Partner, Courier, Support, Reviews, Auth, and the 3-Tier Admin Governance Matrix.

---

## 1. Goal & Guiding Operational Principles

Bring RePlate to **100% functional, publish-ready completeness** where:
1. **Zero Dead Ends:** Every failure state (abandoned checkout, vanished courier, cancelled paid order, rejected menu item, missed rescue pickup, deactivated admin, uncovered city, or unrouted ticket) has an automated recovery path or an explicit authorized human resolver.
2. **Clear 3-Tier Governance Boundaries (No Overlap, No Black Holes):**
   - **Tier 3 — City Admin:** Full daily problem-solving authority for local orders, restaurants, couriers, reviews, users, and support tickets strictly inside their 1–3 assigned cities.
   - **Tier 2 — Regional Admin:** Full strategic, commercial, and supervisory authority for their country/region (City Admin team management, direct restaurant/menu CRUD, regional currency, distance delivery pricing, regional service fee % & tax %, regional coupons & region-wide offers, featured restaurants, subordinate workload reclaim/reassignment, and City-by-City SLA monitoring).
   - **Tier 1 — Global Super Admin:** Platform governance, admin pyramid management, system-wide settings & broadcasts, and a **Governance Health Radar + Triage Override** to break deadlocks (assigning regions onto `region: null` tickets, unclaiming orphaned items from deactivated admins, reassigning inactive `ADMIN_INTERNAL` escalations, and assigning admins to uncovered cities) without absorbing routine local operations.
3. **Financial & Data Integrity First:** Payments, refunds, inventory, coupons, pickup PINs, and multi-currency formatting are strictly authoritative on the server and consistent end-to-end.

---

## 2. Approved Business Policies

| Policy Area | Approved Decision |
|---|---|
| **Uncovered Cities & Null-Region Tickets** | **Governance Radar + Triage Override:** Global Super Admin sees a live radar of uncovered cities & `region: null` tickets, can assign a city/region to unrouted tickets, unclaim orphaned items, and assign Regional/City Admins (daily operations stay in Tier 2/3). |
| **Paid Order Cancellations & Failed Deliveries** | **Auto-refund on restaurant cancel; dispute review on post-pickup courier failure:** Restaurant cancellation of a paid Stripe order automatically refunds Stripe (and clears/notifies pre-pickup courier). Post-pickup courier `Not Delivered` flags the order for City Admin dispute resolution (with new Reassign Courier, Force-Resolve, and Partial Refund tools). |
| **Tier-2 Regional Commercial Authority** | **Regional Admin owns all commercial levers:** Regional Coupons, Region-Wide Offers, Regional Currency, Distance Pricing, Regional Service Fee % & Tax %, Featured Restaurants, and City SLA Supervision. City Admins handle local daily operations and review moderation. |
| **Nightly Rescue & Unpaid Checkouts** | **PIN-Verified Delivery + Self-Pickup + Strict Payment Gating + 15-Min Expiry:** Nightly Rescue supports BOTH `DELIVERY` and `PICKUP` with **1 single 6-digit handoff PIN (`RP-XXXXXX`) per order**. For `PICKUP`, staff verifies the PIN at the counter; for `DELIVERY`, the courier must enter the customer's PIN inside `/courier` to complete `Mark Delivered` (no courier self-bypass; City Admin can force-resolve if customer's phone died). PINs are withheld until card payment succeeds; unpaid card checkouts auto-expire after 15 min; `NO_SHOW` auto-expiration applies strictly to uncollected `PICKUP` rescue orders (non-refundable by default, admin can override). |

---

## 3. Workstream A — Checkout, Payments, Refunds & Multi-Currency Integrity

### A.1 Cart Promo/Coupon Contract & Release on Cancellation
- **Contract Alignment:** Update `src/app/cart/page.tsx` to send `{ code, subtotal: grandSubtotal, region, currency }` to `POST /api/coupons/validate`, and parse the returned `{ discount, coupon: { code, discountType, value, minOrderAmount, currency } }` cleanly.
- **Atomic Release:** Update `releaseOrderInventory()` (`src/lib/services/order-inventory.ts`) and Stripe init-failure rollback (`src/app/api/checkout/route.ts`) to delete the order's `CouponUsage` record and atomically decrement `Coupon.usedCount` (floored at `0`) whenever an order is cancelled or fails payment before delivery.

### A.2 Multi-Restaurant `OrderGroup` Partial Refund & Cancellation Safety
- **Targeted Stripe Refund Tracking:** Include `metadata: { orderId, orderGroupId, refundReason }` on every `paymentService.refundPayment()` call and use a unique per-refund idempotency key (`refund-${orderId}-${Date.now()}` or sequential refund counter) so partial follow-up refunds never collide.
- **Scoped `charge.refunded` Webhook (`src/app/api/webhooks/stripe/route.ts`):**
  - Inspect the Stripe refund's `metadata.orderId` (or match refunded amount against existing `Payment(REFUNDED)` records) and update **only the specifically refunded child `Order`**, never touching sibling orders in the same `OrderGroup`.
  - Add a shared `recomputeOrderGroupStatus(tx, orderGroupId)` helper invoked on every child order status change (checkout, webhook, cancel, deliver, refund) so `OrderGroup.status` never goes stale.
- **Pre-Payment Sibling Guard:** If a customer cancels one child order in a multi-restaurant `PROCESSING` `OrderGroup`, cancel the entire unpaid group atomically (returning all sibling items' stock) rather than silently breaking sibling orders.
- **Cancel Race-Condition Lock:** In `POST /api/orders/[orderId]/cancel`, perform an atomic conditional update (`updateMany({ where: { id, status: { in: ['PENDING', 'CONFIRMED'] } }, data: { status: 'CANCELLED', ... } })`) *before* executing Stripe refund (rolling back if Stripe returns a hard error) so a restaurant cannot advance to `PREPARING` mid-refund.

### A.3 Unified `cancelOrderWithRefund()` Service & Checkout Guards
- **Shared Cancellation Service (`src/lib/services/order-cancellation.ts`):** Used by Restaurant cancel (`PATCH /api/restaurant/orders/[id]`), Customer cancel (`POST /api/orders/[orderId]/cancel`), Admin `cancel_order` (`POST /api/admin`), and Cron unpaid reaper:
  1. Releases inventory, rescue claims, and coupon usage (when pre-pickup).
  2. If `paymentStatus === 'COMPLETED'` and Stripe `paymentIntentId` exists (and caller requests auto-refund — always true for restaurant & customer cancels): calls `paymentService.refundPayment()`, records `Payment(REFUNDED)`, and sets `paymentStatus = 'REFUNDED'`.
  3. If `paymentStatus === 'PROCESSING'` and Stripe `paymentIntentId` exists: cancels PaymentIntent and sets `paymentStatus = 'FAILED'`.
  4. If pre-pickup `courierId` is assigned: clears `courierId = null` (so the courier's delivery completion rate is not unfairly penalized) and notifies the courier.
  5. Emits real-time SSE `status_updated` event.
- **Payment Method Enforcement:** In `POST /api/checkout`, reject unsupported online methods (`APPLE_PAY`, `GOOGLE_PAY`, `PAYPAL`) with `400` unless explicitly configured as Stripe wallets — eliminating the unpaid-dispatch bypass.
- **Business Rule Enforcement in Checkout:**
  - Validate `isRestaurantOpenNow(restaurant.operatingHours, now, restaurant.closedEarlyUntil)` (blocking orders outside operating hours as well as closed-early stores).
  - Validate `restaurant.paymentMethods` (if configured, ensure chosen `paymentMethod` is accepted).
  - Enforce `MenuItemOption.isRequired`, `minSelect`, and `maxSelect` against `selectedChoiceIds`.
  - In `POST /api/orders/[orderId]/reorder`, validate every historical option choice against live DB records and current prices instead of trusting stale JSON snapshots.

### A.4 True End-to-End Multi-Currency Support
- **Authoritative Resolution for Delivery AND Pickup:** In `POST /api/checkout` and `GET /api/delivery-fee`, always load `getEffectivePricingRuleForRestaurant({ city, country })` regardless of `deliveryType` (`DELIVERY` or `PICKUP`) or GPS availability, deriving `currencyCode`, `currencySymbol`, `serviceFeeRate`, and `taxRate`.
- **Single-Currency Basket Guard:** Block mixing restaurants from different currencies in one checkout/cart (with a clear prompt in `/cart` and `400` in `POST /api/checkout`).
- **ISO-Decimal-Aware Stripe Payment Service (`src/lib/payment.ts`):**
  - Replace hardcoded `'try'` with the order's real lowercase ISO currency code.
  - Use ISO 4217 minor-unit exponents (`0` for `JPY`/`KRW`, `2` for `TRY`/`EUR`/`USD`/`GBP`/`AED`/`SAR`, `3` for `TND`/`KWD`).
  - For currencies not supported for card settlement by the merchant's Stripe account (e.g., `TND`), return a clear `cardSupported: false` flag from `/api/payments/config` / `/api/delivery-fee` so Cart gracefully switches to **Cash on Delivery / Pickup** instead of charging the wrong currency.
- **Unified Currency Formatter Across Every Surface:** Thread `order.currency` and `formatCurrencyAmount()` through `/cart`, `StripePaymentModal`, `/tracking/[orderId]`, `OrderStatusTimeline`, `/profile/orders`, `OrderHistory`, `OrderConfirmation` email template, Stripe webhooks, Kitchen `OrdersManagement`, `RestaurantAnalytics`, Courier portal/history, and all Admin dashboards/modals — removing hardcoded `₺` assumptions.

---

## 4. Workstream B — Nightly Rescue Hardening, Automated Cron & Partner Operations

### B.1 Nightly Rescue Security — PIN-Verified Delivery & Self-Pickup
- **Delivery AND Self-Pickup Both Supported:** Customers can order Nightly Rescue meals as either **`DELIVERY`** or **`PICKUP`** — never forced to walk outside late at night (`21:00–02:00`).
- **One Single Handoff PIN Per Rescue Order:** Store one shared 6-digit verification PIN (`RP-XXXXXX`) per rescue `Order` (`Order.handoffPin` / shared across all `NightlyRescueClaim` rows on that `orderId`, replacing per-line `@unique` PIN collisions with a retry-safe order-level PIN) so multi-dish rescue orders require only ONE PIN at the counter or door.
- **Payment-Gated PIN Issuance:** For card orders (`PROCESSING`), do **not** return `pickupCodes` / `handoffPin` in `POST /api/checkout` response and mask the PIN in `GET /api/orders/[orderId]` until `claim.status === 'CONFIRMED'` (after Stripe webhook confirms payment).
- **Two Verified Handoff Flows:**
  1. **Self-Pickup (`deliveryType === 'PICKUP'`):** Customer reads the PIN at the restaurant counter → Staff verifies via `POST /api/restaurant/rescue/verify-pickup`, which strictly requires `claim.status === 'CONFIRMED'` (rejecting `PENDING`, `CANCELLED`, `PICKED_UP`, `NO_SHOW`, and expired windows), verifies branch ownership (`restaurantId`), atomically marks all claims on that `orderId` `PICKED_UP`, marks the `Order` `DELIVERED`, and emits SSE `status_updated`.
  2. **Delivery (`deliveryType === 'DELIVERY'`):** Restaurant hands the order to the courier (`PICKED_UP` → `ON_THE_WAY`). At the customer's door, the courier asks the customer for the `RP-XXXXXX` PIN and enters it in the `/courier` **"Confirm Delivery PIN"** modal. `PATCH /api/courier/orders/[id]/status` with `status: 'DELIVERED'` **mandates the matching PIN on the server** whenever `order.isRescueOrder === true` (rejecting missing/wrong PINs with HTTP `400`), and on match atomically marks all `NightlyRescueClaim`s `PICKED_UP` (`pickedUpAt = now`), marks `Order` `DELIVERED`, marks `CASH` orders `COMPLETED`, and emits SSE `status_updated`.
- **Lost-PIN / Dead-Phone Escape Hatches (Zero Dead Ends, Zero Courier Fraud):**
  - Remove plaintext `pickupCode` from `GET /api/restaurant/rescue/verify-pickup` list responses.
  - Display confirmed PINs in **Confirmation Email**, **`/profile/orders`** (`GET /api/user/orders`), and **`/tracking/[orderId]`** (with a **Resend PIN** button).
  - **At Counter (`PICKUP`):** Partner can use an audited **Manual Counter Override** (Order # + last 4 digits of customer phone + mandatory staff note, recorded in `OrderStatusHistory`).
  - **At Door (`DELIVERY`):** Couriers **cannot** self-bypass the PIN (preventing fake deliveries). If the customer's phone died, the courier taps **Contact City Admin** → **City Admin** verifies the customer and executes **Force-Resolve Delivered** (audit-logged).
  - Sync `NightlyRescueClaim.status = 'PICKED_UP'` whenever a partner completes a rescue `PICKUP` order via `OrdersManagement.tsx` too.

### B.2 Automated Cron Reaper & Rescue Lifecycle (`src/app/api/cron/rescue-lifecycle/route.ts`)
1. **15-Minute Abandoned Unpaid Checkout Reaper:**
   - Query `Order` where `status = 'PENDING'`, `paymentStatus = 'PROCESSING'`, `createdAt < now - 15 min`.
   - Atomically cancel Stripe PaymentIntent, mark order `CANCELLED` (`paymentStatus = 'FAILED'`, `cancellationReason = 'Payment not completed within 15 minutes'`), release stock/rescue/coupon usage, and notify customer.
   - Exclude `paymentStatus = 'PROCESSING'` orders from `GET /api/restaurant/orders` and `GET /api/restaurant/orders/stream` so kitchens never see or cook unpaid drafts.
   - In `webhooks/stripe/route.ts`, keep card orders in `PENDING` (`paymentStatus: 'COMPLETED'`) on `payment_intent.succeeded` (sending high-priority kitchen notification + SSE chime) instead of auto-confirming without kitchen consent, and add a **30-minute unaccepted-order alert** to City Admin SLA health.
2. **Rescue Pickup Reminder & `NO_SHOW` Expiration (`PICKUP` Orders Only):**
   - 30 minutes before `pickupWindowEnd`: send `RESCUE_EXPIRING` notification to customers with `CONFIRMED` unpicked **`PICKUP`** claims (deduplicated).
   - After `pickupWindowEnd`: transition uncollected `CONFIRMED` **`PICKUP`** claims to `ClaimStatus.NO_SHOW`, close rescue-only `PICKUP` orders as `CANCELLED` (`cancellationReason: 'Missed rescue pickup window (No-Show)'`, non-refundable by default, admin can override via Refund), and exclude `NO_SHOW` claims from `GET /api/rescue/impact` and profile CO₂ stats. (`DELIVERY` rescue orders are NEVER auto-expired as counter `NO_SHOW`s — they follow normal delivery tracking and SLA alerts.)
3. **Cron & Bulk Rescue Bug Fixes:**
   - Fix `computeWindowWithOptionalOverride()` in `src/app/api/restaurant/rescue-bulk/route.ts` for post-midnight (`00:00–02:00`) saves so `listingStartTime` anchors to the active night shift rather than 20.5 hours in the future; validate `quantityAvailable >= quantityClaimed`; block unapproved (`approvalStatus !== 'APPROVED'`) menu items from `rescue-bulk`; warn/notify before disabling an item with active claims.
   - In cron Step 1, skip `isActive: false`, `isApproved: false`, or `closedEarlyUntil > now` restaurants.
   - In cron Step 4, do not reset `isRescueActive: false` if the store has `SCHEDULED` rescue items for tonight.
   - Deduplicate the `04:00` Istanbul daily `soldCount` reset so it runs once per calendar date instead of 4× per hour.

### B.3 Partner Portal Operational Polish
- **Structured Rejection & Delivery-Type Guards:** Add a rejection-reason modal in `OrdersManagement.tsx`; hide Cancel on `PICKED_UP`/`ON_THE_WAY`; rename `PICKUP` final CTA to `"Mark Handed Over"`; enforce `deliveryType`-specific status transitions in `PATCH /api/restaurant/orders/[id]`.
- **Safe Early Close:** `POST /api/restaurant/early-close` returns `activeOrdersCount` and `unpickedRescueCount` (requiring `confirmWithActiveOrders: true` if > 0), pauses `isRescueActive` & hides closed-early stores in `GET /api/rescue`, exposes `closedEarlyUntil` in `GET /api/restaurant/[id]`, and fixes `computeNextOpeningDate()` so overnight shifts (`18:00–02:00`) closed after midnight reopen at today's `18:00` instead of skipping a full day.
- **Zero-Limbo Modification Requests:**
  - Editing a `REJECTED` or `CHANGES_REQUESTED` menu item via `PUT /api/restaurant/menu/[itemId]` atomically creates or updates its `ModificationRequest` back to `PENDING` (clearing `adminNote` and updating diff `data`).
  - `GET /api/restaurant` returns active & recently rejected requests for both `INFO_UPDATE` and menu items (`NEW_MENU_ITEM`, `MENU_UPDATE`); `MenuManagement.tsx` displays per-item `CHANGES_REQUESTED` / `REJECTED` admin feedback banners.
  - Route menu modification notifications to `/restaurant/dashboard?tab=menu` (not `?tab=settings`).
  - Diff *only* changed fields in `RestaurantSettings.tsx` & `MenuManagement.tsx` so non-sensitive edits (delivery fee, stock cap, images) apply directly without false approval requests AND always invoke `revalidateTag`.
  - Auto-cancel open `ModificationRequest`s on `DELETE /api/restaurant/menu/[itemId]` (preventing `P2025` 500 crashes on admin approval); remove `"Other"` from `RestaurantSettings` city dropdown; verify `menuItemId` ownership on `PATCH /api/restaurant/offers`.
- **COD vs. Online Settlement Ledger:** Split `GET /api/restaurant/analytics` and `GET /api/courier/history` metrics into **Online Card Revenue (Platform Payout)** vs. **Cash-on-Delivery (Collected by Courier)**, excluding unpaid/pending orders from realized revenue.

---

## 5. Workstream C — Courier Fleet Isolation, Dispatch Safety & Appeal Reliability

1. **Strict City Scoping & Anti-Hoarding:**
   - Filter `GET /api/courier/available-orders` and guard `POST /api/courier/orders/[id]/accept` strictly by `courierProfile.city` (matching `order.restaurant.city` via `areCitiesMatching`).
   - Require `courierProfile.city` to be set AND `isAvailable === true` before accepting orders, and enforce a concurrent active delivery cap (default `3`).
   - Remove silent `courierProfile.city` overwrite on accept; disallow clearing `city` to `null` in `POST /api/courier/location` (city transfers go through area admin approval); stop overwriting `cityDraft` on 15s polling; allow `CONFIRMED → PICKED_UP` or disable Confirm Pickup until `PREPARING`/`READY_FOR_PICKUP` consistently between UI and API.
2. **Post-Pickup Failed Delivery Dispute Pipeline:**
   - When a courier reports post-pickup `Not Delivered` (`CANCELLED`), atomically: (a) notify local City & Regional Admins with high-priority dispute link `/admin/orders?orderId=...`, (b) set a dispute marker (`cancellationReason` + `OrderStatusHistory` + optional `disputeStatus: 'PENDING_REVIEW'`), (c) update any `NightlyRescueClaim` to `CANCELLED`, and (d) surface an unmistakable **Needs Dispute Review** badge in `/admin/orders` so City Admin resolves refund (full/partial) and restaurant compensation.
3. **Bulletproof Suspended Courier Appeals & Smooth Activation:**
   - Refactor `GET /api/admin/courier-applications` to apply city scope and `status` filters in the **Prisma `WHERE` clause** before `take: 150` (and order `SUSPENDED` & `PENDING` first), preventing appeal truncation at scale.
   - When suspending a courier in either `/api/admin/couriers/[id]` or `/api/admin/users/[id]`, update `latestApp.city` to the courier's active operating city (never `'Unknown'`), ensuring the suspending admin always retains visibility of the appeal thread.
   - In `POST /api/courier/apply/messages`, if `user.role !== 'COURIER'` and `app.status === 'APPROVED'` (legacy demotion), automatically transition the record to `SUSPENDED` and accept the appeal message instead of returning `400`.
   - Prefill the reapply form in `/profile/become-courier` from a user's `REJECTED` application, validate city coverage (or flag on Global Governance Radar), and point courier approval/reinstatement notifications to `/profile/become-courier?activate=1` so the session JWT refreshes cleanly before navigating to `/courier`.
4. **Mid-Delivery Courier Escalation:** Add a **"Report Issue / Contact City Admin"** button directly on active delivery cards in `CourierPortalClient.tsx` linking to `/profile/support?orderId=<id>`.

---

## 6. Workstream D — Unified Support, Review Moderation, Auth & Address Recovery

1. **Zero-Black-Hole Support Routing (Customers, Partners & Couriers):**
   - Standardize region resolution across `POST /api/support/conversations`, `POST /api/admin/support`, and `createTicketAction` in strict priority:
     1. Linked `order.restaurant.city` (permitting `customerId === userId` OR `restaurant.ownerId === userId` OR `courierId === userId`)
     2. Linked `restaurant.city` (when Partner opens from a specific branch)
     3. `courierProfile.city` (for `COURIER` callers)
     4. `ownedRestaurants[0].city` (for `RESTAURANT_OWNER` callers)
     5. Active `Address.city`
     6. Explicit `city` field chosen by the user in the ticket form (fallback `null` surfaces immediately on Global Super Admin's **Governance Health Radar** for triage!).
   - Notify matching local City/Regional Admins immediately when a new ticket is opened.
   - Update `SupportPageClient.tsx` to read `?orderId=` and `?restaurantId=`, include an **Order / Branch selector**, allow reopening `RESOLVED` tickets (showing the reply box + Reopen notice), and pass restaurant context from Partner Dashboard's Support tab.
   - Persist `ContactSupportButton` active ticket ID across open/close toggles, display API errors cleanly, and route messages through the unified ticket message endpoint (creating admin notifications and updating `handledByAdminId`).
   - Display caller role badge (`Customer` / `Partner` / `Courier`) and a clickable **Inspect Order** button (`OrderDetailModal`) inside `SupportDashboard.tsx`.
2. **Reviews & Trust/Safety Moderation:**
   - Add `PATCH` & `DELETE /api/reviews/[id]` for review authors (with automatic transactional recalculation of `Restaurant.rating` & `reviewCount`).
   - Fix `ReviewsSection.tsx` repeat-customer lockout by checking unreviewed delivered `orderId`s for that user + restaurant (wiring `?orderId=` from Order History & Tracking `"Rate Order"` links).
   - Add a **Report Review** endpoint (`POST /api/reviews/[id]/report`) + City/Regional Admin **Review Moderation** (`/api/admin/reviews`, toggle `isVisible`, mandatory reason, rating recalc, `REVIEW_HIDDEN` / `REVIEW_RESTORED` audit logs).
   - Lock down `POST /api/restaurant/reviews/[reviewId]/reply` so admins cannot overwrite official partner replies outside operational scope.
3. **Auth, Verification & Safe Account Deactivation:**
   - Display email verification status + **"Resend Verification Email"** CTA in `/profile` and `/profile/settings`; handle `?verified=success|expired|invalid` banners cleanly in both `/profile` and `/login`.
   - Change email in `/profile/settings` via verification token (do not overwrite `user.email` until verified).
   - Return a distinct `"Account suspended — contact support"` login message for `isActive: false` users (with a public unauthenticated suspension-appeal contact link or support email).
   - Guard both `DELETE /api/user/profile` and Admin Ban (`PATCH /api/admin/users/[id]` with `isActive: false`): block with `409` if user is a courier holding in-transit `PICKED_UP`/`ON_THE_WAY` orders, release any pre-pickup courier orders, and pause (`isActive: false`) any owned live restaurants so customers cannot order from a deleted/banned owner's store.
   - Fix `POST /api/auth/change-password` so the current session stays valid (or explicitly signs out and redirects to `/login?passwordChanged=1`), link `/profile/settings` to `/profile/security`, align password rule hints with `strongPasswordSchema`, and remove/persist the duplicate local-only notification toggles in `/profile/page.tsx`.
4. **Address Store Isolation & International Geocoding:**
   - Scope `useAddressStore` persistence key by `userId` (just like `cartStore`) and clear on logout/user switch.
   - Reject `(0, 0)` coordinates on delivery addresses in `POST /api/user/addresses` & `SavedAddresses.tsx` (require geocoded or map-pinned coordinates so distance pricing & `BLOCK` radius can never be bypassed).
   - Remove hardcoded `country=tr` / `countrycodes=tr` from Nominatim/Mapbox geocoding queries so international regions search seamlessly.

---

## 7. Workstream E — Tier-3 City Admin Problem-Solving Toolkit

1. **Order Intervention Endpoint (`PATCH /api/admin/orders/[orderId]`) & UI in `OrderDetailModal` + `/admin/orders`:**
   - Enforces `requireAdmin()` + `requireOperationalAdmin(ctx)` + `canAdminAccessCity(ctx, order.restaurant.city)`.
   - **`unassign_courier`:** Clears `courierId` on pre-pickup orders (returning to city queue, notifying courier & restaurant, audit log `ORDER_EDITED`).
   - **`reassign_courier`:** Assigns any active online courier in that city (pre-pickup or emergency post-pickup handoff with mandatory reason, notifying old & new courier + restaurant, audit log `ORDER_EDITED`).
   - **`force_status`:** Moves a stuck order to `DELIVERED` or `CANCELLED` (with mandatory reason, triggering `cancelOrderWithRefund` on cancel, audit log `ORDER_STATUS_CHANGED`) — cleanly breaking the courier-suspension `409` deadlock when a courier's phone dies after drop-off.
   - **`partial_refund`:** Refunds any validated `amount <= (order.total - alreadyRefunded)` via Stripe with unique idempotency key and `order.currency`, creating a `Payment(REFUNDED)` entry and audit log `ORDER_REFUNDED` (marking `REFUNDED` only when cumulative refunds reach `order.total`).
   - Also allow **`resolve_dispute`** on post-pickup failed delivery flags.
2. **User Recovery Controls (`UserDetailsModal.tsx` & `PATCH /api/admin/users/[id]`):**
   - Display `emailVerified` status + **Verify Email** toggle (adding `USER_EMAIL_VERIFIED` audit log).
   - Add **Force Sign-Out** (`tokenVersion++`, audit log `USER_SESSIONS_REVOKED`).
   - Fix ban `prompt()` cancel check (`if (reason === null) return;`) in both `users/page.tsx` and `UserDetailsModal.tsx`.
3. **City Review Moderation Panel:** Dedicated Reviews tab/drawer inside `/admin/restaurants` (or `/admin/reviews`) to inspect reported/recent reviews and hide/restore abusive ones.

---

## 8. Workstream F — Tier-2 Regional Powers, Tier-1 Global Governance Radar & RBAC Hardening

### F.1 Tier-2 Regional Admin Strategic & Supervisory Expansion
1. **Country-Aware Regional Scope & Diacritic-Safe City Matching:**
   - Add a comprehensive country-to-cities map + support matching `Restaurant.country` / `Address.country` against `adminScopeRegion`, and add normalized city matching (`normalizeCityName`) so custom-country Regional Admins (`"Germany"`, `"Tunisia"`, `"UAE"`, `"France"`, etc.) immediately see their country's cities and can create City Admins within their country without false `403` rejections.
2. **Regional Commercial Policy (`DeliveryPricingRule` / `RegionalPolicy`):**
   - Extend `DeliveryPricingRule` (region default + city override) with configurable `serviceFeeRate` (default `0.05`), `taxRate` (default `0.08`), and `minOrderFloor` (default `0`), configurable exclusively by Tier-2 Regional Admins in `/admin/pricing` and enforced server-side in `POST /api/checkout` and `/cart`.
3. **Region-Scoped Coupons & Region-Wide Offers:**
   - Add `region String?` and `currency String @default("TRY")` on `Coupon` and `region String?` on `Offer`.
   - Restrict Coupon & Region-Wide Offer mutations strictly to Tier-2 Regional Admins scoped to their region (`POST/PATCH/DELETE /api/admin/coupons`, `/api/admin/offers`), eliminating both the cross-country coupon leak and the `403` platform-wide offer deadlock. (Restaurant-specific offers remain editable by Partners and Regional Admins; Global Super Admin views read-only.)
4. **Featured Restaurant Merchandising & Modal Fixes:**
   - Add `isFeatured Boolean @default(false)` and `featuredRank Int?` on `Restaurant`, toggleable by Tier-2 Regional Admins in `/admin/restaurants` and prioritized on homepage/search.
   - Fix `'BURGER'` → `'BURGERS'` and `'COFFEE_TEA'` → `'COFFEE'` in `RegionalRestaurantModals.tsx`.
   - Hide `adminNotes` from Regional Admins in `admins/page.tsx` AND ignore `adminNotes` in `PATCH /api/admin/manage-admins` unless `callerTier === 'GLOBAL'` (preventing silent HR note erasure).
5. **Subordinate Supervision & City-by-City SLA Health:**
   - Allow Tier-2 Regional Admins to **view, claim/reclaim, and reassign** `ModificationRequest`s claimed by subordinate City Admins (and add the `All Region / Direct` switcher to `/admin/requests`).
   - Add subordinate City Admin filtering & ticket reassignment to Regional Admin's `SupportDashboard`.
   - Preserve historical audit logs of revoked City Admins by persisting `adminScopeRegion` / `city` metadata on `AuditLog` (and querying subordinates via historical supervisor/region metadata instead of only `User.role === 'ADMIN'`).
   - Add a **City-by-City Operational Health & SLA Table** on `/admin` (for Regional Admins): per-city stuck orders (>45m), unassigned deliveries, overdue tickets (>2h), pending restaurant/courier approvals, online courier count, and uncovered cities inside the region.

### F.2 Tier-1 Global Super Admin Governance Radar & Deadlock Breakers
1. **Live Governance Health Radar (`/admin` Overview + `GET /api/admin/governance-health`):**
   - Replace hardcoded `uncoveredRegions: []` with live platform gap detection:
     - **Uncovered Cities:** Any city with pending restaurants, pending courier apps, open tickets, or active orders not covered by any active City/Regional Admin — with a 1-click **"Assign Admin"** action.
     - **Unrouted (`region: null`) Tickets:** Live list with a 1-click **"Assign City / Route to Area Admin"** action.
     - **Orphaned Work from Deactivated Admins:** Claimed modification requests, `IN_PROGRESS` tickets, and inactive `ADMIN_INTERNAL` tickets.
     - **Hierarchy Anomalies:** Regional Admins with 0 effective cities or City Admins whose `supervisorId` points to an inactive admin.
2. **Atomic Admin Deactivation / Revocation Cleanup (`PATCH`/`DELETE /api/admin/manage-admins`):**
   - Inside a `$transaction`: release all `ModificationRequest.assignedAdminId` on pending/changes-requested items; reset `IN_PROGRESS` `CUSTOMER_SUPPORT` tickets to `OPEN` (notifying supervising Regional Admin); flag/reroute open `ADMIN_INTERNAL` tickets addressed to the deactivated admin; detach subordinate `supervisorId`s when a Regional Admin is revoked/deactivated.
3. **Deadlock-Breaking Governance Overrides:**
   - Allow Global Super Admin to assign a `region` (city) onto `region: null` customer tickets, unclaim stuck `ModificationRequest`s, and reassign/respond to `ADMIN_INTERNAL` escalations whose original recipient is deactivated.
   - Include `[Inactive]` / `[Revoked]` admins in Global Admin's Support Oversight and Audit Log filters, and add `'DELIVERY_PRICING'` to `AuditLogsViewer.tsx`.
4. **Platform System Settings & Targeted Broadcasts:**
   - Add `SystemSetting` table + `/api/admin/settings` + `/admin/settings` (Global Super Admin only, logged as `SETTINGS_CHANGED`): maintenance mode banner/gate, global default commission/service/tax fallbacks, registration/checkout kill-switches.
   - Add **Platform Broadcast** tool (`POST /api/admin/broadcast`) sending `SYSTEM` notifications to All Admins, Regional Admins, Partners, Couriers, or a selected Region/City.
5. **UI Parity & Cross-Tier Security Hardening:**
   - Add `isReadOnlyOversight` guards to `/admin/requests` and `/admin/marketing` when visited directly by Global Super Admin.
   - Replace raw `session.user.role === 'ADMIN'` checks across `/api/restaurant/*`, `/api/courier/*`, `/api/orders/[orderId]/*`, and `/api/support/conversations` with strict `requireAdmin()` + `requireOperationalAdmin()` + `canAdminAccessCity()` + `createAuditLog()`, and restrict `src/lib/route-access.ts` so `ADMIN` accounts do not bypass role portals unintentionally.

### F.3 Post-Publish Global Adaptability & Self-Healing Invariants (Zero Future Code Fixes)
1. **Per-Region / Per-Restaurant IANA Timezones:** Replace hardcoded `Europe/Istanbul` in `isRestaurantOpenNow()`, `computeNextOpeningDate()`, Nightly Rescue active windows, and daily stock resets with `Restaurant.timezone ?? DeliveryPricingRule.timezone ?? 'Europe/Istanbul'` so expanding to Germany (`Europe/Berlin`), Tunisia (`Africa/Tunis`), UK (`Europe/London`), UAE (`Asia/Dubai`), US (`America/New_York`), or Japan (`Asia/Tokyo`) works automatically with zero code edits.
2. **Checkout Idempotency Protection:** Support `Idempotency-Key` on `POST /api/checkout` (stored on `OrderGroup.idempotencyKey`) so mobile double-taps or network retries never create duplicate orders or double Stripe charges.
3. **Automated Stuck-Order & Stale-Courier Self-Healing Watchdogs (Cron):**
   - **30-Min Unaccepted `PENDING` Order Auto-Cancel:** If a restaurant fails to confirm a `PENDING` order within 30 minutes, cron auto-cancels via `cancelOrderWithRefund()`, refunds Stripe if paid, notifies customer + partner, and flags the store on Regional/City SLA Health.
   - **30-Min Stale Pre-Pickup Courier Auto-Release:** If an assigned courier fails to pick up an order within 30 minutes of `courierAssignedAt`, cron automatically releases `courierId = null`, returns the order to the city queue, and notifies courier + restaurant.
4. **Restaurant Ownership Transfer (`PATCH /api/admin/restaurants/[id]`):** Tier-2 Regional Admins can transfer a restaurant to a new verified owner email so no active business is ever trapped under a departed/inactive owner.
5. **Last-Super-Admin Lockout Protection:** Hard server invariant in `PATCH` / `DELETE /api/admin/manage-admins` refusing to deactivate, revoke, or downgrade the **last active `GLOBAL` Super Admin** (`activeGlobalCount <= 1 → 400`).
6. **Public Suspension Appeal Contact:** Display the configurable `SystemSetting` support contact email/phone on `/login` whenever a banned/suspended account attempts to sign in (`Account Suspended`), ensuring even unauthenticated banned users have a documented appeal path.
7. **Complete Audit Action Taxonomy:** Register and format all new actions (`ORDER_COURIER_REASSIGNED`, `ORDER_STATUS_CHANGED`, `ORDER_PARTIAL_REFUNDED`, `ORDER_DISPUTE_RESOLVED`, `REVIEW_HIDDEN`, `REVIEW_RESTORED`, `USER_EMAIL_VERIFIED`, `USER_SESSIONS_REVOKED`, `RESTAURANT_OWNER_TRANSFERRED`, `TICKET_TRIAGED`, `SYSTEM_BROADCAST_SENT`, `SETTINGS_CHANGED`) in `auditLog.ts`, `audit-log-formatter.ts`, and `AuditLogsViewer.tsx`.

---

## 9. Proposed Delivery Order (Functional Stage)

1. **Phase F1 (P0 Financial & Security Blockers):** Cart coupons + release, `OrderGroup` partial refund isolation, `cancelOrderWithRefund()` for Restaurant/Customer/Admin, unpaid Rescue PIN block + 15-min Checkout Reaper + hide `PROCESSING` orders from kitchens, reject unsupported payment methods, checkout validation guards.
2. **Phase F2 (Multi-Currency & Regional Commercial Levers):** Regional currency + service fee % + tax % end-to-end across Stripe, Cart, Tracking, Emails, and Dashboards; Region-scoped Coupons & Region-wide Offers; Featured Restaurants; custom-country Regional Admin fix.
3. **Phase F3 (Courier Dispatch, Rescue Delivery PIN, Appeals & Partner Moderation):** Courier city isolation + anti-hoarding, Courier Portal Rescue PIN entry modal & server verification (`DELIVERED`), post-pickup failed delivery dispute pipeline, courier appeal query/city fixes + mid-delivery support, rejected/changes-requested menu resubmission fixes, Early Close safety & overnight fix, Rescue `PICKUP`-only `NO_SHOW` cron + lost-PIN counter override.
4. **Phase F4 (City Admin Intervention, Support, Reviews & Auth Recovery):** City Admin Reassign/Force-Resolve/Partial-Refund (`OrderDetailModal`), Review Moderation & customer edit/delete/repeat-order reviews, Zero-Black-Hole Support routing + `?orderId=`/`?restaurantId=` + reopen, Email verification UI + safe ban/self-delete + user-scoped `addressStore` & international geocoding.
5. **Phase F5 (Global Governance Radar, Atomic Cleanup, Settings & RBAC Hardening):** Live Governance Health Radar, atomic admin deactivation cleanup, deadlock-breaking overrides, `/admin/settings` + Broadcasts, City SLA Health table, and closing all cross-tier non-admin route bypasses.

---

*Next step after reviewing this Stage 1 Functional Spec: **Stage 2 — Technical & Mass-Scale Architecture Discussion** (handling millions of users: PostgreSQL indexing/partitioning/read replicas, Redis caching/rate limiting/pub-sub/SSE fan-out, async job queues, connection pooling, CDN/object storage, observability, and cloud deployment).*
