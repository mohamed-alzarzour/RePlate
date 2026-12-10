# Dark Mode, Rich Multi-Tier Audit Logs, Hybrid Courier Onboarding & Tier-2 Regional Restaurant Management — Design Specification

**Date:** 2026-12-10  
**Status:** Proposed for Review  
**Scope:** Site-wide Dark Mode (`globals.css`, `ThemeProvider`, `Navbar`, all portals), Rich Audit Logging (`auditLog.ts`, `audit-log-formatter.ts`, `/admin/logs`, all admin mutation routes), Hybrid Courier Onboarding (`CourierApplication` schema, `/profile/become-courier`, `/admin/couriers`), and Tier-2 Regional Admin Direct Restaurant Creation/Editing (`/api/admin/restaurants/*`, `/admin/restaurants`).

---

## 1. Goals & Architectural Alignment

This specification covers four coordinated enhancements agreed upon with the project owner:

1. **Site-Wide Dark Mode:** Cohesive, flash-free Light / Dark / System theme support across the entire platform (Customer storefront, Profile, Cart, Partner portal, Courier portal, and Admin Command Center).
2. **Rich, Human-Readable Audit Logs Across All Tiers:** Every admin action recorded by `GLOBAL` Super Admins, `REGION` Admins, and `CITY` Admins captures structured human-readable summaries, entity names, cities, reasons, and exact **Before → After** field diffs, rendered cleanly in `/admin/logs` while preserving the strict `GLOBAL → REGION → CITY` visibility pyramid.
3. **Hybrid Courier Onboarding ("Become a Courier"):** Customers sign in with their standard customer account, submit a structured **Become a Courier** application (target city, vehicle type, license plate, license/ID info, uploaded document photos), communicate directly with their area admin if more info is requested, and are atomically promoted to `COURIER` with a pre-configured `CourierProfile` upon approval — unlocking `/courier` immediately inside their existing account.
4. **Tier-2 Regional Admin Direct Restaurant Creation & Editing:** Strictly **Tier-2 Regional Admins (`REGION`)** gain direct authority to create new restaurants (linking an existing user or creating a partner account inline, published immediately) and directly edit storefront details, settings, and menu items within their region without waiting for restaurant owner requests. Every direct change notifies the restaurant owner and records a full Before → After audit log. `CITY` Admins continue handling approvals & change requests; `GLOBAL` Super Admins remain view-only oversight.

---

## 2. Pillar 1 — Site-Wide Dark Mode

### 2.1 Theme State & No-Flash Initialization
- Create `src/presentation/components/common/ThemeProvider.tsx`:
  - Context providing `{ theme: 'light' | 'dark' | 'system', resolvedTheme: 'light' | 'dark', setTheme }`.
  - Persists user choice in `localStorage` under `replate-theme`.
  - Toggles the `.dark` class and `color-scheme` CSS property on `document.documentElement`.
  - Listens to `window.matchMedia('(prefers-color-scheme: dark)')` when `theme === 'system'`.
- Update `src/app/layout.tsx`:
  - Add `suppressHydrationWarning` to `<html>`.
  - Add a minimal inline `<script>` in `<head>` applying `.dark` synchronously before hydration based on `localStorage.getItem('replate-theme')` or OS preference, preventing white flashes on page loads.
- Wrap children with `<ThemeProvider>` inside `src/app/providers.tsx`.

### 2.2 Tailwind v4 Dark Variant & Cohesive Dark Surfaces
- Update `src/app/globals.css`:
  - Add `@custom-variant dark (&:where(.dark, .dark *));` so Tailwind v4 `dark:*` utilities activate on `.dark`.
  - Define high-contrast, warm-slate dark theme tokens (`.dark`) for surfaces (`#0b1120` canvas, `#111827` elevated card, `#1e293b` subtle panels, `#334155` borders, `#f8fafc` primary text, `#cbd5e1` secondary text) plus tasteful `.dark` utility overrides for legacy hardcoded light classes (`bg-white`, `bg-gray-50`, `bg-gray-100`, `text-gray-900`, `text-gray-700`, `text-gray-600`, `text-gray-500`, `border-gray-100`, `border-gray-200`, inputs/selects/textareas, tables, and soft status tint pills) so every existing page and portal renders cleanly without unreadable white blocks or low-contrast text.
