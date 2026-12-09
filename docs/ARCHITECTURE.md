# RePlate System Architecture

## 1. High-Level Architecture

RePlate uses a clean layered architecture built on **Next.js 16 App Router (Turbopack)** with Edge-safe authentication middleware, server-rendered portals, REST + Server-Sent Events (SSE) API handlers, and PostgreSQL 16 managed via Prisma 7.

```mermaid
flowchart TB
    subgraph Clients["Clients (Desktop & Mobile Web)"]
        CUST["Customer UI\n(/, /search, /rescue, /cart, /tracking)"]
        PART["Partner Portal\n(/restaurant/dashboard)"]
        COUR["Courier Portal\n(/courier)"]
        ADM["Admin Command Center\n(/admin/*)"]
    end

    subgraph Edge["Next.js Edge Layer"]
        MW["src/middleware.ts\nEdge Auth.js RBAC + Rate Limiting"]
    end

    subgraph Server["Next.js Server & Route Handlers"]
        API["REST APIs (/api/*)"]
        SSE["SSE Real-Time Streams\n(/api/orders/[id]/stream,\n/api/restaurant/orders/stream)"]
        CRON["Cron Worker\n(/api/cron/rescue-lifecycle)"]
        BUS["Order State Machine & Pub/Sub Bus\n(src/lib/services/order-status.ts)"]
        CALC["Server Checkout Calculator\n(src/lib/checkout-calculator.ts)"]
    end

    subgraph Data["Data & External Services"]
        PG[("PostgreSQL 16\nPrisma 7")]
        REDIS[("Upstash Redis\nDistributed Rate Limit")]
        STRIPE["Stripe API\nElements, Webhooks & Refunds"]
        RESEND["Resend Email\nReact Email Templates"]
        UT["UploadThing v7\nMedia Storage"]
        MB["Mapbox GL\nMaps & Directions"]
    end

    Clients --> MW --> API
    Clients <--> SSE
    API --> BUS --> SSE
    API --> CALC --> PG
    API --> PG
    CRON --> PG
    MW --> REDIS
    API --> STRIPE
    STRIPE -- "HMAC Webhook" --> API
    API --> RESEND
    Clients --> UT
    Clients --> MB
```

---

## 2. Folder Structure

```text
RePlate/
├── prisma/
│   ├── schema.prisma           # 24 relational models & enums (TRY currency defaults)
│   ├── migrations/             # Clean squashed baseline_v2 migration
│   └── seed.ts                 # Realistic Turkish restaurants, menus, rescue deals & 4 role accounts
├── src/
│   ├── middleware.ts           # Edge RBAC route protection & distributed rate limiting
│   ├── lib/
│   │   ├── auth.config.ts      # Edge-safe NextAuth v5 config (zero Prisma/bcryptjs imports)
│   │   ├── auth.ts             # Full server NextAuth config (tokenVersion & isActive checks)
│   │   ├── admin-auth.ts       # Regional Admin jurisdiction filters & requireAdmin()
│   │   ├── auditLog.ts         # Append-only security audit log helper (29 AuditActions)
│   │   ├── checkout-calculator.ts # Server-verified pricing, modifiers, tax, fees & coupons
│   │   ├── logger.ts           # Structured JSON logger with recursive PII/secret redaction
│   │   ├── payment.ts          # Lazy Stripe PaymentProvider (Intents, HMAC Webhooks, Refunds)
│   │   ├── rate-limit.ts       # Upstash Redis + bounded LRU in-memory fallback
│   │   ├── rescue-utils.ts     # Europe/Istanbul (UTC+3) rescue window & eco impact math
│   │   ├── search-params.ts    # Zod query parser, Haversine distance & overnight hours
│   │   ├── seo.ts              # Schema.org Restaurant JSON-LD & XSS-safe serialization
│   │   └── services/
│   │       ├── order-status.ts # Strict order transition state machine + SSE EventEmitter bus
│   │       └── order-inventory.ts # Atomic stock reservation & cancellation restoration
│   ├── app/
│   │   ├── (public pages)      # /, /search, /restaurants, /restaurants/[id], /rescue, /robots.ts, /sitemap.xml
│   │   ├── cart/               # Multi-restaurant cart, Stripe Elements modal & COD checkout
│   │   ├── tracking/[orderId]/ # Real-time SSE Mapbox tracking + timeline + Rescue PIN
│   │   ├── courier/            # Server-protected Courier live GPS delivery portal
│   │   ├── restaurant/dashboard/ # Partner Portal (Onboarding Wizard, Multi-Branch, Analytics, Menu Pro, Offers)
│   │   ├── admin/              # Server-protected layout.tsx + Command Center, Requests, Marketing, Support, Logs
│   │   └── api/                # 46+ authenticated, Zod-validated REST, SSE, Webhook, Cron & Health routes
│   └── presentation/
│       ├── components/         # Feature & UI components (Navbar, DualImageInput, Modals, Charts)
│       ├── hooks/              # React 19 Compiler-safe hooks (useCountdown, useNotificationPermission)
│       └── stores/             # Zustand persisted stores (cartStore w/ lineKey merge, addressStore)
├── tests/                      # Vitest API integration & security regression suites
├── e2e/                        # Playwright E2E test suites (Desktop & Mobile Chromium)
├── .github/workflows/ci.yml    # GitHub Actions CI/CD (Typecheck, Lint, Vitest, Build, Playwright)
├── Dockerfile                  # Node 22 multi-stage non-root standalone image with HEALTHCHECK
├── docker-compose.yml          # PostgreSQL 16 + Redis 7 + RePlate App production-parity stack
└── vercel.json                 # Vercel deployment & 15-minute Nightly Rescue Cron
```

---

## 3. Security & Reliability Principles

1. **Edge-Safe Split Auth & Instant Revocation:** `auth.config.ts` keeps Edge middleware lightweight while `auth.ts` validates `tokenVersion` and `isActive` so banning a user or resetting a password immediately invalidates existing JWTs.
2. **Server-Side Authoritative Pricing & Stock:** Checkout recalculates every item, modifier add-on, tax, delivery fee, service fee, and coupon inside a single Prisma `$transaction` using atomic stock guards (`soldCount + qty <= maxDailyQuantity`).
3. **Stripe Webhook Integrity:** Raw body HMAC verification via `stripe.webhooks.constructEvent`, idempotency recorded in `WebhookEvent`, and database amount cross-checks prevent forged or replayed payment confirmations.
4. **Regional Admin Jurisdiction Isolation:** Regional admins are strictly scoped to their assigned Turkish cities across restaurants, orders, modification requests, offers, and support tickets, with all mutations recorded in immutable `AuditLog` entries.
5. **Observability:** `GET /api/health` monitors PostgreSQL latency, `src/lib/logger.ts` strips all PII/secrets before structured logging, and `src/app/error.tsx` + `global-error.tsx` catch runtime failures gracefully.
