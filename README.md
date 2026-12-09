# RePlate — Food Delivery & Nightly Food Rescue Platform

RePlate is a full-stack Turkish food delivery and sustainability marketplace (inspired by Yemeksepeti / Trendyol Go + Too Good To Go) built with **Next.js 16 (App Router + Turbopack)**, **React 19**, **TypeScript 5**, **PostgreSQL 16 + Prisma 7**, **Auth.js v5**, **Stripe Elements & Webhooks**, **Server-Sent Events (SSE)**, **Mapbox GL**, and **Tailwind CSS 4**.

---

## Core Capabilities

- **4 Dedicated Role Portals:**
  - **Customer Storefront (`/`, `/search`, `/restaurants/[id]`, `/rescue`, `/cart`, `/tracking/[orderId]`, `/profile`):** Geo-aware Haversine search & filters, customizable menu modifiers, multi-restaurant basket with Delivery/Pickup toggle, coupons & tipping, Stripe Card + Cash on Delivery checkout, live SSE delivery map & timeline, 1-click reorder, self-cancellation, photo reviews, and personal CO₂/food-waste impact metrics.
  - **Nightly Food Rescue (`/rescue` + `/api/cron/rescue-lifecycle`):** Automated 15-minute Europe/Istanbul (`UTC+3`) lifecycle (`SCHEDULED → ACTIVE → EXPIRED / SOLD_OUT`), daily stock reset, favorite alerts, 6-char `RP-XXXXXX` Pickup PIN verification, and platform sustainability analytics.
  - **Courier Portal (`/courier`):** Atomic race-safe order acceptance, online availability & vehicle selector, live `watchPosition` GPS broadcasting over SSE, and step-by-step pickup/delivery updates.
  - **Restaurant Partner Portal (`/restaurant/dashboard`):** 4-step Restaurant Onboarding Wizard, Multi-Restaurant branch switcher, live SSE order desk with Web Audio chime alerts, Rescue Pickup PIN verifier, `zodResolver` Menu & Modifier Builder (`MENU_UPDATE` approval workflow), Promotional Offers CRUD, Partner Review Replies, Financial Analytics (Gross Sales, Platform Commission, True Net Payout + CSV export), and Turkish-default Settings.
  - **Admin Command Center (`/admin/*`):** Server-enforced RBAC layout with Regional Jurisdiction Scope isolation, Recharts platform trends & regional breakdown, Restaurant approvals/suspension, Consolidated Change Requests side-by-side `DiffView`, searchable/paginated Users Directory (Ban/Unban + Role management), real Stripe Refunds, Marketing (Coupons + Offers), Regional Admins CRUD, Live Support Desk, and Immutable Audit Logs with CSV export.

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js 22+** and `npm`
- **PostgreSQL 16** (or Docker Desktop)

### Setup
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env

# 3. Start local PostgreSQL + Redis (optional via Docker)
docker compose up -d postgres redis

# 4. Generate Prisma Client, apply migrations, and seed sample Turkish accounts & restaurants
npx prisma generate
npx prisma migrate deploy
npm run db:seed

# 5. Start Next.js development server
npm run dev
```

Visit **http://localhost:3000** (health check at `GET /api/health`).

### Seeded Demo Accounts (`prisma/seed.ts`)
| Role | Email | Password | Portal |
|---|---|---|---|
| Customer | `ali@customer.com` (also `fatma@customer.com`, `zeynep@customer.com`) | `password123` | `/`, `/search`, `/rescue`, `/profile` |
| Partner | `partner1@replate.com` .. `partner7@replate.com` (`pending@replate.com`) | `password123` | `/restaurant/dashboard` |
| Courier | `courier1@replate.com` / `courier2@replate.com` | `password123` | `/courier` |
| Admin (Global) | `admin@replate.com` | `password123` | `/admin` |
| Admin (Regional) | `admin.karabuk@replate.com` / `admin.kastamonu@replate.com` | `password123` | `/admin` |

**Seeded Promo Coupons:** `WELCOME20`, `RESCUE50`, `KARABUK25`

---

## Verification & Automated Testing

```bash
# TypeScript strict check
npx tsc --noEmit

# Zero-warning ESLint check across entire repository
npm run lint -- --max-warnings=0

# Unit & API Integration suite (Vitest — 21 files, 92+ tests)
npm test

# End-to-End browser suite (Playwright — Desktop & Mobile Chromium)
npx playwright install chromium
npm run test:e2e

# Production standalone build
npm run build
```

---

## Production Deployment

### Option A: Vercel + Neon/Supabase PostgreSQL + Upstash Redis (Recommended)
1. Provision a PostgreSQL 16 database (Neon or Supabase) and run `npx prisma migrate deploy`.
2. Import this repository into Vercel and set all required environment variables from [`.env.example`](.env.example).
3. [`vercel.json`](vercel.json) automatically registers the 15-minute Cron Job hitting `/api/cron/rescue-lifecycle` (authenticated via `CRON_SECRET`).
4. Point your Stripe webhook endpoint to `https://<your-domain>/api/webhooks/stripe` listening for `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.canceled`, and `charge.refunded`.

### Option B: Self-Hosted Docker Compose
```bash
# Configure .env with a 32+ char AUTH_SECRET and PostgreSQL credentials
docker compose up -d --build

# Run Prisma migrations inside the stack
docker compose exec app npx prisma migrate deploy
```

---

## Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [REST & SSE API Reference](docs/API.md)
- [Database Entity-Relationship Diagram](docs/ER_DIAGRAM.md)
- [Project Roadmap & Delivery Status](docs/ROADMAP.md)