- Add compact `ThemeToggle` control (`Sun` / `Moon` / `Monitor`) in:
  - `src/presentation/components/layout/Navbar.tsx` (desktop bar + mobile menu).
  - `src/app/profile/settings/page.tsx` (Appearance preference selector).
- Apply targeted `dark:` visual polish to `Navbar`, `AdminNavShell`, modals, and Recharts tooltip/grid styling.

---

## 3. Pillar 2 — Rich Multi-Tier Audit Logs

### 3.1 Extended Action & Target Types (`src/lib/auditLog.ts`)
Add explicit action constants to `ALL_AUDIT_ACTIONS`:
- `ADMIN_CREATED`, `ADMIN_UPDATED`, `ADMIN_REVOKED`
- `RESTAURANT_CREATED_BY_ADMIN`, `RESTAURANT_EDITED_BY_ADMIN`
- `MENU_ITEM_CREATED_BY_ADMIN`, `MENU_ITEM_EDITED_BY_ADMIN`
- `COURIER_APPLICATION_APPROVED`, `COURIER_APPLICATION_REJECTED`, `COURIER_APPLICATION_INFO_REQUESTED`

Add `'COURIER_APPLICATION'` to `TargetType`.

### 3.2 Structured Rich Details Schema & Diff Helper
Standardize `details` JSON stored in `AuditLog`:
```ts
export interface AuditFieldChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
}

export interface RichAuditDetails {
  summary: string;               // Plain-English sentence describing exact action & impact
  entityName?: string | null;    // e.g., "Safranbolu Sofrası", "Elif Aydın", "RP-2026-0041"
  city?: string | null;          // Operating city/region affected
  reason?: string | null;        // Admin-provided reason or note
  changes?: AuditFieldChange[];  // Structured before -> after field diffs
  metadata?: Record<string, unknown>; // Extra key-values (amount, refundId, ticketSubject, etc.)
}
```
Create pure helper module `src/lib/audit-log-formatter.ts`:
- `computeFieldChanges(before, after, fieldLabels)`: compares tracked fields and emits only changed `{ field, label, from, to }` entries.
- `buildRichAuditDetails(input)`: builds the canonical JSON structure omitting empty optional fields.
- `formatAuditLogEntry(log)`: normalizes **both** rich new logs and legacy audit log rows into `{ headline, summary, entityName, city, reason, changes, highlights, rawDetails }` so historical entries also render cleanly without raw JSON walls.

