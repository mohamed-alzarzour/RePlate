# Admin Governance Hierarchy, Strict Area Independence & Targeted Admin-to-Admin Support — Design Specification

**Date:** 2026-12-09  
**Status:** Proposed for Review  
**Scope:** RePlate Admin Command Center (`/admin/*`), Admin APIs (`/api/admin/*`), Prisma Schema (`SupportTicket`), and Seed Data

---

## 1. Problem Statement & Goals

The existing RePlate admin panel already has a 3-tier pyramid (`GLOBAL` → `REGION` → `CITY`) for audit logs, but five operational gaps remain:

1. **Lack of Area Independence:** City and Regional admins currently inherit an "uncovered regions fallback" (`notIn: allCoveredRegions`) and unrestricted user queries (`GET /api/admin?tab=users`, `GET /api/admin/search`, `GET /api/admin/users/[id]`), allowing admins in one city to view users, restaurants, or tickets belonging to other cities.
2. **Unbounded City Assignment & Rigid Regional Scope:** City-level Normal Admins (`CITY`) are not capped at 3 cities, while Regional Admins (`REGION`) require at least one explicit city instead of supporting a full country/region scope with optional direct city assignments on top.
3. **Blurred Global Super Admin Boundaries:** Super Admins (`GLOBAL`) currently share operational queues (routine customer support tickets, restaurant change requests, marketing, local approvals) instead of having a dedicated governance & platform-wide oversight role with read-only visibility across Users, Restaurants, Couriers, Orders, and Customer Support Oversight.
4. **Monolithic Dashboard Tabs:** Users, Restaurants, and Orders live as sub-tabs inside `/admin` rather than dedicated, linkable platform sections alongside Couriers, Admin Staff, Support, and Audit Logs.
5. **No Targeted Admin-to-Admin Support Channel:** City Admins and Regional Admins cannot open a direct support ticket addressed to a **specifically selected** Regional Admin or Super Admin.

### Core Goals
- Enforce **strict area independence**: every city/region operates with its own admins, users, restaurants, couriers, orders, change requests, and customer tickets.
- Enforce clear tier constraints:
  - **Super Admin (`GLOBAL`)**: No cities assigned; manages/creates admins; receives targeted Admin-to-Admin support tickets addressed specifically to them; has **view & search only** oversight on Users, Restaurants, Couriers, Orders, and Customer Support Tickets (filterable by specific admin/city).
  - **Regional Admin (`REGION`)**: Assigned a country/region (e.g., `Turkey`) plus `0..N` optional direct cities; operates directly on assigned cities and manages/oversees all cities in their region (with a **"My Direct Cities"** vs **"All Region Cities"** scope toggle); handles targeted tickets sent to them by City Admins; can send targeted tickets to a specific Super Admin.
  - **City Admin (`CITY`)**: Assigned **1 to 3 cities maximum**; full local operations strictly inside those 1–3 cities; can send targeted tickets to a specific Regional Admin or specific Super Admin.
- Preserve existing `UserRole.ADMIN` enum and all existing admin names/accounts.

---

## 2. Role & Permissions Matrix

