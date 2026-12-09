# Admin Governance Hierarchy, Strict Area Independence & Targeted Admin-to-Admin Support — Implementation Plan

> **For agentic workers:** Implement task-by-task using TDD (`test-driven-development`) and verify every gate (`verification-before-completion`).

**Goal:** Enforce strict 3-tier Admin governance (`GLOBAL` read-only platform oversight + admin management, `REGION` hybrid region + optional direct cities, `CITY` strictly 1–3 cities), strict area independence across all resources including users, targeted Admin-to-Admin support messaging, and dedicated platform sections (`/admin/users`, `/admin/restaurants`, `/admin/orders`, `/admin/couriers`, `/admin/support`, `/admin/users/admins`, `/admin/logs`).

**Architecture:** Extend `SupportTicket` with `TicketChannel` (`CUSTOMER_SUPPORT` | `ADMIN_INTERNAL`), `targetAdminId`, and `handledByAdminId`. Centralize pure tier/city/recipient resolution in `src/lib/admin-hierarchy.ts` and strict server-side scoping + `requireOperationalAdmin` guard in `src/lib/admin-auth.ts`. Split monolithic `/admin` sub-tabs into clean dedicated pages while keeping `/admin` focused on Overview & Charts.

**Tech Stack:** Next.js 16 (App Router, Turbopack), TypeScript, Prisma 7 + PostgreSQL, Zod, Tailwind CSS v4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-admin-governance-and-internal-support-design.md`

## Global Constraints
- Keep `UserRole.ADMIN` intact and preserve all existing admin user names & accounts.
- `GLOBAL` Super Admin has `adminJurisdiction = []` (never tied to cities), read-only oversight on Users, Restaurants, Couriers, Orders, and Customer Support Tickets (mutations return HTTP `403`), and full write access on Admin Staff, Admin-to-Admin Support addressed to them, and Audit Logs.
- `REGION` Normal Admin requires `adminScopeRegion` and may optionally hold `0..N` direct cities in `adminJurisdiction` (supporting `scope=region` vs `scope=direct`).
- `CITY` Normal Admin requires `1..3` cities in `adminJurisdiction` (4+ rejected with HTTP `400`).
- Remove uncovered-region fallback completely — every city/region is strictly independent.
- Zero ESLint warnings (`eslint --max-warnings=0`), zero TypeScript errors, 100% Vitest pass, clean `npm run build`.

---

### Task 1: Prisma Schema Extension & Migration
**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20260905000000_admin_internal_support_channels/migration.sql`

- [ ] Add `enum TicketChannel { CUSTOMER_SUPPORT, ADMIN_INTERNAL }`.
- [ ] Add `channel`, `targetAdminId`, `handledByAdminId`, relations `targetAdmin` / `handledByAdmin`, and back-relations on `User` (`targetedAdminTickets`, `handledSupportTickets`), plus composite indexes on `support_tickets`.
- [ ] Create SQL migration and run `npx prisma validate`, `npx prisma generate`, `npx prisma migrate deploy`.

### Task 2: Pure Admin Hierarchy, Effective Cities & Recipient Eligibility (TDD)
**Files:**
- Modify: `src/lib/__tests__/admin-hierarchy.test.ts`
- Modify: `src/lib/admin-hierarchy.ts`

- [ ] Write failing unit tests for `MAX_CITY_ADMIN_CITIES`, `getEffectiveAdminCities` (`CITY`, `REGION` in `'region'` vs `'direct'` mode, `GLOBAL`), `getEligibleSupportRecipients` (`CITY` → Regional + Super; `REGION` → Super only; `GLOBAL` → empty), and `canAdminTargetRecipient`.
- [ ] Implement functions in `src/lib/admin-hierarchy.ts` using diacritic-safe `areCitiesMatching` / `normalizeCityName`.
- [ ] Run `npx vitest run src/lib/__tests__/admin-hierarchy.test.ts` and verify PASS.

### Task 3: Strict Area-Independent `admin-auth.ts` + Operational Read-Only Guard
**Files:**
- Modify: `src/lib/admin-auth.ts`
- Modify: `src/lib/admin-jurisdiction.ts`
- Modify: `src/lib/__tests__/admin-jurisdiction.test.ts`

- [ ] Update `AdminContext` with `effectiveCities` and remove `allCoveredRegions` uncovered-region leak.
- [ ] Add `requireOperationalAdmin(ctx)`, `resolveCitiesForScope(ctx, scopeMode?)`, `buildScopedUserWhere(ctx, scopeMode?)`, `buildScopedCustomerTicketWhere(ctx, scopeMode?)`, and `isUserInAdminScope(ctx, userId)`.
- [ ] Update `canAdminAccessCity`, `buildScopedRestaurantWhere`, `buildScopedOrderWhere`, `buildScopedModRequestWhere`, `buildScopedTicketWhere` to enforce strict city/region independence with optional `scopeMode`.
- [ ] Run unit tests and verify PASS.

