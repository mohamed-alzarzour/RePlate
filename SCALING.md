# RePlate Scaling Playbook — From 1 Server to 1,000,000+ Users

You don't need Kubernetes, sharded databases, or ten microservices on day one. RePlate is engineered so you can start simple on a single server, launch fast, and upgrade your infrastructure cleanly **one level at a time** as real traffic grows.

This guide breaks down the **four practical levels of scaling**—what runs at each stage, when to upgrade, and the exact files inside this codebase that change when you move up a level.

---

## Quick Overview of the 4 Scaling Levels

| Level | Typical Scale | Architecture | Database | Cache & Real-Time |
|---|---|---|---|---|
| **Level 1: Single Server** | 0 – 5,000 active users (~10–50 req/s) | 1 VPS running Docker Compose (Next.js + Postgres + Redis + Caddy) | Local Postgres container on same host | Local Redis + in-process SSE |
| **Level 2: Separate Database** | 5,000 – 50,000 active users (~50–300 req/s) | Dedicated App Server + Dedicated/Managed PostgreSQL Server | Managed Postgres + **PgBouncer** + `pg_trgm` indexes | Dedicated Redis + CDN for media |
| **Level 3: Load Balancer, Cache & Workers** | 50,000 – 250,000 active users (~300–3,000 req/s) | Cloudflare CDN + **L7 Load Balancer** → **N Stateless Next.js Servers** + **BullMQ Workers** | Primary Postgres + **Read Replicas** (`prismaRead`) | **Managed Redis** (Auth Cache, Pub/Sub SSE, Courier GEO, Rate Limits, BullMQ) |
| **Level 4: Million-User Scale** | 1,000,000+ active users (3,000–30,000+ req/s) | Multi-AZ / Multi-Region Kubernetes (HPA) + Dedicated Real-Time Gateway | **Monthly Partitioned** Regional Postgres Clusters + Cold S3 Archive | Multi-Region Redis Cluster + Dedicated Search Engine (Meilisearch / OpenSearch) |

---

## Level 1 — Single Server (Everything on One Machine)

```text
Internet ──▶ Caddy / Nginx (HTTPS) ──▶ Next.js Standalone (Node.js)
                                            │         │
                                            ▼         ▼
                                      PostgreSQL 16  Redis 7
                                    (all on 1 VPS via Docker Compose)
```

### How It Works
- One Linux VPS (e.g., 4 vCPU, 8 GB RAM, NVMe SSD) runs [`docker-compose.yml`](docker-compose.yml) with `app`, `postgres`, and `redis`, fronted by Caddy or Nginx for HTTPS.
- Because there is only one Next.js process, the built-in in-memory SSE `EventEmitter` (`src/lib/services/order-status.ts`) works out of the box—every customer tracking page and restaurant kitchen desk connects to the same Node.js instance.
- Total cost is typically **$15–$40/month**, and deployments take under 2 minutes.

### When You've Outgrown Level 1 (Upgrade Triggers)
Watch for these real signals during peak dinner/rescue hours (19:00–22:00):
- Server CPU stays above **70%** or RAM swap starts growing because PostgreSQL and Next.js are fighting for the same memory.
- Disk I/O spikes during heavy order bursts or daily `pg_dump` backups cause API latency to jump above `500 ms`.
- Restarting or rebuilding the website container briefly slows down database operations—or you need zero-downtime automated DB backups & failover.

---

## Level 2 — Separating the Database from the Website

```text
Internet ──▶ Caddy / Nginx ──▶ Web / App Server (Next.js)
                                      │
                           Private VPC Network
                                      │
                                      ▼
                            PgBouncer (Pooling)
                                      │
                                      ▼
                        Dedicated / Managed PostgreSQL 16
                        (Automated Backups + PITR + Indexes)
```

### What Changes
1. **Move PostgreSQL off the web server:** Provision a dedicated database server (or Managed PostgreSQL like AWS RDS, DigitalOcean Managed Postgres, Hetzner dedicated DB, Neon, or Supabase) in the **same datacenter/VPC** as your app server so network round-trips stay under `1–2 ms`.
   - In RePlate, this requires **zero code changes**—you simply update `DATABASE_URL` in `.env` to point at the database server's private IP/hostname.
