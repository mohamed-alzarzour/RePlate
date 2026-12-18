# RePlate — Food Ordering & Nightly Food Rescue Platform

RePlate is a full-stack food ordering, courier delivery, and surplus food rescue platform inspired by apps like Yemeksepeti, Trendyol Go, and Too Good To Go. Customers can order regular meals from restaurants in their city or rescue discounted surplus food during nightly rescue windows, while restaurants, couriers, and a three-tier operations team manage everything from dedicated portals.

The platform is designed to work in **any city or country** (with multi-currency support, customizable distance-based delivery pricing, and region-independent administration) and ships with full light & dark mode, real-time order updates over Server-Sent Events (SSE), Stripe + Cash on Delivery checkout, and forensic activity logging.

---

## How the Platform Works

RePlate is built around **four role-based portals**, each isolated by server-enforced authentication and permissions:

### 1. Customer Experience (`/`, `/search`, `/restaurants/[id]`, `/rescue`, `/cart`, `/tracking/[orderId]`, `/profile`)

- **City-Matched Ordering:** Customers browse and order from restaurants serving their selected city, with search, cuisine/rating/price filters, and distance-aware sorting.
- **Customizable Menus & Cart:** Items support required/optional modifier groups (sauces, sides, portion sizes) and special notes. Delivery fees are calculated automatically from the distance between the restaurant and the customer's delivery address based on regional distance zones.
- **Nightly Food Rescue (`/rescue`):** Restaurants list surplus meals at steep discounts during evening rescue hours. Both **Courier Delivery** and **Self-Pickup** rescue orders generate a 6-digit handoff PIN (`RP-XXXXXX`) that must be verified before completion—no accidental or unverified handoffs.
- **Checkout, Phone OTP & Live Tracking:** Newly registered customers verify their phone number via 6-digit SMS OTP before placing an order (uses Twilio in production, or **Demo SMS Mode** displaying the code on-screen when Twilio keys are unset). Supports Stripe card payments (with webhook reconciliation & automatic refunds) and Cash on Delivery/Pickup, promo coupons, and courier tips. Once placed, `/tracking/[orderId]` streams real-time order status and live courier GPS location via SSE.
- **Profile & Support (`/profile`):** Manage saved addresses, favorites, order history (including self-cancellation before prep and 1-click reorder), food-waste/CO₂ savings impact, support tickets (routed directly to local area admins), and the **Become a Courier** application portal.

### 2. Restaurant Partner Portal (`/restaurant/dashboard`)