| Capability | Super Admin (`GLOBAL`) | Regional Admin (`REGION`) | City Admin (`CITY`) |
|---|---|---|---|
| **Role Enum** | `ADMIN` (`adminTier = "GLOBAL"`) | `ADMIN` (`adminTier = "REGION"`) | `ADMIN` (`adminTier = "CITY"`) |
| **Geographic Scope** | Global only (`adminJurisdiction = []`, `adminScopeRegion = null`) | Required `adminScopeRegion` + optional `0..N` direct cities (`adminJurisdiction`) | Required **1–3 cities** in `adminJurisdiction` (4+ rejected with HTTP `400`) |
| **Effective Cities** | All platform cities (global oversight) | Union of: direct `adminJurisdiction` ∪ preset cities for `adminScopeRegion` ∪ subordinate `CITY` admins' cities | Strictly `adminJurisdiction` only (no uncovered-region fallback) |
| **Scope Filter Toggle** | Global (optional city filter) | `"All Region Cities"` (`scope=region`, default) / `"My Direct Cities"` (`scope=direct`) | Locked to own 1–3 cities |
| **Users (`/admin/users`)** | View & search all users (read-only; mutations → `403`) | Area-scoped non-admin users; ban/unban & non-admin role switches | Area-scoped non-admin users; ban/unban & non-admin role switches |
| **Restaurants (`/admin/restaurants`)** | View & search all restaurants (read-only; mutations → `403`) | Area-scoped approve/suspend/verify/delete | Area-scoped approve/suspend/verify/delete |
| **Orders (`/admin/orders`)** | View & search all orders (read-only; refunds/status → `403`) | Area-scoped order inspection, status override & refunds | Area-scoped order inspection, status override & refunds |
| **Couriers (`/admin/couriers`)** | View & search all couriers, history & logs (read-only) | Area-scoped couriers, delivery history & logs | Area-scoped couriers, delivery history & logs |
| **Change Requests (`/admin/requests`)** | Hidden from primary nav; mutations → `403` | Area-scoped claim/approve/reject/request changes | Area-scoped claim/approve/reject/request changes |
| **Marketing (`/admin/marketing`)** | Hidden from primary nav; mutations → `403` | Manage local/regional offers & coupons | Manage local offers & coupons |
| **Customer Support Tickets** | **Not routed to inbox**; read-only **Oversight Search** (filter by specific admin, city, status, search; reply/status → `403`) | Area-scoped routine customer tickets (supports direct/region toggle) | Strictly local customer tickets in assigned 1–3 cities |
| **Admin-to-Admin Support** | Receives direct tickets where `targetAdminId === self` (full reply/status/resolve); optional read-only view of all internal escalations | Receives direct tickets from City Admins (`targetAdminId === self`); can open targeted tickets to a **specific Super Admin** | Can open targeted tickets to a **specific Regional Admin** or **specific Super Admin** |
| **Admin Staff (`/admin/users/admins`)** | Full CRUD on all admins (Global / Region / City) | Read-only view of subordinate Region Team | Not shown (`403` on mutations) |
| **Audit Logs (`/admin/logs`)** | Views all admins' audit logs | Views own + subordinate City Admins' audit logs | Views own audit logs only |

---

## 3. Data Model Changes (Option A — Extended `SupportTicket`)

Extend `SupportTicket` in `prisma/schema.prisma` with an explicit channel discriminator, explicit target admin recipient, and last handling admin tracker:

```prisma
enum TicketChannel {
  CUSTOMER_SUPPORT
  ADMIN_INTERNAL
}
```

Fields added to `model SupportTicket`:
- `channel TicketChannel @default(CUSTOMER_SUPPORT)`
- `targetAdminId String?` — Required when `channel = ADMIN_INTERNAL`. References the specifically chosen Regional Admin or Super Admin (`User` relation `"TargetedAdminTickets"`, `onDelete: SetNull`).
- `handledByAdminId String?` — Populated automatically when a `CITY` or `REGION` admin replies to or updates a `CUSTOMER_SUPPORT` ticket (`User` relation `"HandledSupportTickets"`, `onDelete: SetNull`).

Back-relations added to `model User`:
- `targetedAdminTickets SupportTicket[] @relation("TargetedAdminTickets")`
- `handledSupportTickets SupportTicket[] @relation("HandledSupportTickets")`

Indexes added on `support_tickets`:
- `@@index([channel, targetAdminId])`
- `@@index([channel, region])`
- `@@index([handledByAdminId])`

Migration name: `20260905000000_admin_internal_support_channels`. Existing rows default safely to `channel = 'CUSTOMER_SUPPORT'`, `targetAdminId = NULL`, `handledByAdminId = NULL`.

---

## 4. Strict Area Independence & Backend Scoping Rules

