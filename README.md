<div align="center">

<img src="public/logos/RePlate_logo.png" alt="RePlate Logo" width="90" />

# RePlate

**Food Ordering, Courier Delivery & Nightly Food Rescue Platform**

[![Live Demo](https://img.shields.io/badge/Live_Demo-replate.moha5o.me-16A34A?style=for-the-badge&logo=vercel&logoColor=white)](https://replate.moha5o.me)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Tests-223_Passing-16A34A?style=for-the-badge&logo=vitest&logoColor=white)](#quality-checks--tests)

---

A full-stack multi-region food ordering and surplus food rescue platform inspired by **Yemeksepeti**, **Trendyol Go**, and **Too Good To Go** — built with **four role-based portals**, real-time SSE tracking, Stripe + Cash checkout, and a 3-tier admin governance pyramid.

[Live Demo](https://replate.moha5o.me) · [Highlights](#highlights) · [Screenshots](#screenshots) · [Portals](#four-role-based-portals) · [Admin Pyramid](#3-tier-admin-pyramid) · [Quick Start](#quick-start) · [Demo Accounts](#seeded-demo-accounts) · [Docs](#documentation)

</div>

---

## Highlights

- **Global & Multi-Currency** — Works in any city or country (`TRY`, `TND`, `EUR`, `USD`, etc.) with customizable distance-based delivery zones.
- **Nightly Food Rescue** — Discounted surplus meals with mandatory 6-digit `RP-XXXXXX` PIN verification for both delivery and self-pickup.
- **Stripe + Cash Checkout** — Server-verified pricing, promo coupons, automatic refunds, and **Phone OTP verification** (Twilio SMS + built-in Demo SMS Mode).
- **Real-Time Updates** — Live order tracking, courier GPS updates, and kitchen order alerts powered by Server-Sent Events (SSE).
- **3-Tier Admin Governance** — Global Super Admin → Regional Admin → City Admin with strict area isolation, bidirectional support tickets, and `Ctrl+K` scoped search.
- **Full Light & Dark Mode** — Flash-free theme switcher across every customer, partner, courier, and admin page.
- **Production-Hardened** — Auth.js v5 JWT `tokenVersion` revocation, distributed rate limiting, forensic audit logs, and **223 passing automated tests**.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/customer-storefront.png" alt="Customer Storefront" />
      <br /><sub><b>Customer Storefront & Customizable Menu</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/nightly-rescue.png" alt="Nightly Food Rescue" />
      <br /><sub><b>Nightly Food Rescue Deals & CO₂ Impact</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/partner-portal.png" alt="Restaurant Partner Portal" />
      <br /><sub><b>Partner Kitchen Desk & Rescue PIN Verifier</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/courier-portal.png" alt="Courier Live Portal" />
      <br /><sub><b>Courier Live Delivery Queue & GPS Portal</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/admin-governance-dark.png" alt="Super Admin Governance Center (Dark Mode)" />
      <br /><sub><b>Global Super Admin Center (Dark Mode)</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/admin-search.png" alt="Scoped Admin Search & Forensics" />
      <br /><sub><b>Scoped Admin Search & Order Forensics</b></sub>
    </td>
  </tr>
</table>

---

## Four Role-Based Portals

| Portal | Routes | Key Capabilities |
| :--- | :--- | :--- |
| **Customer** | `/`, `/search`, `/rescue`, `/cart`, `/tracking/[id]`, `/profile` | City-matched discovery, menu modifiers, distance-based delivery fees, Phone OTP checkout, live SSE tracking, favorites, support tickets, and *Become a Courier* onboarding |
| **Restaurant Partner** | `/restaurant/dashboard` | Multi-branch switcher, auto/manual daily opening & *Close Early*, real-time kitchen desk, Rescue PIN verifier, approval-gated menu edits, offers, reviews, and payout CSV analytics |
| **Courier** | `/courier` | Admin-approved onboarding, atomic order claiming, pre-pickup release vs. post-pickup dispute reporting, Rescue PIN handoff, delivery history, and admin-approved city transfer / quit requests |
| **Admin Command Center** | `/admin/*` | 3-tier scoped governance, menu edit approve/revert, order interventions & Stripe refunds, regional delivery pricing, timed user bans, courier fleet & appeals, and paginated forensic logs |

---

## 3-Tier Admin Pyramid

```text
                    ┌───────────────────────────────────┐
                    │       Global Super Admin          │
                    │  Worldwide oversight • Admin CRUD │
                    │  All audit logs • Escalations     │
                    └─────────────────┬─────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │          Regional Admin           │
                    │  Full region • City Admin CRUD    │
                    │  Delivery zones • Direct store    │
                    └─────────────────┬─────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │            City Admin             │
                    │  1–3 cities • Approvals & reverts │
                    │  Orders/refunds • Couriers & help │
                    └───────────────────────────────────┘
```

- **Global (`GLOBAL`):** Oversees all regions, manages Regional/City Admins, inspects any log, and handles admin escalations.
- **Regional (`REGION`):** Runs a country/region, creates City Admins, configures regional delivery zones & currencies, and can directly create/edit restaurants.
- **City (`CITY`):** Handles daily operations in 1–3 cities — menu approvals/reverts, refunds, courier onboarding, bans, and local support tickets.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router + Turbopack), React 19, TypeScript 5, Tailwind CSS 4, Framer Motion, Recharts |
| **Backend & DB** | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), Auth.js v5 (`next-auth`), Server-Sent Events (SSE) |
| **Integrations** | Stripe SDK & Elements, UploadThing v7, Resend + React Email, Twilio SMS OTP (with Demo Mode), Redis 7 / Upstash, Mapbox GL |
| **Quality & CI** | Vitest 3 (`39` suites / `223` tests), Playwright E2E, ESLint 9 (`--max-warnings=0`), GitHub Actions |

---

## Quick Start

**Prerequisites:** Node.js 22+ and Docker (or any PostgreSQL 16 database).

```bash
# 1. Clone & install
git clone https://github.com/mohamed-alzarzour/RePlate.git
cd RePlate
npm install

# 2. Configure environment
cp .env.example .env
# Set AUTH_SECRET in .env (e.g. openssl rand -base64 32)

# 3. Start PostgreSQL 16 & Redis 7
docker compose up -d postgres redis

# 4. Migrate & seed demo data
npx prisma generate
npx prisma migrate deploy
npm run db:seed

# 5. Run locally
npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** (health check: `GET /api/health`).

> **Tip:** Make sure `POSTGRES_PASSWORD` in `.env` matches the password in `DATABASE_URL`.

---

## Seeded Demo Accounts

All demo accounts use password **`password123`** (includes Turkey `TRY` & Tunisia `TND` data + 24/7 open test restaurants). On `/login`, click the floating **Demo Accounts** button in the bottom-right corner for 1-click sign-in:

| Role | Email | Portal |
| :--- | :--- | :--- |
| **Global Super Admin** | `admin@replate.com` / `superadmin2@replate.com` | `/admin` |
| **Regional Admin** | `admin.karabuk@replate.com` (TR) · `admin.tunisia@replate.com` (TN) | `/admin` |
| **City Admin** | `admin.elif@replate.com` · `admin.kastamonu@replate.com` · `admin.bolu@replate.com` | `/admin` |
| **Restaurant Partner** | `partner1@replate.com` … `partner8@replate.com` (`pending@replate.com` pending) | `/restaurant/dashboard` |
| **Courier** | `courier1@replate.com` … `courier3@replate.com` (`suspended.courier@replate.com` suspended) | `/courier` |
| **Customer** | `ali@customer.com` · `fatma@customer.com` · `murat@customer.com` · `amira@customer.com` | `/` |
| **Timed-Banned User** | `banned@customer.com` | `/login` |

- **Promo Coupons:** `WELCOME20`, `RESCUE50`, `KARABUK25`, `TUNIS10`
- **Rescue PINs:** `RP-123456` (delivery) · `RP-654321` (pickup)

---

## Quality Checks & Tests

```bash
npx tsc --noEmit                      # TypeScript strict check
npm run lint -- --max-warnings=0      # ESLint zero-warning check
npm test                              # Vitest (39 suites, 223 tests)
npm run test:e2e                      # Playwright E2E
npm run build                         # Production build check
```

---

## Documentation

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture & request flow
- **[docs/API.md](docs/API.md)** — REST & SSE API reference
- **[docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md)** — Database schema & Entity-Relationship diagram
