# Dark Mode, Rich Multi-Tier Audit Logs, Hybrid Courier Onboarding & Tier-2 Regional Restaurant Management — Implementation Plan

> **For agentic workers:** Implement task-by-task using TDD (`test-driven-development`) and verify every gate (`verification-before-completion`).

**Goal:** Deliver cohesive site-wide Dark Mode, rich structured multi-tier Audit Logs with before→after diffs, Hybrid "Become a Courier" application + admin review workflow, and Tier-2 Regional Admin direct restaurant & menu creation/editing.

**Architecture:** Add `CourierApplication` + `CourierApplicationMessage` Prisma models and a `courierDocument` UploadThing route. Implement a flash-free `ThemeProvider` + Tailwind v4 `@custom-variant dark` surface system. Centralize rich audit formatting & field diffing in `src/lib/audit-log-formatter.ts` and instrument all admin mutation routes. Add `requireRegionalAdmin` in `src/lib/admin-auth.ts` protecting `/api/admin/restaurants` and `/api/admin/restaurants/[id](/menu)`.

**Tech Stack:** Next.js 16 (App Router, Turbopack), TypeScript, Tailwind CSS v4, Prisma 7 + PostgreSQL, UploadThing v7, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-10-dark-mode-rich-logs-courier-onboarding-regional-restaurants-design.md`

## Global Constraints
- Keep `UserRole.ADMIN` intact and preserve all existing admin names/accounts.
- `GLOBAL` Super Admin remains read-only oversight on Users, Restaurants, Couriers, Orders, Courier Applications, and Customer Tickets (all operational mutations return HTTP `403`).
- `REGION` (Tier-2) Admins ONLY may directly create or edit restaurants/menus within their region (`requireRegionalAdmin` returns `403` for `GLOBAL` and `CITY`).
- Strictly preserve the `GLOBAL → REGION → CITY` audit log visibility pyramid.
- Zero ESLint warnings (`eslint --max-warnings=0`), zero TypeScript errors, 100% Vitest pass, clean `npm run build`.

---

### Task 1: Prisma Schema, Migration & UploadThing Courier Document Route
- Modify: `prisma/schema.prisma` (add `CourierApplicationStatus`, `CourierApplication`, `CourierApplicationMessage`, back-relations on `User`)
- Create: `prisma/migrations/20260906000000_courier_applications/migration.sql`
- Modify: `src/app/api/uploadthing/core.ts` (add `courierDocument` endpoint)
- Modify: `src/lib/auth.ts` (refresh `role` from DB on `trigger === 'update'` so newly approved couriers enter `/courier` seamlessly without logging out)
- Run `npx prisma validate && npx prisma generate && npx prisma migrate deploy`.

### Task 2: Site-Wide Dark Mode
- Create: `src/presentation/components/common/ThemeProvider.tsx` (`ThemeProvider`, `useTheme`, `ThemeToggle`)
- Modify: `src/app/globals.css` (`@custom-variant dark`, rich slate `.dark` variables & cohesive dark surface/text/border/input overrides)
- Modify: `src/app/layout.tsx` (`suppressHydrationWarning`, flash-free inline theme script)
- Modify: `src/app/providers.tsx` (wrap app in `<ThemeProvider>`)
- Modify: `src/presentation/components/layout/Navbar.tsx` (add `ThemeToggle` in desktop & mobile nav)
- Modify: `src/app/profile/settings/page.tsx` (add Appearance Light/Dark/System card)

### Task 3: Rich Multi-Tier Audit Logs (TDD)
- Create: `src/lib/__tests__/audit-log-formatter.test.ts`
- Create: `src/lib/audit-log-formatter.ts` (`computeFieldChanges`, `buildRichAuditDetails`, `formatAuditLogEntry`)
- Modify: `src/lib/auditLog.ts` (add new `AuditAction` constants & `'COURIER_APPLICATION'` `TargetType`)
- Instrument rich summaries + field diffs in:
  - `src/app/api/admin/manage-admins/route.ts`
  - `src/app/api/admin/route.ts`
  - `src/app/api/admin/users/[id]/route.ts`
  - `src/app/api/admin/modification-requests/[id]/route.ts`
  - `src/app/api/admin/support/[id]/route.ts` & `internal/route.ts`
  - `src/app/api/admin/coupons/route.ts` & `offers/route.ts`
- Upgrade: `src/app/admin/logs/AuditLogsViewer.tsx` (human-readable narrative summary, visual Before → After diff rows, entity/city/reason pills, collapsible raw JSON, enriched CSV export)

### Task 4: Hybrid Courier Onboarding ("Become a Courier") (TDD)
- Create: `tests/dark-logs-courier-regional-restaurants.test.ts` (TDD tests for both Task 4 & Task 5)
- Create: `src/app/api/courier/apply/route.ts` (`GET`, `POST`)
- Create: `src/app/api/courier/apply/messages/route.ts` (`POST`)
- Create: `src/app/api/admin/courier-applications/route.ts` (`GET`)
- Create: `src/app/api/admin/courier-applications/[id]/route.ts` (`PATCH`: `REQUEST_INFO`, `APPROVE`, `REJECT`)
- Create: `src/app/profile/become-courier/page.tsx`
- Modify: `src/app/profile/page.tsx` (add "Become a Courier" card for `CUSTOMER`, "Courier Portal" shortcut for `COURIER`)
- Modify: `src/app/admin/couriers/page.tsx` (add **Active Courier Fleet | Courier Applications** tabs + review drawer with photo preview & Q&A chat)

### Task 5: Tier-2 Regional Admin Direct Restaurant Creation & Editing (TDD)
- Modify: `src/lib/admin-auth.ts` (add `REGIONAL_ONLY_RESTAURANT_ERROR` & `requireRegionalAdmin`)
- Create: `src/app/api/admin/restaurants/route.ts` (`POST` — create restaurant directly in region + existing/new owner)
- Create: `src/app/api/admin/restaurants/[id]/route.ts` (`GET`, `PATCH` — direct storefront edit with Before → After audit log)
- Create: `src/app/api/admin/restaurants/[id]/menu/route.ts` (`POST`, `PATCH`, `DELETE` — direct menu management)
- Modify: `src/app/admin/restaurants/page.tsx` (add Tier-2 Regional **+ Add Restaurant** modal and 2-tab **Edit Directly** modal with Storefront & Direct Menu Manager)

### Task 6: Verification & Clean Atomic Commits
- Run `npx prisma validate`, `npx tsc --noEmit`, `npm test`, `npm run lint -- --max-warnings=0`, `npm run build` — verify exit code 0 across all gates.
- Commit in clean logical chunks without staging `.agent/` or `.env`.