### 4.1 Pure Hierarchy & Scope Helpers (`src/lib/admin-hierarchy.ts`)
Add pure, unit-testable functions:
- `MAX_CITY_ADMIN_CITIES = 3`
- `getEffectiveAdminCities(admin: AdminHierarchyNode, allAdmins: AdminHierarchyNode[], scopeMode?: 'region' | 'direct'): string[]`
  - `GLOBAL`: returns `[]` (meaning global unrestricted read access; callers check `isGlobal`).
  - `CITY`: returns deduplicated `admin.adminJurisdiction`.
  - `REGION`:
    - If `scopeMode === 'direct'`: returns deduplicated `admin.adminJurisdiction`.
    - Otherwise (`'region'`): returns deduplicated union of `admin.adminJurisdiction`, preset cities for `admin.adminScopeRegion` (from `WORLD_CITY_REGIONS`), and all `adminJurisdiction` cities of every subordinate `CITY` admin (`isSubordinateCityAdmin(admin, candidate)`).
- `getEligibleSupportRecipients(caller: AdminHierarchyNode, allAdmins: AdminHierarchyNode[])`:
  - Filters to active `ADMIN` users excluding `caller.id`.
  - `CITY` caller → returns:
    - `superAdmins`: all active `GLOBAL` admins.
    - `regionalAdmins`: active `REGION` admins where `caller.supervisorId === r.id` OR `isSubordinateCityAdmin(r, caller)` (if none match geographically, falls back to all active `REGION` admins so a City Admin is never stranded without Regional escalation options).
  - `REGION` caller → returns `superAdmins` (all active `GLOBAL` admins) and `regionalAdmins: []`.
  - `GLOBAL` caller → returns `{ superAdmins: [], regionalAdmins: [] }`.
- `canAdminTargetRecipient(caller: AdminHierarchyNode, target: AdminHierarchyNode, allAdmins: AdminHierarchyNode[]): boolean`
  - Returns `true` iff `target.id` appears in `getEligibleSupportRecipients(caller, allAdmins)`.

### 4.2 Server-Side Authorization Helpers (`src/lib/admin-auth.ts`)
Update `AdminContext`:
```ts
export interface AdminContext {
  adminId: string;
  adminJurisdiction: string[]; // Direct assigned cities (always [] for GLOBAL)
  effectiveCities: string[];   // Direct cities (CITY) or full region+direct+subordinate cities (REGION)
  isGlobal: boolean;
  adminTier: AdminTier;
  adminScopeRegion: string | null;
  supervisorId: string | null;
}
```
- **Remove `allCoveredRegions` fallback completely.** No admin ever sees cities outside `effectiveCities` (except `GLOBAL` read oversight).
- Add `requireOperationalAdmin(ctx: AdminContext)`:
  - If `ctx.isGlobal`, returns `{ ok: false, status: 403, error: 'Global Super Admins have read-only oversight on operational resources; city and regional admins handle local operations.' }`.
- Add `resolveCitiesForScope(ctx: AdminContext, scopeMode?: string | null): string[]`:
  - `GLOBAL`: `[]`
  - `REGION` with `scopeMode === 'direct'`: `ctx.adminJurisdiction`
  - `REGION` (default): `ctx.effectiveCities`
  - `CITY`: `ctx.adminJurisdiction`
- Update `canAdminAccessCity(ctx, city, scopeMode?)`:
  - `GLOBAL`: `true`
  - Non-global: returns `false` if `!city`; returns `true` iff `resolveCitiesForScope(ctx, scopeMode)` contains a diacritic-safe match (`areCitiesMatching`) for `city`.
- Update query builders (all accept optional `scopeMode?: 'region' | 'direct'`, and return `{ id: '__never__' }` when a non-global admin has 0 resolved cities):
  - `buildScopedRestaurantWhere(ctx, scopeMode?)`
  - `buildScopedOrderWhere(ctx, scopeMode?)`
  - `buildScopedModRequestWhere(ctx, scopeMode?)`
  - `buildScopedCustomerTicketWhere(ctx, scopeMode?)` — ALWAYS adds `channel: 'CUSTOMER_SUPPORT'` and matches `region` strictly against resolved cities (no `region: null` leak!).
  - `buildScopedUserWhere(ctx, scopeMode?)` — For `GLOBAL`: `{}` (sees all users). For `REGION`/`CITY`:
    - Excludes `role: 'ADMIN'`
    - Matches users who belong to an allowed city via ANY of:
      1. `addresses: { some: { isActive: true, OR: cityEquals } }`
      2. `ownedRestaurants: { some: { OR: cityEquals } }`
      3. `courierProfile: { is: { OR: cityEquals } }`
      4. `orders: { some: { restaurant: { OR: cityEquals } } }`
      5. `courierDeliveries: { some: { restaurant: { OR: cityEquals } } }`