2. **Put PgBouncer in Transaction Pooling Mode:**
   - PostgreSQL handles only a few hundred simultaneous direct connections cleanly. Putting **PgBouncer** in front of Postgres lets thousands of application requests share ~50–100 database connections smoothly.
   - Tune `pg.Pool` settings in [`src/infrastructure/database/prisma/client.ts`](src/infrastructure/database/prisma/client.ts) (`max`, `idleTimeoutMillis`, `statement_timeout`).
3. **Add High-Impact PostgreSQL Indexes:**
   - Enable `pg_trgm` (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`) and add GIN trigram indexes on `restaurants(name, description)` and `menu_items(name)` so search queries (`ILIKE '%kebab%'`) stay under `10 ms` even with hundreds of thousands of menu items.
   - Add composite indexes on hot operational paths:
     - `orders(restaurantId, status, createdAt DESC)`
     - `orders(courierId, status, updatedAt DESC)`
     - `orders(customerId, createdAt DESC)`
     - `audit_logs(adminId, createdAt DESC)` and `portal_activity_logs(restaurantId, createdAt DESC)`
     - `restaurants(isActive, isApproved, city, rating DESC)` and `(latitude, longitude)` bounding-box pre-filtering before Haversine distance calculations.
4. **Keep the App Server 100% Stateless:**
   - All user/restaurant/courier images stay in external object storage + CDN (UploadThing / S3 / Cloudflare R2)—never on the app server's local disk.
5. **Turn On Automated Backups & Point-in-Time Recovery (PITR):**
   - Continuous WAL archiving lets you restore the database to any exact second in case of human error or hardware failure.

### When You've Outgrown Level 2 (Upgrade Triggers)
- A single Next.js app server hits CPU/memory saturation during peak ordering hours, or you need **high availability** (if 1 web server goes down, traffic keeps flowing seamlessly).
- Read-heavy traffic (homepage browsing, restaurant search, admin analytics, audit log exports) starts slowing down checkout writes.
- Hundreds of couriers sending GPS updates every 8 seconds begin creating heavy write churn on PostgreSQL.

---

## Level 3 — Load Balancer, Caching, Real-Time Decoupling & Background Workers

```text
                       ┌────────────────────────────┐
                       │  Cloudflare CDN + WAF      │
                       └─────────────┬──────────────┘
                                     ▼
                       ┌────────────────────────────┐
                       │  L7 Load Balancer          │
                       │  (Nginx / AWS ALB / Traefik)│
                       └──────┬──────┬──────┬───────┘
                              ▼      ▼      ▼
                        ┌───────┐┌───────┐┌───────┐
                        │App #1 ││App #2 ││App #N │  (Stateless Next.js)
                        └───┬───┘└───┬───┘└───┬───┘
                            └────────┼────────┘
                 ┌───────────────────┼───────────────────┐
                 ▼                   ▼                   ▼
       ┌──────────────────┐ ┌────────────────┐ ┌───────────────────┐
       │  Managed Redis 7 │ │   PgBouncer    │ │  BullMQ Workers   │
       │ • Response Cache │ └───┬────────┬───┘ │ • Emails (Resend) │
       │ • Auth Cache     │     ▼        ▼     │ • Push / Fan-Out  │
       │ • Rate Limiting  │ [Primary] [Read    │ • Rescue Cron     │
       │ • Pub/Sub SSE    │  Writes   Replicas]│ • Daily Rollups   │
       │ • Courier GEO    │                    └───────────────────┘
       └──────────────────┘
```

This is the **most important architectural leap**. The moment you run **2 or more Next.js servers** behind a Load Balancer, anything stored in a single server's Node.js memory stops working across servers. Here is the exact checklist of upgrades in RePlate for Level 3:

### 1. Edge CDN + L7 Load Balancer
- Put **Cloudflare** in front for DDoS protection, WAF rules, and edge caching of static JS/CSS/images (`/_next/static/*`, uploaded restaurant images).
- Run **2 to 10 stateless Next.js containers** behind an L7 Load Balancer (AWS ALB, Hetzner LB, Nginx, or Traefik) checking `GET /api/health` every 15 seconds.

### 2. Move All Shared State & Hot Caching to Managed Redis (`ioredis`)
Upgrade Redis from an optional rate-limiter into the shared high-speed nervous system across all app instances:
- **Auth Session Validity Cache (`src/lib/auth.ts`):**
  - Currently every authenticated request checks `prisma.user.findUnique` to verify `isActive`, `role`, and `tokenVersion`.
  - Cache that tiny record in Redis under `auth:user:${userId}` with a **60-second TTL**, and call `DEL auth:user:${userId}` immediately whenever an admin bans a user, changes a role, suspends a courier, or a user changes their password. This eliminates **~98% of auth database queries** while keeping revocations instant.
- **Hot Page & Catalog Cache:**
  - Cache homepage feeds, approved restaurant menus, regional delivery pricing configs, and unread notification counters in Redis (`30s–300s` TTL) with single-flight stampede protection and targeted invalidation on menu/pricing updates.
- **Distributed Rate Limiting (`src/lib/rate-limit.ts`):**
  - Run an atomic Redis Lua sliding-window counter shared by all app replicas so attackers cannot bypass rate limits by hitting different servers.

### 3. Multi-Server Real-Time SSE via Redis Pub/Sub (`src/lib/services/order-status.ts`)
- Today, `emitOrderEvent()` uses an in-process `EventEmitter`. With 3 app servers, Server A might receive a courier's pickup update while the customer's SSE stream is connected to Server B.
- **Upgrade:** Publish every event to Redis Pub/Sub (`replate:order:${orderId}`, `replate:restaurant:${restaurantId}`, `replate:user:${userId}:notif`). Every Next.js replica subscribes via one shared Redis subscriber connection and forwards matching events to its local open SSE streams, with 25-second `: ping` keepalives so load balancers never drop idle streams.

### 4. High-Throughput Courier GPS via Redis GEO (`src/app/api/courier/location/route.ts`)
- At 10,000+ active couriers sending GPS coordinates every 8 seconds, writing directly to PostgreSQL creates **1,250+ UPDATEs/second** and heavy table bloat.
- **Upgrade:**
  1. Write live coordinates to **Redis GEO** (`GEOADD courier:geo:${city} lng lat courierId`) with a 120s TTL.
  2. Broadcast the coordinate instantaneously to the active order's Redis Pub/Sub channel so the customer's map moves smoothly.
  3. Persist a snapshot to PostgreSQL `courier_profiles` at most **once every 60 seconds** per courier (using a `SET NX EX 60` Redis throttle key). That cuts Postgres GPS write traffic by **~90%** and unlocks sub-millisecond nearest-courier dispatch (`GEOSEARCH ... BYRADIUS 5 km`).

### 5. PostgreSQL Read Replicas (`src/infrastructure/database/prisma/client.ts`)
- Add 1–2 streaming Read Replicas alongside your Primary PostgreSQL instance.
- Export both `prisma` (`DATABASE_URL` — Primary for checkout, payments, stock decrements, auth mutations) and `prismaRead` (`DATABASE_READ_URL` — Read Replicas for search, homepage, restaurant listings, analytics, order history, and audit log queries).

### 6. Dedicated Background Worker Queue (`BullMQ` over Redis)
Move slow or fan-out work off HTTP request handlers into separate worker containers (`npm run worker`):
- **Email Queue:** order confirmations, verification links, password resets (with automatic exponential retries + dead-letter queue).
- **Notification Fan-Out Queue:** chunked batches of 500 recipients for Nightly Rescue launch alerts and admin platform broadcasts so a restaurant with 50,000 followers never times out a cron job.
- **Lifecycle Cron Queue:** deduplicated repeatable jobs for 15-min unpaid checkout cleanup, Nightly Rescue window transitions, `NO_SHOW` sweeps, and daily `soldCount` resets.
- **Analytics Rollups:** pre-aggregate hourly/daily city & restaurant KPIs so `/admin` and `/restaurant/dashboard` analytics load in `<20 ms` regardless of how many million historical orders exist.

---

## Level 4 — Scaling to 1,000,000+ Users (Enterprise / Multi-Region Scale)

Once you pass hundreds of thousands of daily active users and tens of millions of historical orders, four final upgrades take RePlate smoothly past **1,000,000 to 10,000,000+ users**:

### 1. Monthly PostgreSQL Table Partitioning + Cold Archiving
Append-heavy tables (`orders`, `order_status_history`, `audit_logs`, `portal_activity_logs`, `notifications`, `payments`) grow by millions of rows per month.
- Partition them by month (`PARTITION BY RANGE (created_at)`). Active queries only touch the current and previous 1–2 partitions, keeping hot B-Tree indexes comfortably inside PostgreSQL RAM (`shared_buffers`).
- Every month, detach partitions older than 12 months, export them as encrypted Parquet files to S3 / Cloudflare R2 for compliance, and drop the old partition with **zero table lock or `VACUUM` overhead**.
- Switch deep directory pagination on high-volume tables from `OFFSET` to **keyset / cursor pagination** (`?cursor=<id>&limit=20`), keeping page 500 as fast as page 1.

### 2. Dedicated Full-Text & Geo Search Engine
When the platform passes ~500,000 restaurants/menu items or needs typo-tolerant multi-language search (Turkish, Arabic, French, English synonyms):
- Extract search behind a clean `RestaurantSearchProvider` interface and plug in **Meilisearch** or **OpenSearch**, updated asynchronously by your BullMQ worker whenever a restaurant or menu item is approved/edited.

### 3. Regional Clusters & Data Residency (Matching RePlate's Admin Pyramid)
Because RePlate is already cleanly organized into independent **Regions** (`Global Super Admin → Regional Admin → City Admin`), scaling internationally is straightforward:
- Deploy independent regional stacks (e.g., **Europe/Turkey `eu-central`**, **MENA `me-south`**, **Americas `us-east`**), each with its own Regional PostgreSQL Cluster, Redis Cluster, and Kubernetes cluster.
- Customers, restaurants, and couriers in Turkey talk only to `eu-central` (`<30 ms` latency), while Global Super Admins aggregate read-only rollups across regions.

### 4. Container Autoscaling, Dedicated Real-Time Gateway & Observability
- **Kubernetes (EKS / GKE) with Horizontal Pod Autoscaling (HPA):** automatically scales Next.js pods from e.g. 6 pods at 4:00 AM up to 60+ pods during Friday dinner peak (19:00–22:00) based on CPU & RPS.
- **Dedicated Real-Time Gateway (Centrifugo / WebSocket tier):** offloads 100,000+ concurrent live tracking connections from Next.js pods onto a Go-based gateway fed by Redis/NATS.
- **Zero-Downtime Migrations (Expand & Contract):** never run locking `ALTER TABLE` statements directly—add nullable columns first, deploy code that writes both, backfill in batches, then switch reads and drop the old column.
- **Production Observability:** structured JSON logging with request IDs, OpenTelemetry distributed tracing (tracking slow SQL & Stripe calls), Sentry error monitoring, and a deep readiness endpoint (`/api/health?deep=1`) verifying Primary DB, Read Replica, Redis, and Worker heartbeats.

---

## Summary: When Should You Upgrade?

Don't pay for Level 3 or Level 4 infrastructure before you need it:
1. **Launch on Level 1** (Vercel + Neon or 1 Docker VPS) and focus on getting real restaurants, couriers, and orders flowing.
2. **Move to Level 2** once you have steady daily orders—separate the database, add PgBouncer, enable PITR backups, and add `pg_trgm` + composite indexes.
3. **Move to Level 3** when one app server approaches peak capacity—add a Load Balancer + multiple stateless app containers + Redis (Auth Cache, Pub/Sub SSE, Courier GEO) + Read Replicas + BullMQ workers.
4. **Move to Level 4** as you expand across countries toward 1M+ users—add monthly table partitioning, cursor pagination, Meilisearch/OpenSearch, and regional clusters.