- **Multi-Branch Management:** Restaurant owners can onboard new branches and switch between them from a single dashboard.
- **Store Hours, Daily Opening Mode & Early Close:** Owners choose between **Automatic Daily Schedule** (opens/closes automatically by operating hours) or **Manual Daily Open** (requires pressing _Reopen Store Now_ each day), and can trigger an **Early Close** at any time to stop accepting new orders immediately.
- **Live Kitchen Order Desk:** Receives incoming orders in real time over SSE with audio alerts, status transitions (`PENDING → CONFIRMED → PREPARING → READY_FOR_PICKUP / DELIVERED`), and an inline **Nightly Rescue Pickup PIN Verifier** (with documented manual counter override when a customer's phone dies).
- **Menu, Modifiers, Offers & Rescue Inventory:** Adding or editing approved menu items and core restaurant details goes through an Admin Approval workflow (`ModificationRequest`) so customers always see verified listings, while daily stock availability, rescue listings, promotional offers, kitchen tasks, and customer review replies update immediately.
- **Analytics & Payouts:** Tracks gross sales, platform commission, card vs. cash settlement, completed vs. cancelled orders, rescue sell-through, and CSV export.

### 3. Courier Portal (`/courier`)

- **Customer-to-Courier Onboarding (`/profile/become-courier`):** Any customer can apply to deliver in a chosen city by submitting their phone, vehicle type, license plate, and ID/license documents. Applications route strictly to that area's City/Regional Admins, who can message the applicant inside the thread before approving, requesting more info, or rejecting.
- **Live Deliveries & Safe Cancellation Rules:** Couriers go online/offline, broadcast live GPS coordinates, and claim ready orders atomically (preventing double-assignment races).
  - _Before pickup:_ If a courier changes their mind, they **Release** the order back into the queue for other couriers rather than cancelling the customer's food.
  - _After pickup:_ If an emergency or unreachable customer prevents delivery, reporting a failed delivery flags the order for **City Admin Dispute Review** immediately.
  - _Nightly Rescue Deliveries:_ Completing a rescue delivery requires entering the customer's 6-digit `RP-XXXXXX` PIN.
- **Delivery History & Area Governance:** Dedicated **Delivery History** tab (delivered vs. not delivered, earnings & tips) plus a **Settings & Requests** tab where couriers update vehicle/plate/GPS. A courier's operating city is locked—moving to another city or quitting the fleet submits a formal **Area Transfer** or **Quit Courier** request for admin approval. Suspended couriers automatically revert to standard customer accounts and see their suspension reason + appeal chat in _Become a Courier_.

### 4. The 3-Tier Admin Governance Pyramid (`/admin/*`)

Instead of giving every administrator unrestricted access to the entire platform, RePlate organizes operations into a strict **three-tier pyramid** so every issue has a clear owner and zero dead ends:

```text
                    ┌───────────────────────────────────┐
                    │       Global Super Admin          │
                    │  • Worldwide read-only oversight  │
                    │  • Creates/edits/revokes admins   │
                    │  • Views all admin audit logs     │
                    │  • Escalation support for admins  │
                    └─────────────────┬─────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │          Regional Admin           │
                    │  • Oversees an entire region      │
                    │  • Manages City Admins in region  │
                    │  • Sets regional delivery pricing │
                    │  • Direct restaurant create/edit  │
                    │  • Views own + City Admins' logs  │
                    └─────────────────┬─────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │            City Admin             │
                    │  • Owns 1–3 assigned cities       │
                    │  • Approves/reverts menu & edits  │
                    │  • Order interventions & refunds  │
                    │  • Courier onboarding & requests  │
                    │  • User bans & local support desk │
                    └───────────────────────────────────┘
```

- **Global Super Admin (`GLOBAL`):** Oversees platform health across all regions without cluttering day-to-day local queues. Creates and manages Regional and City Admins (tracking employee number, job title, phone, email, and assigned region/cities), inspects any admin's audit trail, responds to internal escalations from specific Regional/City Admins, and searches anything across the entire platform.
- **Regional Admin (`REGION`):** Runs a full country/region (and can optionally cover direct cities too). Can create and supervise City Admins in their region, directly add or edit restaurants, manage customizable distance-based delivery pricing zones & regional currencies, communicate via internal tickets with City Admins beneath them or escalate to a specific Super Admin above them, and inspect both their own logs and their City Admins' logs.
- **City Admin (`CITY`):** Owns day-to-day operations in 1–3 cities—approving, requesting changes on, or reverting restaurant/menu edits; unassigning/reassigning couriers; issuing full or partial Stripe refunds; reactivating accidentally cancelled orders; resolving delivery disputes; issuing timed or permanent user bans (with visible ban reasons and auto-expiry); onboarding/suspending couriers and approving city-transfer/quit requests; and answering local support tickets.
- **Unified Scoped Search & Forensics (`Ctrl+K` in the Admin Top Bar → `/admin/search`):**
  - Every admin can search within their exact scope (Global = platform-wide, Regional = region-wide, City = city-wide).
  - Searching an **Order #** automatically displays the order (including **who cancelled it, how, and why** if cancelled) together with its connected **Customer**, **Restaurant**, and **Courier**.
  - **Admin Audit Logs**, **Courier Activity Logs**, and **Restaurant Partner Logs** are strictly admin-only and share a consistent **20-entries-per-page** + **Day-by-Day History Strip** + **Date/Week/Range & Keyword Search** viewer.

---

## Tech Stack

| Layer                | Technology                                                                                         |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| Framework & Runtime  | Next.js 16 (App Router + Turbopack), React 19, TypeScript 5, Node.js 22+                           |
| Styling & UI         | Tailwind CSS 4 (full light & dark mode), Framer Motion, Lucide Icons, Recharts                     |
| Database & ORM       | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`)                                                     |
| Authentication       | Auth.js v5 (`next-auth`), JWT sessions with `tokenVersion` revocation, `bcryptjs`                  |
| Payments             | Stripe SDK + Stripe Elements + verified webhook handling                                           |
| Real-Time & Maps     | Server-Sent Events (SSE), Mapbox GL (with built-in fallback map)                                   |
| Media, Email, SMS & Cache | UploadThing v7, Resend + React Email, Twilio SMS OTP (with Demo Mode), Redis 7 / Upstash Redis     |
| Testing & CI         | Vitest 3 (39 test files, 223 tests), Playwright E2E, ESLint 9 (`--max-warnings=0`), GitHub Actions |

---

## Local Development Setup

### Prerequisites

- **Node.js 22+** and `npm`
- **Docker** (for PostgreSQL 16 & Redis 7) — or a local/hosted PostgreSQL 16 database

### Step-by-Step Quick Start

```bash
# Clone the repository
git clone https://github.com/mohamed-alzarzour/RePlate.git
cd RePlate

# Install dependencies
npm install


cp .env.example .env
# Edit .env and set AUTH_SECRET to any 32+ character random string:
# openssl rand -base64 32


docker compose up -d postgres redis


npx prisma generate
npx prisma migrate deploy
npm run db:seed


npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** (health endpoint: `GET /api/health`).

> **Note on `.env` credentials:** Make sure `POSTGRES_PASSWORD` in `.env` matches the password inside `DATABASE_URL`. If you previously created a Docker Postgres volume with a different password, reset it with `docker compose down -v && docker compose up -d postgres redis`.

---

## Seeded Demo Accounts

Running `npm run db:seed` populates a full multi-region dataset (Turkey in `TRY` and Tunisia in `TND`, including 24/7 open test restaurants so you can place orders at any hour of the day or night). Every demo account uses the password **`password123`**:

| Role / Tier                  | Email                                                                                                       | Scope / Notes                                                    | Portal                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------- |
| **Global Super Admin**       | `admin@replate.com`                                                                                         | Global oversight (`ADM-2026-001`)                                | `/admin`                              |
| **Global Super Admin #2**    | `superadmin2@replate.com`                                                                                   | Second global admin for escalation testing                       | `/admin`                              |
| **Regional Admin (Turkey)**  | `admin.karabuk@replate.com`                                                                                 | Turkey region + Karabük direct                                   | `/admin`                              |
| **Regional Admin (Tunisia)** | `admin.tunisia@replate.com`                                                                                 | Tunisia region (`TND`)                                           | `/admin`                              |
| **City Admin**               | `admin.elif@replate.com`                                                                                    | Karabük city operations                                          | `/admin`                              |
| **City Admin**               | `admin.kastamonu@replate.com`                                                                               | Kastamonu city operations                                        | `/admin`                              |
| **City Admin**               | `admin.bolu@replate.com`                                                                                    | Bolu city operations                                             | `/admin`                              |
| **Restaurant Partners**      | `partner1@replate.com` … `partner8@replate.com`                                                             | Approved restaurants (`pending@replate.com` is pending approval) | `/restaurant/dashboard`               |
| **Active Couriers**          | `courier1@replate.com`, `courier2@replate.com`, `courier3@replate.com`                                      | Karabük, Kastamonu, Bolu                                         | `/courier`                            |
| **Suspended Courier**        | `suspended.courier@replate.com`                                                                             | Reverted to customer; shows suspension appeal chat               | `/profile/become-courier`             |
| **Customers**                | `ali@customer.com`, `fatma@customer.com`, `zeynep@customer.com`, `murat@customer.com`, `amira@customer.com` | Karabük, Kastamonu, Bolu, Tunis                                  | `/`, `/search`, `/rescue`, `/profile` |
| **Timed-Banned Customer**    | `banned@customer.com`                                                                                       | Demonstrates timed ban & admin ban record                        | `/login`                              |

- **Promo Coupons:** `WELCOME20`, `RESCUE50`, `KARABUK25`, `TUNIS10`
- **Ready-to-Test Rescue PINs:** `RP-123456` (courier delivery PIN on Order #2) and `RP-654321` (counter pickup PIN on Order #3)

---

## Quality Checks & Automated Tests

```bash
# TypeScript strict check
npx tsc --noEmit

# ESLint zero-warning check
npm run lint -- --max-warnings=0

# Unit & API integration tests
npm test

# Playwright
npx playwright install chromium
npm run test:e2e

# build check
npm run build
```

---

## Technical Documentation

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — System architecture and request flow.
- **[docs/API.md](docs/API.md)** — REST & SSE API endpoint reference.
- **[docs/ER_DIAGRAM.md](docs/ER_DIAGRAM.md)** — Database schema & Entity-Relationship diagram.