- Add helper `isUserInAdminScope(ctx, userId)` for `GET`/`PATCH /api/admin/users/[id]`.

### 4.3 API Enforcement Summary
- `POST / PATCH /api/admin/manage-admins`:
  - `GLOBAL`: forces `adminJurisdiction = []`, `adminScopeRegion = null`, `supervisorId = null`.
  - `REGION`: requires non-empty `adminScopeRegion` (returns `400` if missing); allows `0..N` direct cities in `adminJurisdiction`.
  - `CITY`: requires `1 <= adminJurisdiction.length <= 3` (returns `400` if `0` or `> 3`).
- `GET /api/admin` (`stats`, `restaurants`, `pending`, `orders`, `users`, `contacts`):
  - Honors `?scope=direct|region` for `REGION` admins and optional `?city=<city>` filter for `GLOBAL` / `REGION` admins.
  - `tab=users` uses `buildScopedUserWhere(ctx, scope)` and returns `isReadOnlyOversight: ctx.isGlobal`.
  - `tab=stats` returns `adminTier`, `adminScopeRegion`, `directCities`, `effectiveCities`, `isReadOnlyOversight: ctx.isGlobal`, plus admin hierarchy counts (`totalAdmins`, `superAdminCount`, `regionAdminCount`, `cityAdminCount`) for Global Overview.
- `POST /api/admin` (approve/reject/suspend restaurant, refund/update order):
  - Rejects `ctx.isGlobal` with HTTP `403` via `requireOperationalAdmin(ctx)`.
- `GET / PATCH /api/admin/users/[id]`:
  - `GET`: verifies `ctx.isGlobal || isUserInAdminScope(ctx, userId)` (returns `403` if outside area).
  - `PATCH`: rejects `ctx.isGlobal` with HTTP `403` (`requireOperationalAdmin(ctx)`); for `REGION`/`CITY`, enforces `isUserInAdminScope` and existing no-admin-role-escalation guard.
- `GET /api/admin/search`:
  - Applies `buildScopedUserWhere(ctx)`, `buildScopedRestaurantWhere(ctx)`, and `buildScopedOrderWhere(ctx)`.
- `GET / PATCH /api/admin/modification-requests` & `[id]`:
  - `PATCH`: rejects `ctx.isGlobal` with HTTP `403`.
- `POST / PATCH / DELETE /api/admin/coupons` & `/api/admin/offers`:
  - Rejects `ctx.isGlobal` with HTTP `403` (local/regional marketing belongs to Regional/City admins).
- `GET /api/admin/couriers` & `/api/admin/couriers/[id]`:
  - Supports `?scope=direct|region` and `?city=<city>` filter; strictly scoped via updated `canAdminAccessCity`.

---

## 5. Support & Admin-to-Admin Messaging APIs

### 5.1 `GET /api/admin/support/recipients`
Returns the selectable recipient admins for creating a direct Admin-to-Admin support ticket:
```json
{
  "callerTier": "CITY",
  "regionalAdmins": [
    { "id": "...", "name": "Mehmet Kaya", "email": "...", "employeeNumber": "ADM-2026-002", "adminTier": "REGION", "adminScopeRegion": "Turkey", "adminJurisdiction": ["Karabük"], "jobTitle": "Regional Operations Lead", "isDirectSupervisor": true }
  ],
  "superAdmins": [
    { "id": "...", "name": "RePlate Super Admin", "email": "admin@replate.com", "employeeNumber": "ADM-2026-001", "adminTier": "GLOBAL", "jobTitle": "Chief Platform Administrator" }
  ]
}
```