### Task 4: Admin Management Limits, Strict Scoping & Global Read-Only Enforcement Across Admin APIs (TDD)
**Files:**
- Create: `tests/admin-governance-and-support.test.ts`
- Modify: `src/app/api/admin/manage-admins/route.ts`
- Modify: `src/app/api/admin/route.ts`
- Modify: `src/app/api/admin/users/[id]/route.ts`
- Modify: `src/app/api/admin/search/route.ts`
- Modify: `src/app/api/admin/modification-requests/route.ts`
- Modify: `src/app/api/admin/modification-requests/[id]/route.ts`
- Modify: `src/app/api/admin/coupons/route.ts`
- Modify: `src/app/api/admin/offers/route.ts`
- Modify: `src/app/api/admin/couriers/route.ts`
- Modify: `src/app/api/admin/couriers/[id]/route.ts`
- Modify (align existing mocks): `tests/partner-and-admin.test.ts`, `tests/profile-and-admin-rbac.test.ts`

- [ ] Write failing integration tests in `tests/admin-governance-and-support.test.ts` covering 3-city cap, hybrid Region+City creation, strict area-independent user/restaurant/order/courier scoping, and HTTP `403` when Global Super Admin attempts operational mutations.
- [ ] Update `POST`/`PATCH /api/admin/manage-admins` for `GLOBAL` (`[]`), `REGION` (`adminScopeRegion` required + `0..N` direct cities), and `CITY` (`1..3` cities max).
- [ ] Enforce `requireOperationalAdmin(ctx)` on operational mutation endpoints and `buildScopedUserWhere` + `?scope=direct|region` + `?city=` on read endpoints.
- [ ] Run Vitest and verify PASS.

### Task 5: Targeted Admin-to-Admin Support & Super Admin Customer Oversight APIs (TDD)
**Files:**
- Create: `src/app/api/admin/support/recipients/route.ts`
- Create: `src/app/api/admin/support/internal/route.ts`
- Modify: `src/app/api/admin/support/route.ts`
- Modify: `src/app/api/admin/support/[id]/route.ts`
- Modify: `src/app/api/support/conversations/route.ts`
- Modify: `src/app/api/support/tickets/[ticketId]/messages/route.ts`
- Modify: `src/app/profile/support/page.tsx`
- Modify: `tests/admin-governance-and-support.test.ts`

- [ ] Write failing tests for recipient directory, targeted `ADMIN_INTERNAL` ticket creation, strict recipient inbox isolation (Super Admin B cannot reply to Super Admin A's direct ticket), `403` on Global replying to `CUSTOMER_SUPPORT`, and Super Admin Customer Ticket Oversight filtering by specific `adminId`.
- [ ] Implement `/api/admin/support/recipients`, `/api/admin/support/internal`, updated `/api/admin/support`, and updated `/api/admin/support/[id]`, plus explicit `channel: 'CUSTOMER_SUPPORT'` guards in customer-facing support routes.
- [ ] Run Vitest and verify PASS.

### Task 6: Dedicated Admin Pages, Role-Aware Navigation & Upgraded Support Hub UI
**Files:**
- Modify: `src/app/admin/AdminNavShell.tsx`
- Modify: `src/app/admin/AdminDashboard.tsx` (focused Overview & Charts + Regional scope switcher + Super Admin governance panel)
- Create: `src/app/admin/users/page.tsx`
- Create: `src/app/admin/restaurants/page.tsx`
- Create: `src/app/admin/orders/page.tsx`
- Modify: `src/app/admin/couriers/page.tsx`
- Modify: `src/app/admin/support/page.tsx` & `src/app/admin/support/SupportDashboard.tsx`
- Modify: `src/app/admin/users/admins/page.tsx`
- Modify: `src/presentation/components/features/admin/UserDetailsModal.tsx`
- Modify: `src/presentation/components/features/admin/OrderDetailModal.tsx`

- [ ] Update `AdminNavShell.tsx` with tier-tailored navigation linking every dedicated section cleanly.
- [ ] Build dedicated `/admin/users`, `/admin/restaurants`, and `/admin/orders` pages with Global `"View Only · Global Oversight"` banner and Regional `"My Direct Cities"` / `"All Region Cities"` scope toggle; add `readOnly` support to `UserDetailsModal` and `OrderDetailModal`.
- [ ] Upgrade `AdminDashboard.tsx` into a focused Executive Overview (with Regional scope switcher and Super Admin governance cards).
- [ ] Rebuild `SupportDashboard.tsx` into the role-aware Support Hub (Admin Requests to Me / All Admin Escalations / Customer Ticket Oversight by Admin for Global; Customer Tickets + Admin Requests to Me + Contact Super Admin for Region; Customer Tickets + Contact Regional/Super Admin for City).
- [ ] Update `PyramidAccessPicker` in `/admin/users/admins/page.tsx` for `GLOBAL = no cities`, `REGION = region + optional direct cities`, and `CITY = 1–3 cities max`.

### Task 7: Seed Update, Full Verification & Atomic Commits
**Files:**
- Modify: `prisma/seed.ts`

- [ ] Add second Global Super Admin (`superadmin2@replate.com`) and 2 idempotent `ADMIN_INTERNAL` sample tickets while keeping all existing admin names & accounts intact.
- [ ] Run `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, and `npm run build` — confirm exit code 0 on all.
- [ ] Commit cleanly in atomic logical chunks (never staging `.agent/` or `.env`, never pushing).
