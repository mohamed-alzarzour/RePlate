# Courier Release/Suspension, Order Reactivation, Tier-2 Admin Delegation, Dark Mode Contrast Fix, Restaurant Early Close & Configurable Regional Delivery Pricing — Design Specification

**Date:** 2026-12-10  
**Status:** Proposed for Review  
**Scope:** Courier Portal & APIs, Admin Orders, Admin Staff Hierarchy, Admin Couriers, Global Dark Mode CSS, Restaurant Partner Dashboard & Storefront/Checkout, Regional Delivery Pricing Rules.

---

## 1. Summary of All 7 Enhancements

1. **Courier Pre-Pickup Release vs. Post-Pickup Cancel:** Couriers who accepted an order but have **not** picked it up from the restaurant can only **Release / Unassign** the order (returns `courierId = null` to the open city delivery queue; never cancels the customer's order). Only **after** picking up the order (`PICKED_UP` / `ON_THE_WAY`) can a courier report **Not Delivered (`CANCELLED`)** with a mandatory reason.
2. **Admin Reactivate Cancelled Order:** Area admins (`CITY` / `REGION`) can reactivate accidentally cancelled (non-refunded) orders inside `/admin/orders`, restoring status to `CONFIRMED`, clearing cancellation fields, notifying customer + restaurant, and recording a rich Before → After Audit Log.
3. **Regional Admin (Tier 2) Creates & Manages City Admins in Their Region:** Tier-2 `REGION` Admins can create, edit, and deactivate Tier-3 `CITY` Admins (1–3 cities max) strictly using cities within their own region (auto-linked to their `supervisorId` and `adminScopeRegion`). Cannot create/modify `GLOBAL` or `REGION` admins or cities outside their region (`403`).
4. **Admin Suspend / Reinstate Courier + Notice & Appeal Chat:** Area admins (`CITY` / `REGION`) can suspend a courier (demoting `COURIER` → `CUSTOMER`, releasing unpicked-up jobs, marking their `CourierApplication` as `SUSPENDED` with the admin's explanation message, and notifying them). In `/profile/become-courier`, the suspended carrier sees the exact suspension notice/reason and can message the area admin directly for explanation or reinstatement; admins can **Reinstate Courier** from `/admin/couriers`.
5. **Dark Mode White-on-White Contrast Fix:** Fix all pastel `-100`/`-200` badge backgrounds, light gradients (`from-gray-50`, `to-white`, `from-white`), and translucent white surfaces (`bg-white/*`) in `globals.css` so no white text ever appears on a light box anywhere on the platform.
6. **Restaurant Portal "Close Early" Button (Auto-Reopen Next Day + Manual Reopen):** Restaurant owners can close their store early for the day from `/restaurant/dashboard` via `closedEarlyUntil` (computed automatically to their next day's scheduled opening time, with 1-click manual **Reopen Store Now** anytime). While closed early, storefronts display a **Closed Early** badge and `POST /api/checkout` blocks orders (`400`).
7. **Configurable Regional Distance-Based Delivery Pricing:** Add a `DeliveryPricingRule` model (per region + optional per-city override) storing `currencyCode`, `currencySymbol`, and editable city-scale GPS distance tiers (default Turkey: `0–3 km = ₺20`, `3–7 km = ₺40`, `7–15 km = ₺60`, `maxDistanceKm = 20`, `overflowFee = ₺80`). Tier-2 **Regional Admins** configure rates & currency for their region in `/admin/pricing`; Cart displays live distance & fee breakdown and `POST /api/checkout` enforces exact server-side Haversine calculation.

---

## 2. Database Schema Changes (`prisma/schema.prisma`)

Migration: `20260907000000_courier_suspension_early_close_delivery_pricing`.

### 2.1 `CourierApplicationStatus` Extension
Add `SUSPENDED` to `enum CourierApplicationStatus`:
```prisma
enum CourierApplicationStatus {
  PENDING
  MORE_INFO_REQUESTED
  APPROVED
  REJECTED
  SUSPENDED
}
```

### 2.2 `Restaurant` Early-Close Columns
Add to `model Restaurant`:
```prisma
closedEarlyUntil  DateTime? // When set in the future, store is temporarily closed until next scheduled opening
closedEarlyReason String?   // Optional owner-entered reason shown on storefront
```

### 2.3 Configurable Regional Delivery Pricing Model
```prisma
model DeliveryPricingRule {
  id               String   @id @default(cuid())
  region           String   // e.g. "Turkey", "Europe", "Tunisia" (canonical label)
  city             String   @default("") // "" = region default; non-empty = specific city override (guarantees deterministic PostgreSQL unique constraint)
  currencyCode     String   @default("TRY") // ISO code e.g. TRY, EUR, USD, GBP, TND
  currencySymbol   String   @default("₺")   // Display symbol e.g. ₺, €, $, £, TND
  tiers            Json     // Array<{ maxKm: number; fee: number; label: string }>
  maxDistanceKm    Float    @default(20)
  outOfRangePolicy String   @default("SURCHARGE") // "SURCHARGE" | "BLOCK"
  overflowFee      Float    @default(80)
  isActive         Boolean  @default(true)
  updatedByAdminId String?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  updatedByAdmin User? @relation("DeliveryPricingUpdates", fields: [updatedByAdminId], references: [id], onDelete: SetNull)

  @@unique([region, city])
  @@index([region])
  @@index([city])
  @@map("delivery_pricing_rules")
}
```
Add `deliveryPricingUpdates DeliveryPricingRule[] @relation("DeliveryPricingUpdates")` on `model User`.

---

## 3. Feature Specifications

### 3.1 Courier Pre-Pickup Release vs. Post-Pickup Cancel
- **API `PATCH /api/courier/orders/[id]/status`:**
  - Extend allowed action/status payload to accept `status: 'RELEASE' | 'PICKED_UP' | 'ON_THE_WAY' | 'DELIVERED' | 'CANCELLED'`.
  - **Pre-pickup statuses** = `CONFIRMED`, `PREPARING`, `READY_FOR_PICKUP`:
    - `RELEASE` (requires `note`, min 3 chars): Atomically clears `courierId = null`, leaves `order.status` untouched (available for other couriers immediately!), appends `OrderStatusHistory` (`status: order.status, note: "Courier released assignment before pickup: <note>"`), notifies restaurant owner, emits SSE event.
    - `CANCELLED` while in pre-pickup status → rejected with HTTP `400` (`"You have not picked up this order yet. Use 'Release Order' so another courier can deliver it."`).
  - **Post-pickup statuses** = `PICKED_UP`, `ON_THE_WAY`:
    - `CANCELLED` (requires `note`, min 3 chars): Marks order `CANCELLED`, sets `cancelledAt`, `cancelledBy`, `cancellationReason`, logs `OrderStatusHistory`, notifies customer & restaurant.
    - `RELEASE` while already picked up → rejected with HTTP `400` (`"Order has already been picked up and cannot be released back to the queue."`).
- **UI (`src/app/courier/CourierPortalClient.tsx`):**
  - On active orders BEFORE pickup (`CONFIRMED` / `PREPARING` / `READY_FOR_PICKUP`): show **"Release Order"** button (amber) explaining *"Returns order to queue for another courier — does not cancel customer's order"*.
  - On active orders AFTER pickup (`PICKED_UP` / `ON_THE_WAY`): show **"Report Not Delivered"** button (red) for post-pickup accidents / unreachable customers.

### 3.2 Admin Reactivate Cancelled Order
- **API `POST /api/admin`:** Add `action: 'reactivate_order'` to `adminActionSchema`:
  - Guarded by `requireOperationalAdmin(ctx)` (`403` for `GLOBAL`) and `canAdminAccessCity(ctx, order.restaurant.city)`.
  - Requires `order.status === 'CANCELLED'` and `order.paymentStatus !== 'REFUNDED'` (returns `400` if refunded or not cancelled).
  - Inside `prisma.$transaction`: sets `status: 'CONFIRMED'`, `cancelledAt: null`, `cancelledBy: null`, `cancellationReason: null`, `courierId: null`, appends `OrderStatusHistory` (`status: 'CONFIRMED', note: "Order reactivated by admin..."`), notifies **customer** and **restaurant owner**.
  - Records rich Audit Log (`ORDER_REACTIVATED`, with Before → After status diff + reason).
- **UI (`src/app/admin/orders/page.tsx`):**
  - On `CANCELLED` (non-refunded) rows for City & Regional Admins: display a green **"Reactivate"** button prompting for reason/note.

### 3.3 Tier-2 Regional Admin Creates & Manages City Admins in Their Region
- **API `src/app/api/admin/manage-admins/route.ts`:**
  - `POST`:
    - `GLOBAL` Super Admin: unrestricted (can create `GLOBAL`, `REGION`, `CITY` anywhere).
    - `REGION` Admin: allowed ONLY to create `adminTier: 'CITY'` (returns `403` if trying to create `GLOBAL` or `REGION`), enforcing `1–3 cities` where **every assigned city** passes `canAdminAccessCity(callerCtx, city, 'region')` (returns `403` for any city outside their region!). Automatically sets `supervisorId = caller.id` and `adminScopeRegion = caller.adminScopeRegion`.
    - `CITY` Admin: `403`.
  - `PATCH` & `DELETE`:
    - `GLOBAL` Super Admin: unrestricted on all admins.
    - `REGION` Admin: allowed ONLY on subordinate `CITY` admins (`isSubordinateCityAdmin(callerNode, targetNode)`), cannot promote target to `REGION`/`GLOBAL`, and any modified cities must remain inside their region (`403` otherwise).
- **UI (`src/app/admin/users/admins/page.tsx`):**
  - When `currentAdminTier === 'REGION'`, unlock the **"+ Create City Admin"** button + Edit / Deactivate controls on subordinate City Admins!
  - Lock tier picker to `CITY` (`1–3 cities max`), auto-fill `adminScopeRegion`, and restrict selectable cities to cities within their region.

### 3.4 Admin Suspend / Reinstate Courier + Appeal Thread in `/profile/become-courier`
- **API `PATCH /api/admin/couriers/[id]`** (added alongside existing `GET`):
  - Guarded by `requireOperationalAdmin(ctx)` and strict city check (`canAdminAccessCity`).
  - Actions:
    - `SUSPEND` (`reason` required, min 3 chars):
      - Rejects with `409` if courier currently holds an active **picked-up** order (`PICKED_UP` or `ON_THE_WAY`).
      - Inside atomic transaction:
        1. Releases any pre-pickup orders assigned to this courier (`courierId = null`).
        2. Updates `User.role = 'CUSTOMER'` and `CourierProfile.isAvailable = false`.
        3. Finds latest `CourierApplication` for this user (or creates one using their `CourierProfile` city/vehicle/plate if seeded without an application) and sets `status: 'SUSPENDED'`, `reviewedByAdminId: ctx.adminId`, `reviewNote: reason`, `reviewedAt: now`.
        4. Appends `CourierApplicationMessage(isFromAdmin: true, content: "Courier account suspended: <reason>")`.
        5. Sends in-app notification pointing directly to `/profile/become-courier`.
      - Records rich Audit Log (`COURIER_SUSPENDED` with reason & `role: COURIER -> CUSTOMER`).
    - `REINSTATE` (optional `note`):
      - Atomically restores `User.role = 'COURIER'`, updates latest `CourierApplication` to `APPROVED` + appends admin message, notifies user pointing to `/courier`, records rich Audit Log (`COURIER_REINSTATED`).
- **Applicant Appeal Reply (`POST /api/courier/apply/messages`):**
  - Allow replying while `app.status === 'SUSPENDED'` (keeping status `SUSPENDED` until an admin clicks **Reinstate Courier**, and notifying the area admins!).
  - Allow admins to send replies or click **Reinstate Courier** on `SUSPENDED` entries inside `PATCH /api/admin/courier-applications/[id]` (`action: 'REINSTATE'` or `'REPLY'`) and in `/admin/couriers`.
- **UI:**
  - `/admin/couriers`: Add **"Suspend"** button on every active courier row (for City/Regional Admins) + show **"Suspended"** filter & **"Reinstate Courier"** button + Q&A chat inside `CourierApplicationsPanel`.
  - `/profile/become-courier`: When `application.status === 'SUSPENDED'`, display a clear red **Courier Access Suspended** notice showing the admin's exact explanation + the live **Contact Area Admin / Appeal Thread** so the user can message the admin for support or explanation!

### 3.5 Dark Mode White-on-White Contrast Fix (`src/app/globals.css`)
- Systematically pair **every** light background utility & gradient with proper dark-slate equivalents under `.dark`:
  - All translucent white boxes (`bg-white/95`, `bg-white/90`, `bg-white/85`, `bg-white/80`, `bg-white/70`, `bg-white/60`, `bg-white/50`) → `#111827` / `rgb(17 24 39 / 0.9)`.
  - All pastel `-100` & `-200` badge/card backgrounds (`bg-green-100`, `bg-emerald-100`, `bg-blue-100`, `bg-sky-100`, `bg-indigo-100`, `bg-purple-100`, `bg-amber-100`, `bg-yellow-100`, `bg-orange-100`, `bg-red-100`, `bg-pink-100`, `bg-teal-100`) → deep tinted dark surfaces (`rgb(... / 0.35)`) so bright `-300` text is crystal-clear!
  - All light gradient stops (`from-white`, `via-white`, `to-white`, `from-gray-50`, `to-gray-50`, `from-gray-100`, `to-gray-100`, `from-slate-50`, `to-slate-50`, `from-blue-50`, `to-indigo-50`, `from-purple-50`, `to-pink-50`, `from-amber-50`, `from-orange-50`) → rich `#0f172a` / `#162033` stops so gradient headers (`UserDetailsModal`, `AdminRequests`, Auth pages, Rescue banners) never stay white behind white text!
  - Preserve intentional dark-mode glass overlays (`bg-white/10`, `bg-white/15`, `bg-white/20` inside colored hero banners) and solid colored buttons (`bg-green-600`, `bg-purple-600`, `bg-indigo-600`, `bg-sky-600`, `bg-red-600`).

### 3.6 Restaurant Portal "Close Early" Button
- **Pure helper (`src/lib/operating-hours.ts`):**
  - `isRestaurantClosedEarly(restaurant: { closedEarlyUntil?: Date | string | null }, now?: Date): boolean`
  - `computeNextOpeningDate(operatingHours, now?: Date): Date` — finds the restaurant's next scheduled opening time after today in `Europe/Istanbul` (fallback: tomorrow `09:00` Istanbul time).
- **Partner API (`POST /api/restaurant/early-close`):**
  - Authenticated `RESTAURANT_OWNER` (verifies ownership of `restaurantId`).
  - Payload: `{ restaurantId: string, closeEarly: boolean, reason?: string }`.
  - When `closeEarly === true`: computes `closedEarlyUntil = computeNextOpeningDate(restaurant.operatingHours)`, saves `closedEarlyUntil` & `closedEarlyReason`, revalidates `homepage`, `restaurants`, `restaurant-data-v3`.
  - When `closeEarly === false`: clears `closedEarlyUntil = null`, `closedEarlyReason = null`, revalidates cache.
- **Checkout & Storefront Enforcement:**
  - `POST /api/checkout`: rejects orders with HTTP `400` (`"This restaurant has closed early for today and is not accepting orders right now."`) when `isRestaurantClosedEarly(restaurant)` is true.
  - `src/app/restaurant/dashboard/page.tsx` (or Partner Dashboard header component): adds prominent **"Close Early Today"** / **"Reopen Store Now"** toggle button + live status pill showing when it will auto-reopen.
  - Storefront (`src/app/restaurants/[id]/RestaurantPageClient.tsx` & `cached-data.ts`): shows crisp **"Closed Early"** banner and disables checkout when closed early.

### 3.7 Configurable Regional Distance-Based Delivery Pricing
- **Pure distance & pricing engine (`src/lib/delivery-pricing.ts`):**
  - `haversineDistanceKm(lat1, lng1, lat2, lng2): number`
  - `DEFAULT_DELIVERY_TIERS`:
    - `0 – 3 km` (`Same Neighborhood`): `20`
    - `3 – 7 km` (`Nearby Neighborhood`): `40`
    - `7 – 15 km` (`Across City`): `60`
    - `maxDistanceKm: 20`, `outOfRangePolicy: 'SURCHARGE'`, `overflowFee: 80`, `currencyCode: 'TRY'`, `currencySymbol: '₺'`
  - `resolveDeliveryFeeForDistance({ distanceKm, rule, deliveryType, fallbackFee })`:
    - `PICKUP` → `{ fee: 0, distanceKm: 0, tierLabel: 'Self Pickup', outOfRange: false, ... }`
    - No GPS coords (`distanceKm === null`) → falls back cleanly to Tier 1 fee (`rule.tiers[0].fee`) or `fallbackFee` with `tierLabel: 'Standard City Delivery'`.
    - Matches first tier where `distanceKm <= tier.maxKm`; if `distanceKm > maxDistanceKm`: blocks (`outOfRange: true`) when `outOfRangePolicy === 'BLOCK'`, otherwise charges `overflowFee`.
- **Server rule lookup (`src/lib/delivery-pricing-server.ts`):**
  - `getEffectivePricingRuleForRestaurant({ city, country })`: checks exact city override in `DeliveryPricingRule` → region rule matching `country` (or preset region for `city` in `WORLD_CITY_REGIONS`) → default Turkey `TRY` (`₺`) city-scale tiers.
- **APIs:**
  - `GET /api/delivery-fee?restaurantId=...&lat=...&lng=...&deliveryType=DELIVERY|PICKUP`: returns live `{ fee, distanceKm, tierLabel, currencyCode, currencySymbol, outOfRange, tiers }` for `/cart` live preview.
  - `POST /api/checkout`: computes authoritative server-side distance fee using `getEffectivePricingRuleForRestaurant` + `haversineDistanceKm` (rejects with `400` if `outOfRange === true`), overriding flat restaurant fee!
  - `GET / PUT / DELETE /api/admin/delivery-pricing`:
    - `GET`: returns rules visible to caller (`GLOBAL` sees all, `REGION` sees own region + city overrides, `CITY` sees active rules for their cities).
    - `PUT` / `DELETE`: strictly Tier-2 `REGION` Admin (`requireRegionalAdmin(ctx)`) for their own region / cities inside their region; validates strictly increasing `maxKm` tiers; records rich Before → After Audit Log (`SETTINGS_CHANGED`).
- **Admin UI (`/admin/pricing` + link in `AdminNavShell`):**
  - Tier-2 Regional Admin can configure currency (`TRY ₺`, `EUR €`, `USD $`, `GBP £`, `TND`, etc.), edit/add/remove distance brackets (`maxKm`, `fee`, `label`), set max range & out-of-range policy, and optionally create city-specific overrides inside their region!
  - Global Super Admin and City Admins see a clean read-only view of active regional/city rates.
- **Cart UI (`src/app/cart/page.tsx`):**
  - Fetches live `/api/delivery-fee` whenever the customer changes address or switches Delivery ↔ Pickup, displaying distance (`e.g. 2.4 km · Same Neighborhood`) and the dynamically calculated fee in the active regional currency.

---

## 4. Verification & TDD Plan

1. **Unit Tests (`src/lib/__tests__/delivery-pricing.test.ts`):** Haversine distance accuracy, bracket matching (`0–3`, `3–7`, `7–15`, overflow/block), pickup `0`, missing-coordinate fallback, and `isRestaurantClosedEarly` / `computeNextOpeningDate`.
2. **Integration Tests (`tests/ops-polish-and-pricing.test.ts`):**
   - Courier `RELEASE` before pickup keeps order active with `courierId: null`; `CANCELLED` before pickup returns `400`; `CANCELLED` after pickup (`ON_THE_WAY`) succeeds (`200`).
   - Admin `reactivate_order` restores `CANCELLED` order to `CONFIRMED` (`200`) and rejects `REFUNDED` order (`400`) & Global Super Admin (`403`).
   - Regional Admin creates a `CITY` admin inside their region (`201`), gets `403` for a city outside their region or for trying to create a `REGION`/`GLOBAL` admin.
   - Admin suspends courier (`COURIER` → `CUSTOMER`, creates/updates `SUSPENDED` application with message, rejects if courier holds `ON_THE_WAY` order with `409`) and reinstates courier (`200`).
   - Restaurant owner toggles `early-close` (`200`) → `POST /api/checkout` blocks orders (`400`) → owner reopens → checkout succeeds.
   - Regional Admin saves custom `DeliveryPricingRule` (`200`) → `GET /api/delivery-fee` & `POST /api/checkout` apply exact distance bracket fee; City & Global admins get `403` on `PUT /api/admin/delivery-pricing`.
3. **Final Verification:** `npx prisma validate`, `npx prisma migrate deploy`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, and `npm run build` all passing with exit code 0.