### 5.2 `POST /api/admin/support/internal`
Creates a targeted Admin-to-Admin support ticket:
- Allowed callers: `CITY` and `REGION` admins (`GLOBAL` receives `400`: Super Admins sit at the top of the escalation chain).
- Payload: `{ targetAdminId: string, subject: string (2–200 chars), message: string (3–2000 chars), priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' }`.
- Validation: `canAdminTargetRecipient(callerNode, targetNode, allAdmins)` must be `true`; otherwise returns `403` (`"You are not authorized to send an internal support ticket to that administrator."`).
- Creates `SupportTicket` with `channel: 'ADMIN_INTERNAL'`, `userId: ctx.adminId`, `targetAdminId`, `region: callerPrimaryCityOrRegion`, initial `TicketMessage` (`isFromAdmin: true`), in-app `Notification` for `targetAdminId` pointing to `/admin/support?ticket=<id>`, and `AuditLog` (`ADMIN_SUPPORT_TICKET_CREATED`).

### 5.3 `GET /api/admin/support`
Query parameters: `channel` (`CUSTOMER_SUPPORT` | `ADMIN_INTERNAL`), `box` (`inbox` | `sent` | `all`), `scope` (`region` | `direct`), `status`, `adminId` (oversight filter), `city`, `q`, `page`, `limit`.

Behavior by caller tier:
- **`GLOBAL` Super Admin:**
  - `channel=ADMIN_INTERNAL` (default):
    - `box=inbox` (default): tickets where `channel = 'ADMIN_INTERNAL'` AND `targetAdminId = ctx.adminId`.
    - `box=all`: all `ADMIN_INTERNAL` tickets across the platform (oversight).
  - `channel=CUSTOMER_SUPPORT`:
    - Read-only oversight query (`readOnly: true`).
    - Optional `adminId`: resolves that admin's effective cities and filters tickets where `handledByAdminId = adminId` OR `region` matches one of that admin's effective cities.
    - Optional `city`, `status`, and `q` (matches `subject`, `user.name`, `user.email`, `order.orderNumber`).
    - Also returns `filterableAdmins` (all active `REGION` and `CITY` admins) for the oversight dropdown.
- **`REGION` Admin:**
  - `channel=CUSTOMER_SUPPORT` (default): `buildScopedCustomerTicketWhere(ctx, scope)` + optional `status` / `q` / `city`.
  - `channel=ADMIN_INTERNAL`:
    - `box=inbox` (default): `targetAdminId = ctx.adminId` (requests from City Admins addressed to them).
    - `box=sent`: `userId = ctx.adminId` (requests they sent to a specific Super Admin).
- **`CITY` Admin:**
  - `channel=CUSTOMER_SUPPORT` (default): `buildScopedCustomerTicketWhere(ctx)` (strictly their 1–3 cities).
  - `channel=ADMIN_INTERNAL`: `userId = ctx.adminId` (their direct requests sent to specific Regional/Super Admins).

### 5.4 `GET` / `POST` / `PATCH /api/admin/support/[id]`
- **`ADMIN_INTERNAL` ticket:**
  - `GET`: allowed if `userId === callerId || targetAdminId === callerId || ctx.isGlobal`.
  - `POST` (reply) & `PATCH` (status/priority): allowed ONLY if `userId === callerId || targetAdminId === callerId` (returns `403` for any third-party admin, including another Super Admin). Notifies the counterparty (`userId` if recipient replied; `targetAdminId` if sender replied).
- **`CUSTOMER_SUPPORT` ticket:**
  - `GET`: ticket owner (`userId === session.user.id`), `GLOBAL` Super Admin (read-only), or `REGION`/`CITY` admin whose `effectiveCities` include `ticket.region`.
  - `POST` (reply) & `PATCH` (status/priority):
    - If `ctx.isGlobal`: returns `403` (`"Global Super Admins have read-only oversight on customer support tickets."`).
    - If `REGION`/`CITY`: checks `canAdminAccessCity(ctx, ticket.region)` and stamps `handledByAdminId = ctx.adminId` on reply/status update.
- **Customer ticket APIs (`/api/support/conversations`, `/api/support/tickets/[ticketId]/messages`, `/profile/support`):**
  - Always filter/create with `channel: 'CUSTOMER_SUPPORT'` so admin-internal tickets can never appear in any customer portal.

---

## 6. Dedicated Pages & Tier-Tailored Admin UI