### 3.3 Instrumentation Across All Admin Mutation Routes
Update all `createAuditLog(...)` calls (and add missing ticket-reply logging in `/api/admin/support/[id]`) across:
- `src/app/api/admin/manage-admins/route.ts` (`ADMIN_CREATED`, `ADMIN_UPDATED`, `ADMIN_REVOKED` with full before/after diffs on tier, region, cities, phone, jobTitle, active status)
- `src/app/api/admin/route.ts` (restaurant approve/reject/suspend/reinstate, order cancel/refund with order #, restaurant, city, amount, refundId, reason)
- `src/app/api/admin/restaurants/route.ts` & `[id]/route.ts` & `[id]/menu/route.ts` (direct Regional Admin restaurant/menu creation & before→after field diffs)
- `src/app/api/admin/users/[id]/route.ts` (user ban/unban & role switch `from -> to`)
- `src/app/api/admin/modification-requests/[id]/route.ts` (exact requested field diffs approved/rejected/changes-requested + admin note)
- `src/app/api/admin/support/[id]/route.ts` & `internal/route.ts` (status/priority change diffs, direct reply summary + counterparty, escalation recipient)
- `src/app/api/admin/coupons/route.ts` & `offers/route.ts` (code/discount/dates/restaurant + edit diffs)
- `src/app/api/admin/courier-applications/[id]/route.ts` (approve/reject/more-info with applicant name, city, vehicle, plate, note)

### 3.4 Upgraded Audit Logs Viewer (`src/app/admin/logs/AuditLogsViewer.tsx`)
- Strictly preserves the `GLOBAL → REGION → CITY` visibility pyramid enforced by `/api/admin/logs`.
- Renders each row with:
  1. Clear action badge + **Narrative Summary** sentence (highlighted prominently).
  2. Context chips: Affected Entity Name, City/Region, Acting Admin (with tier badge & employee #), Timestamp & IP.
  3. Visual **Before → After Changes** block showing strikethrough old value → green new value for every modified field.
  4. Reason / Admin Note callout when present.
  5. Collapsible **"View Technical Payload"** toggle for inspecting raw JSON (collapsed by default).
- Updates CSV export to include `Summary`, `Entity`, `City`, `Reason`, and `Changes`.

---

## 4. Pillar 3 — Hybrid Courier Onboarding ("Become a Courier")

### 4.1 Prisma Schema & Migration
Migration: `20260906000000_courier_applications`.

```prisma
enum CourierApplicationStatus {
  PENDING
  MORE_INFO_REQUESTED
  APPROVED
  REJECTED
}

model CourierApplication {
  id                String                   @id @default(cuid())
  userId            String
  city              String
  phone             String
  vehicleType       VehicleType              @default(MOTORCYCLE)
  licensePlate      String?
  licenseNumber     String?
  nationalIdNumber  String?
  licenseImageUrl   String?
  vehicleImageUrl   String?
  notes             String?
  status            CourierApplicationStatus @default(PENDING)
  reviewedByAdminId String?
  reviewNote        String?
  reviewedAt        DateTime?
  createdAt         DateTime                 @default(now())
  updatedAt         DateTime                 @updatedAt

  user            User                        @relation("CourierApplications", fields: [userId], references: [id], onDelete: Cascade)
  reviewedByAdmin User?                       @relation("ReviewedCourierApplications", fields: [reviewedByAdminId], references: [id], onDelete: SetNull)
  messages        CourierApplicationMessage[]

  @@index([userId])
  @@index([city, status])
  @@index([status])
  @@map("courier_applications")
}

model CourierApplicationMessage {
  id            String   @id @default(cuid())
  applicationId String
  senderId      String
  isFromAdmin   Boolean  @default(false)
  content       String
  attachmentUrl String?
  createdAt     DateTime @default(now())

  application CourierApplication @relation(fields: [applicationId], references: [id], onDelete: Cascade)
  sender      User               @relation("CourierApplicationMessages", fields: [senderId], references: [id], onDelete: Cascade)

  @@index([applicationId, createdAt])
  @@map("courier_application_messages")
}
```

### 4.2 Document Upload Endpoint
Add `courierDocument` route to `src/app/api/uploadthing/core.ts` allowing any authenticated user to upload license/ID/vehicle photos (image up to 4MB).

### 4.3 Customer Application APIs & Live Session Upgrade
- `GET /api/courier/apply`: returns `{ currentRole, application }` (latest application with chronological messages & reviewer name).
- `POST /api/courier/apply`:
  - Requires authenticated `CUSTOMER` (`403` for `ADMIN` or `RESTAURANT_OWNER`; `400` if already `COURIER`).
  - Rejects duplicate active application (`PENDING` or `MORE_INFO_REQUESTED`) with `409`.
  - Validates `city`, `phone`, `vehicleType`, optional `licensePlate` (required when `MOTORCYCLE` or `CAR`), `licenseNumber`, `nationalIdNumber`, `licenseImageUrl`, `vehicleImageUrl`, `notes`.
  - Creates `CourierApplication` + initial message if `notes` supplied, and sends in-app notifications to active `CITY` and `REGION` admins covering `city` (never `GLOBAL` Super Admins!).
- `POST /api/courier/apply/messages`:
  - Lets the applicant reply to an admin's information request and optionally update `licenseImageUrl` / `vehicleImageUrl` / `licensePlate` / `licenseNumber`.
  - Automatically returns status from `MORE_INFO_REQUESTED` → `PENDING` and notifies the area admins.
- **Zero-logout role refresh:** Update NextAuth `jwt` callback in `src/lib/auth.ts` so when `trigger === 'update'` is called from the client (or on session refresh), the user's current `role` is refreshed from PostgreSQL. When approved, clicking **"Enter Courier Portal"** refreshes the JWT and opens `/courier` immediately without forcing re-login!

### 4.4 Area Admin Review APIs
- `GET /api/admin/courier-applications`:
  - Accepts `?status=ALL|PENDING|MORE_INFO_REQUESTED|APPROVED|REJECTED`, `?scope=region|direct`, `?city=`, `?q=`.
  - Enforces strict area independence via `canAdminAccessCity(ctx, app.city, scopeMode)`.
  - Returns `{ applications, counts, isReadOnlyOversight: ctx.isGlobal, adminTier: ctx.adminTier }`.
- `PATCH /api/admin/courier-applications/[id]`:
  - Enforces `requireOperationalAdmin(ctx)` (`403` for `GLOBAL` Super Admin).
  - Enforces `canAdminAccessCity(ctx, app.city)` (`403` outside admin's area).
  - Supports actions:
    - `REQUEST_INFO` (`message` required): appends `CourierApplicationMessage(isFromAdmin: true)`, sets status `MORE_INFO_REQUESTED`, notifies customer with link `/profile/become-courier`, records `COURIER_APPLICATION_INFO_REQUESTED` rich audit log.
    - `APPROVE` (optional `note`): atomic transaction updating `CourierApplication` (`APPROVED`), `User.role = 'COURIER'`, upserting `CourierProfile` (`city`, `vehicleType`, `licensePlate`), notifying customer with link `/courier`, and recording `COURIER_APPLICATION_APPROVED` rich audit log with full vehicle/city details.
    - `REJECT` (`note` required): updates status `REJECTED`, notifies customer with link `/profile/become-courier`, records `COURIER_APPLICATION_REJECTED` rich audit log.

### 4.5 Customer & Admin UI
- **Customer Profile (`src/app/profile/page.tsx`):**
  - For `CUSTOMER`: adds a prominent **"Become a RePlate Courier"** card below the profile summary linking to `/profile/become-courier`.
  - For `COURIER`: adds a prominent **"Courier Portal"** shortcut card linking directly to `/courier`.
- **Application Page (`src/app/profile/become-courier/page.tsx`):**
  - Clean multi-section application form using `DualImageInput` (upload or paste URL for license/ID & vehicle photos) and city picker.
  - Once submitted, displays live status banner (`Pending Review`, `Action Required — Admin Asked for More Info`, `Approved!`, or `Rejected — Apply Again`), uploaded document previews, and the direct Q&A messaging thread with the area admin.
- **Admin Couriers Page (`src/app/admin/couriers/page.tsx`):**
  - Adds a 2-tab top bar: **Active Courier Fleet** | **Courier Applications** (with live pending badge count).
  - Clicking an application opens a clean review drawer showing applicant profile, target city, vehicle/plate/ID details, clickable document photo previews, conversation thread, and **"Ask for More Info"** / **"Approve as Courier"** / **"Reject"** actions (hidden behind Read-Only banner for `GLOBAL` Super Admin).

---

## 5. Pillar 4 — Tier-2 Regional Admin Direct Restaurant Creation & Editing

### 5.1 Authorization Boundary (`src/lib/admin-auth.ts`)
Add dedicated helper:
```ts
export const REGIONAL_ONLY_RESTAURANT_ERROR =
  'Only Tier-2 Regional Admins can directly create or edit restaurants without partner requests.';

export function requireRegionalAdmin(
  ctx: AdminContext
): { ok: true } | { ok: false; status: 403; error: string } {
  if (ctx.adminTier !== 'REGION') {
    return { ok: false, status: 403, error: REGIONAL_ONLY_RESTAURANT_ERROR };
  }
  return { ok: true };
}
```
- `REGION` Admin: Allowed ONLY for cities where `canAdminAccessCity(ctx, city, 'region') === true`.
- `CITY` Admin: HTTP `403` (continues approving pending restaurants & processing partner modification requests).
- `GLOBAL` Super Admin: HTTP `403` (strictly read-only oversight).

### 5.2 API Routes
- `POST /api/admin/restaurants` (`src/app/api/admin/restaurants/route.ts`):
  - Enforces `requireRegionalAdmin(ctx)` and `canAdminAccessCity(ctx, data.city, 'region')`.
  - Owner resolution modes:
    - `ownerMode: 'existing'`: looks up existing user by `ownerEmail`; rejects `403` if target is `ADMIN`, upgrades `CUSTOMER` → `RESTAURANT_OWNER` automatically.
    - `ownerMode: 'new'`: creates a new verified `RESTAURANT_OWNER` account (`ownerName`, `ownerEmail`, `ownerPassword` validated with `strongPasswordSchema`, optional `ownerPhone`).
  - Generates unique URL slug, creates `Restaurant` + default 7-day `OperatingHours`, applies `publishImmediately` (`isApproved`, `isVerified`, `isActive`), notifies owner, revalidates `homepage` and `restaurants` cache tags, and writes rich `RESTAURANT_CREATED_BY_ADMIN` audit log.
- `GET / PATCH /api/admin/restaurants/[id]` (`src/app/api/admin/restaurants/[id]/route.ts`):
  - `GET`: returns full editable restaurant record + `menuItems` (area-scoped).
  - `PATCH`: enforces `requireRegionalAdmin(ctx)`, verifies `canAdminAccessCity(ctx, existing.city, 'region')`, and if `city` changes verifies `canAdminAccessCity(ctx, nextCity, 'region')`. Updates whitelisted storefront fields, computes exact `changes` diff via `computeFieldChanges`, notifies owner, revalidates caches, and writes rich `RESTAURANT_EDITED_BY_ADMIN` audit log.
- `POST / PATCH / DELETE /api/admin/restaurants/[id]/menu` (`src/app/api/admin/restaurants/[id]/menu/route.ts`):
  - Enforces `requireRegionalAdmin(ctx)` + `canAdminAccessCity(ctx, restaurant.city, 'region')`.
  - Directly creates, updates, toggles availability, or removes menu items with owner notification, cache revalidation, and rich audit logging (`MENU_ITEM_CREATED_BY_ADMIN`, `MENU_ITEM_EDITED_BY_ADMIN`, `MENU_ITEM_REMOVED`).

### 5.3 Regional Admin UI (`src/app/admin/restaurants/page.tsx`)
- When `adminTier === 'REGION'`:
  - Header displays a **"+ Add Restaurant"** primary button opening the **Create Restaurant Modal** (Store Details, Region City picker, Logo & Cover via `DualImageInput`, Delivery/Commission settings, Existing vs New Owner assignment, and Publish Immediately toggle).
  - Every restaurant row displays an **"Edit Directly"** button opening a 2-tab **Direct Restaurant Editor Modal**:
    - Tab 1: **Storefront & Settings** (edit all store details & images immediately without owner modification requests).
    - Tab 2: **Direct Menu Manager** (add new dishes, edit prices/descriptions/availability, or delete dishes immediately).
  - Shows a clear banner reminding the Regional Admin that direct edits take effect immediately, notify the owner, and record a detailed Before → After audit log.

---

## 6. Verification & TDD Plan

1. **Unit Tests:**
   - `src/lib/__tests__/audit-log-formatter.test.ts`: tests `computeFieldChanges`, `buildRichAuditDetails`, and `formatAuditLogEntry` (both rich new payloads and legacy audit rows).
2. **Integration Tests (`tests/dark-logs-courier-regional-restaurants.test.ts`):**
   - Courier Onboarding: customer submits application → notifies area admins (not Global); rejects duplicate active application (`409`); area admin requests info → applicant replies → area admin approves atomically (promotes to `COURIER`, upserts `CourierProfile`, writes rich audit log); blocks cross-city admin (`403`) & blocks Global Super Admin (`403`).
   - Regional Admin Direct Restaurant Creation & Editing: `REGION` admin creates restaurant in own region (`201`) + directly edits storefront & menu (`200`) with before→after audit log; rejects `REGION` admin targeting city outside their region (`403`); rejects `CITY` admin (`403`) and `GLOBAL` Super Admin (`403`).
   - Rich Audit Logs: verifies structured `summary` and `changes` recorded on admin mutations and exposed via `/api/admin/logs` obeying pyramid isolation.
3. **Final Verification Gates:**
   - `npx prisma validate`, `npx prisma migrate deploy`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, and `npm run build` all passing with exit code 0.
