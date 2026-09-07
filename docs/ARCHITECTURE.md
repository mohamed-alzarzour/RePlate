# RePlate — Architecture Conventions

> **Last updated**: Phase 1 — Architecture Audit & Cleanup

---

## Project Structure (Post-Cleanup)

```
src/
├── app/              ← Next.js App Router (pages, layouts, API routes)
│   ├── api/          ← REST API route handlers
│   ├── [page]/       ← Page routes with Server Components
│   ├── layout.tsx    ← Root layout (server-side, auth, providers)
│   └── providers.tsx ← Client-side providers (SessionProvider)
│
├── infrastructure/   ← External concerns (database, socket)
│   ├── database/     ← Prisma client singleton
│   └── socket/       ← Socket.IO server configuration
│
├── presentation/     ← Client-side UI layer
│   ├── components/   ← React components (ui/, common/, layout/, features/)
│   ├── hooks/        ← Custom React hooks
│   └── stores/       ← Zustand state stores
│
├── lib/              ← Shared server-side utilities
│   ├── actions/      ← Next.js Server Actions (auth, user, password-reset, support)
│   ├── data/         ← Cached data fetching functions (unstable_cache)
│   ├── auth.ts       ← NextAuth.js v5 configuration
│   ├── email.ts      ← Resend email service
│   ├── errors.ts     ← Application error classes
│   ├── payment.ts    ← Payment service abstraction
│   ├── rate-limit.ts ← Rate limiting utility
│   ├── validations.ts← Zod validation schemas
│   └── utils.ts      ← Shared utility functions
│
├── emails/           ← React Email templates
└── types/            ← Shared TypeScript type definitions
```

### Removed Layers
- `domain/` — Contained entity interfaces, repository interfaces, value objects, and error classes
  that duplicated Prisma types and were never used by actual API routes. The useful
  error classes were migrated to `lib/errors.ts`.
- `application/` — Contained use cases, DTOs, and service interfaces that were thin wrappers
  never called by any route handler. The `OrderDTO` types were moved to `types/order.ts`.
  The `moodMatcherService` is being removed entirely.

---

## Convention: Server vs Client Components

### Rule: **Server Components by default. `'use client'` only for interactivity.**

| Pattern | Use Server Component | Use Client Component |
|---------|---------------------|---------------------|
| Data fetching | ✅ | ❌ |
| Metadata/SEO | ✅ | ❌ |
| Auth checks + redirects | ✅ | ❌ |
| Layout wrappers | ✅ | ❌ |
| Forms with `useActionState` | ❌ | ✅ |
| Event handlers (onClick, onChange) | ❌ | ✅ |
| Browser APIs (localStorage, window) | ❌ | ✅ |
| Animations (framer-motion) | ❌ | ✅ |
| Zustand stores | ❌ | ✅ |

### Ideal Page Pattern

```tsx
// page.tsx (Server Component) — NO 'use client'
import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { SomeClientComponent } from './SomeClientComponent';

export const metadata = { title: '...' };

export default async function Page() {
  const session = await auth();
  if (!session) redirect('/login');
  
  const data = await fetchData(); // Server-side data fetch
  
  return <SomeClientComponent data={data} />;
}
```

### Current `'use client'` Audit Results

**✅ Correct patterns** (Server Component page → Client Component child):
- `admin/page.tsx` → `AdminDashboard` (client)
- `restaurant/dashboard/page.tsx` → `RestaurantDashboardClient` (client)
- `restaurants/[id]/page.tsx` → `RestaurantPageClient` (client)
- `profile/orders/page.tsx` → `OrderHistory` (client)
- `rescue/page.tsx` → `RescueFeed` (client)

**⚠️ Pages that are `'use client'` but should be refactored** (future phases):
- `page.tsx` (homepage) — 375 lines, all client-side. Should be split.
- `search/page.tsx` — Could pre-fetch initial results server-side.
- `cart/page.tsx` — Needs client for Zustand but page wrapper should be server.
- `dashboard/page.tsx` — Could add server-side auth check wrapper.
- `profile/page.tsx`, `profile/settings/page.tsx` — Could pre-fetch user data.

---

## Convention: Data Flow

### Mutations (Create/Update/Delete)
Use **Server Actions** (`src/lib/actions/`) for form submissions:
```tsx
'use server';
export async function createOrder(formData: FormData) { ... }
```

### Data Reads
- **Server Components**: Direct Prisma queries or cached functions from `lib/data/`
- **Client Components**: `fetch('/api/...')` to API routes, or SWR for auto-revalidation

### API Routes (`src/app/api/`)
Used for:
- External webhook endpoints (Stripe, etc.)
- Client-side data fetching (SWR, fetch)
- Complex operations that need request/response headers

---

## Convention: State Management

| Scope | Tool |
|-------|------|
| **Server state** | Prisma queries + Next.js cache (`unstable_cache`) |
| **Client global state** | Zustand stores (`presentation/stores/`) |
| **Client data fetching** | SWR or `fetch` + `useState` |
| **Form state** | React Hook Form + Zod |
| **URL state** | `useSearchParams` / `useRouter` |

---

## Convention: Error Handling

### API Routes
```tsx
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    // ... logic
    return NextResponse.json(data);
  } catch (error) {
    console.error('[API] Error:', error);
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    );
  }
}
```

### Error Classes (`lib/errors.ts`)
Use `AppError` subclasses for typed errors:
- `NotFoundError` → 404
- `ValidationError` → 400
- `UnauthorizedError` → 401
- `ForbiddenError` → 403
- `ConflictError` → 409

---

## Convention: File Naming

| Type | Convention | Example |
|------|-----------|---------|
| Pages | `page.tsx` (Next.js convention) | `app/search/page.tsx` |
| Client components | PascalCase | `RestaurantCard.tsx` |
| Hooks | camelCase with `use` prefix | `useOrders.ts` |
| Stores | camelCase with `Store` suffix | `cartStore.ts` |
| Server Actions | camelCase | `auth.ts` |
| API routes | `route.ts` (Next.js convention) | `api/orders/route.ts` |
| Types | camelCase | `order.ts` |
| Utilities | camelCase | `utils.ts` |