### 6.1 Navigation Shell (`src/app/admin/AdminNavShell.tsx`)
Tailor the top admin navigation per tier:
- **Super Admin (`GLOBAL`):**
  - `Overview` (`/admin`)
  - `Admin Staff` (`/admin/users/admins`)
  - `Admin Support` (`/admin/support`)
  - `Users` (`/admin/users`)
  - `Restaurants` (`/admin/restaurants`)
  - `Orders` (`/admin/orders`)
  - `Couriers` (`/admin/couriers`)
  - `Audit Logs` (`/admin/logs`)
- **Regional Admin (`REGION`):**
  - `Overview` (`/admin`)
  - `Restaurants` (`/admin/restaurants`)
  - `Change Requests` (`/admin/requests`)
  - `Users` (`/admin/users`)
  - `Orders` (`/admin/orders`)
  - `Couriers` (`/admin/couriers`)
  - `Marketing` (`/admin/marketing`)
  - `Support Desk` (`/admin/support`)
  - `My Region Team` (`/admin/users/admins`)
  - `Audit Logs` (`/admin/logs`)
- **City Admin (`CITY`):**
  - `Overview` (`/admin`)
  - `Restaurants` (`/admin/restaurants`)
  - `Change Requests` (`/admin/requests`)
  - `Users` (`/admin/users`)
  - `Orders` (`/admin/orders`)
  - `Couriers` (`/admin/couriers`)
  - `Marketing` (`/admin/marketing`)
  - `Support Desk` (`/admin/support`)
  - `Audit Logs` (`/admin/logs`)

### 6.2 Dedicated Pages Extracted from Monolithic Dashboard
Create clean dedicated page modules (sharing focused client components under `src/app/admin/_components/`):
- `src/app/admin/page.tsx` + `AdminOverviewClient.tsx`: Executive Overview KPIs, 14-day revenue/order charts, regional breakdown, global search bar (scoped by tier), Regional Admin `"My Direct Cities"` vs `"All Region Cities"` switcher (shown whenever the Regional Admin has at least 1 direct city assigned), and Super Admin Governance Summary (Admin counts + shortcut cards to dedicated directories).
- `src/app/admin/users/page.tsx`: Dedicated Users Directory (city/role/status/search filters, pagination, `UserDetailsModal` with `readOnly={isGlobal}` hiding ban/role-edit buttons inside both table and modal, plus a crisp `"Global Oversight · View Only"` banner for `GLOBAL` Super Admins).
- `src/app/admin/restaurants/page.tsx`: Dedicated Restaurants Directory (pending/active/suspended filters, search, city filter, live storefront link; hides approve/suspend/delete buttons with `"Global Oversight · View Only"` banner for `GLOBAL` Super Admins).
- `src/app/admin/orders/page.tsx`: Dedicated Orders Directory (status/city/search filters, `OrderDetailModal` with `readOnly={isGlobal}` hiding refund/status action buttons inside both table and modal, plus a `"Global Oversight · View Only"` banner for `GLOBAL` Super Admins).
- `src/app/admin/couriers/page.tsx`: Updated with Regional Admin direct/region scope toggle and clean global read-only badge.
- `src/app/admin/support/SupportDashboard.tsx`: Rebuilt into a clean multi-tab Role-Aware Support Hub:
  - **Super Admin (`GLOBAL`) tabs:**
    1. `Admin Requests to Me` (interactive chat inbox where `targetAdminId === self`)
    2. `All Admin Escalations` (oversight view across admin hierarchy)
    3. `Customer Ticket Oversight` (read-only search + filter by **Specific Admin**, city, status, and keyword; displays thread transcript with clear read-only notice)
  - **Regional Admin (`REGION`) tabs:**
    1. `Customer Tickets` (with `"All Region Cities"` / `"My Direct Cities"` scope toggle)
    2. `Admin Requests to Me` (direct tickets from City Admins addressed to them)
    3. `Contact Super Admin` (view sent tickets + **"New Ticket to Super Admin"** modal with explicit Super Admin recipient picker)
  - **City Admin (`CITY`) tabs:**
    1. `Customer Tickets` (strictly their 1–3 cities)
    2. `Contact Regional / Super Admin` (view sent tickets + **"Request Admin Support"** modal where they choose **Regional Admin** or **Super Admin** and select the exact person by name/employee ID/region)
- `src/app/admin/users/admins/page.tsx`: Update `PyramidAccessPicker`:
  - `GLOBAL`: hides city picker, clearly states `"Global Governance — Not assigned to specific cities"`.
  - `REGION`: requires Country/Region (`adminScopeRegion`), and provides an **optional** Direct Cities picker (`"Optional: also assign specific cities this Regional Admin handles directly"`).
  - `CITY`: enforces **`1–3 cities maximum`** with a live `selectedCities.length / 3` counter and disables additional selections at 3.

---

## 7. Seed Data Updates (`prisma/seed.ts`)

Keep all existing seeded accounts and names untouched, and refine/add:
1. Keep `admin@replate.com` (`RePlate Super Admin`, `GLOBAL`, `adminJurisdiction: []`).
2. Add a second Global Super Admin: `superadmin2@replate.com` (`Selim Demir`, `ADM-2026-005`, `GLOBAL`, `adminJurisdiction: []`, password `password123`) so recipient selection among multiple Super Admins is immediately testable.
3. Keep `admin.karabuk@replate.com` (`REGION`, `adminScopeRegion: 'Turkey'`, direct city `adminJurisdiction: ['Karabük']`) demonstrating hybrid Region + Direct City scope.
4. Keep `admin.elif@replate.com` (`CITY`, `adminJurisdiction: ['Karabük']`, supervised by `admin.karabuk@replate.com`) and `admin.kastamonu@replate.com` (`CITY`, `adminJurisdiction: ['Kastamonu']`, supervised by `admin.karabuk@replate.com`).
5. Seed 2 idempotent `ADMIN_INTERNAL` tickets:
   - City Admin (`admin.elif@replate.com`) → Regional Admin (`admin.karabuk@replate.com`)
   - Regional Admin (`admin.karabuk@replate.com`) → Super Admin (`admin@replate.com`)

---

## 8. Verification & Test Strategy

Following strict TDD (`vitest`), add/update tests before implementation:
1. `src/lib/__tests__/admin-hierarchy.test.ts`:
   - `getEffectiveAdminCities` for `CITY`, `REGION` (`region` vs `direct` mode), and `GLOBAL`.
   - `getEligibleSupportRecipients` & `canAdminTargetRecipient` (City → Regional or Super; Region → Super only; blocks self-targeting & peer-city targeting).
2. `tests/admin-governance-and-support.test.ts` (new integration test suite):
   - Enforces max 3 cities on `CITY` admin create/update (`400` on 4 cities); allows `REGION` admin with region + 0 or N direct cities; strips cities on `GLOBAL`.
   - Enforces strict area independence: City Admin in `Karabük` cannot see `Kastamonu` or uncovered-city users, restaurants, orders, couriers, or customer tickets (`buildScopedUserWhere` / `canAdminAccessCity`).
   - Enforces Global Super Admin read-only oversight: `GET` succeeds globally on users/restaurants/orders/couriers/customer-ticket-oversight; operational mutations (`POST /api/admin`, `PATCH /api/admin/users/[id]`, `PATCH /api/admin/modification-requests/[id]`, `POST /api/admin/support/[id]` on customer ticket) return `403`.
   - Verifies targeted `ADMIN_INTERNAL` ticket creation to a specifically chosen Regional Admin or Super Admin, verifies strict inbox isolation (a second Super Admin does NOT see tickets addressed only to the first Super Admin in `box=inbox`, and gets `403` trying to reply), and verifies Super Admin Customer Ticket Oversight filtering by a specific `adminId`.
3. Update existing tests (`tests/partner-and-admin.test.ts`, `tests/profile-and-admin-rbac.test.ts`, `src/lib/__tests__/admin-jurisdiction.test.ts`) where mocks relied on old uncovered-region fallback or Global Super Admin doing local restaurant approvals.
4. Full final verification gates: `npx prisma validate`, `npx prisma migrate deploy`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, and `npm run build`.
