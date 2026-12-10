# RePlate — Stage 2: Mass-Scale Technical Architecture Specification (1M–10M+ Users)

**Date:** 2026-12-11  
**Status:** Draft for User Review (Stage 2 of 2 — Pairs with Stage 1 Functional Spec `2026-12-10-publish-ready-functional-zero-dead-ends-design.md`)  
**Target Deployment Model:** Cloud-Agnostic Containers (`Docker` + Managed PostgreSQL with PgBouncer & Read Replicas + Managed Redis + Dedicated BullMQ Worker + Cloudflare Edge CDN/WAF)

---

## 1. Architecture Overview — From Single-Node to 10M+ Users

RePlate transitions from a single-instance monolithic process into a **stateless, horizontally scalable multi-tier container architecture** where **every** stateful concern (sessions, rate limits, real-time pub/sub, live courier coordinates, job queues, distributed cache) lives in **Redis** and **PostgreSQL (Primary + Read Replicas)** — never in Node.js heap memory.

```mermaid
flowchart TB
    Edge["Cloudflare CDN + WAF + DDoS Protection"]
    LB["L7 Load Balancer (Nginx / AWS ALB / Traefik)"]
    App1["Next.js App Replica 1..N (Stateless Standalone)"]
    Worker["BullMQ Background Workers 1..M (Emails, Push, Cron, Analytics)"]
    Redis["Managed Redis Cluster (Cache + Auth + RateLimit + Pub/Sub + GEO + BullMQ)"]
    PgBouncer["PgBouncer (Transaction Pooling)"]
    PgPrimary[("PostgreSQL Primary (Writes, Checkout, Payments)")]
    PgReplica[("PostgreSQL Read Replicas 1..K (Search, Feeds, Analytics, Logs)")]
    Storage["Object Storage + Image CDN (UploadThing / S3 / R2)"]

    Edge --> LB
    Edge --> Storage
    LB --> App1
    App1 --> Redis
    App1 --> PgBouncer
    PgBouncer -->|"Writes"| PgPrimary
    PgBouncer -->|"Reads"| PgReplica
    PgPrimary -.->|"Streaming Replication"| PgReplica
    Redis <-->|"Pub/Sub SSE + BullMQ Jobs"| Worker
    Worker --> PgBouncer
```

---

## 2. Core Scale Foundations Built Directly Into the Codebase NOW

### 2.1 Unified Redis Backbone (`src/lib/redis.ts` via `ioredis`)
Replace disconnected Upstash-only HTTP helpers and in-memory `Map` fallbacks with a single resilient `ioredis` client layer reading `REDIS_URL` (supporting local Docker Redis `redis://127.0.0.1:6379` AND managed TLS Redis `rediss://...`, while degrading gracefully to bounded in-memory fallbacks during Vitest unit tests or Redis outages):
- **Client Roles:**
  1. `redis` — shared command client (caching, auth cache, rate limiting, GEO, BullMQ producer).
  2. `redisSub` — dedicated subscriber connection for Redis Pub/Sub (required by Redis protocol).
- **Distributed Cache Helper (`src/lib/cache.ts`):**
  - `cacheGetOrSet<T>(key, ttlSeconds, loader)` with single-flight stampede protection (coalescing concurrent cache misses for the same hot restaurant/homepage key).
  - Key namespaces & explicit invalidation helpers: `cache:homepage`, `cache:restaurant:${slug}`, `cache:pricing:${region}:${city}`, `cache:unread:${userId}`.

### 2.2 Auth Session Validity Cache (Eliminates 98%+ of Auth DB Load)
- **Current Bottleneck:** `src/lib/auth.ts` queries `prisma.user.findUnique` on every authenticated JWT validation. At 100k concurrent users this generates 100k DB queries/sec.
- **Solution (`src/lib/auth-cache.ts`):**
  - Cache `{ role, isActive, tokenVersion, adminTier, adminScopeRegion, adminJurisdiction }` in Redis under `auth:user:${userId}` with **60-second TTL**.
  - On every security-critical mutation (ban/unban, role change, courier approve/suspend/reinstate, admin tier/city update, password change, self-delete), immediately call `invalidateUserAuthCache(userId)` (`DEL auth:user:${userId}`) so revocations take effect **within milliseconds** while steady-state requests hit Redis in `<1 ms`.

### 2.3 Multi-Instance Real-Time SSE Event Bus via Redis Pub/Sub
- **Current Bottleneck:** `src/lib/services/order-status.ts` uses an in-process `EventEmitter` (`maxListeners: 500`), breaking real-time kitchen & customer tracking across 2+ containers and capping listeners at 500.
- **Solution:**
  - Upgrade `emitOrderEvent()` to publish JSON payloads to Redis Pub/Sub channels `replate:order:${orderId}` and `replate:restaurant:${restaurantId}` (and user notification channel `replate:user:${userId}:notif`).
  - Each Next.js replica maintains ONE shared Redis Pub/Sub subscriber multiplexing incoming messages to local active SSE streams via a per-channel `Map<string, Set<Listener>>` (removing the `500` listener ceiling and enabling 10,000+ concurrent SSE streams per replica across N replicas).
  - Add SSE heartbeat frames (`: ping\n\n` every 25s) and clean client abort teardown so idle proxies never drop connections and no sockets leak.

### 2.4 High-Throughput Live Courier GPS via Redis GEO (`src/lib/courier-geo.ts`)
- **Current Bottleneck:** `POST /api/courier/location` executes a Postgres `UPSERT` every 5–10 seconds per courier. At 50,000 online couriers = 5,000–10,000 DB writes/sec causing extreme MVCC table bloat.
- **Solution:**
  - On `POST /api/courier/location`:
    1. Write coordinates into **Redis GEO**: `GEOADD courier:geo:${normalizeCity(city)} lng lat courierId` + `HSET courier:meta:${courierId}` (with `EXPIRE 120` seconds).
    2. Publish live location update to active order's Redis Pub/Sub channel (`courier_location`) so the customer's tracking map updates instantaneously.
    3. Throttle PostgreSQL `courierProfile.update` persistence to **at most once every 60 seconds** per courier (using a Redis `SET NX EX 60` throttle lock) or when availability/city changes — cutting Postgres GPS write load by **92%**.
  - Enables sub-millisecond nearest-courier queries (`GEOSEARCH ... BYRADIUS 5 km ASC`) for smart dispatch & City Admin fleet maps.

### 2.5 Distributed Rate Limiting (`src/lib/rate-limit.ts`)
- Upgrade `checkRateLimit()` to prioritize native `ioredis` atomic Lua script (`INCR` + `PEXPIRE` on first hit) when `REDIS_URL` is configured, falling back to Upstash REST when `UPSTASH_REDIS_REST_URL` is set, and bounded in-memory `Map` only for local tests without Redis.
- Tiered rate-limit policies by route sensitivity:
  - Auth (`/api/auth/*`, login, register, password reset): strict per-IP + per-email limits.
  - Checkout & Coupons (`/api/checkout`, `/api/coupons/validate`): per-user + per-IP burst protection.
  - Search & Public Read APIs: generous per-IP limits backed by Cloudflare edge caching.

### 2.6 PostgreSQL Performance Indexes, Read-Replica Routing & Cursor Pagination
1. **Primary + Read-Replica Client (`src/infrastructure/database/prisma/client.ts`):**
   - Export both `prisma` (`DATABASE_URL`, Primary for writes, transactions, checkout, auth mutations) and `prismaRead` (`DATABASE_READ_URL || DATABASE_URL`, Read Replica for search, homepage, restaurant listings, analytics, audit logs, admin directories, order history).
   - Tune pool settings via environment variables (`PG_POOL_MAX`, `PG_READ_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `statement_timeout = 15000` ms) compatible with PgBouncer transaction pooling (`?pgbouncer=true`).
2. **Database Migration for Scale Indexes & `pg_trgm` Extension:**
   - Enable PostgreSQL `pg_trgm` extension (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`).
   - Add GIN trigram indexes on `restaurants(name gin_trgm_ops)`, `restaurants(description gin_trgm_ops)`, `menu_items(name gin_trgm_ops)` — turning `ILIKE '%kebab%'` from O(N) full-table scan into `<10 ms` index lookup at 1M+ rows!
   - Add normalized city column (`cityNormalized`) + composite indexes across hot queries:
     - `restaurants(isActive, isApproved, cityNormalized, rating DESC)`
     - `restaurants(latitude, longitude)` (bounding-box pre-filter before exact Haversine!)
     - `orders(restaurantId, status, createdAt DESC)`
     - `orders(courierId, status, updatedAt DESC)`
     - `orders(customerId, createdAt DESC)`
     - `orders(status, paymentStatus, createdAt)` (15-min unpaid checkout reaper!)
     - `notifications(userId, isRead, createdAt DESC)`
     - `audit_logs(adminId, createdAt DESC)` and `audit_logs(targetType, createdAt DESC)`
     - `support_tickets(channel, region, status, updatedAt DESC)`
     - `courier_applications(status, city, updatedAt DESC)`
     - `nightly_rescue_items(status, listingStartTime, listingEndTime)`
     - `nightly_rescue_claims(status, orderId)`
3. **Search Provider Abstraction (`src/lib/search/search-provider.ts`):**
   - Clean `RestaurantSearchProvider` interface (`searchRestaurants(query)`).
   - Default implementation: `PostgresTrgmGeoSearchProvider` using bounding-box SQL coordinate pre-filter + `pg_trgm` index + Redis short-TTL result cache (handles 500k+ restaurants cleanly with zero extra infrastructure).
   - Plug-in ready for `MeilisearchSearchProvider` / `OpenSearchProvider` when catalog exceeds 500k+ restaurants or requires multi-language fuzzy synonyms.
4. **Cursor-Based Pagination:**
   - Support cursor pagination (`?cursor=<id>&limit=25`) alongside page metadata on high-growth directories (`audit_logs`, `orders`, `notifications`, `users`, `courier_applications`), avoiding slow `OFFSET 100000` scans.

### 2.7 Async Background Job Queue (`BullMQ` over Redis — `src/lib/queues/`)
Move all slow, retryable, and fan-out work off the synchronous HTTP request path into a dedicated worker entrypoint (`src/worker/index.ts`, runnable via `npm run worker` and as a `worker` service in `docker-compose.yml`, with inline fallback if `REDIS_URL` is absent in unit tests):
- **`email` Queue:** Order confirmations, email verifications, password resets, rescue PIN emails (3 retries, exponential backoff, Dead-Letter Queue).
- **`notification-fanout` Queue:** Batched in-app & FCM push fan-out (500 recipients per job) for Nightly Rescue activations and Global Platform Broadcasts — preventing HTTP/cron timeouts when a popular restaurant has 100k followers.
- **`lifecycle-cron` Queue (BullMQ Repeatable Jobs):**
  - Every 2 min: 15-min abandoned unpaid Stripe checkout reaper.
  - Every 5 min: Rescue activation, 30-min `RESCUE_EXPIRING` reminders, post-window `PICKUP` `NO_SHOW` sweep, stale pre-pickup courier assignment alert/watchdog.
  - Daily 04:00 Istanbul (single deduplicated job): Reset `MenuItem.soldCount`.
- **`analytics-rollup` Queue:** Periodic rollup of hourly/daily per-city & per-restaurant KPIs (`DailyCityMetric` / materialized views) so `/admin` and `/restaurant/analytics` return in `<20 ms` instead of aggregating millions of raw `orders`.

### 2.8 Eliminating Client Polling Storms, Media Optimization & Observability
1. **Push-First Notifications (`GET /api/notifications/stream`):**
   - Add a lightweight per-user SSE stream backed by Redis Pub/Sub (`replate:user:${userId}:notif`) + Redis-cached unread counter (`cache:unread:${userId}`) so `NotificationBell` stops polling PostgreSQL repeatedly; fall back to 60s visibility-aware polling only if SSE disconnects.
   - Add `document.visibilityState === 'visible'` pausing to `CourierPortalClient` polling + Redis Pub/Sub push when a new city order enters the queue.
2. **Image Optimization & CDN Delivery:**
   - Remove blanket `unoptimized` on `<Image>` components for trusted CDN domains (`utfs.io`, `*.ufs.sh`, `images.unsplash.com`, S3/Cloudflare R2) so Next.js/Cloudflare serves responsive WebP/AVIF thumbnails instead of multi-megabyte raw uploads.
   - Enforce strict upload size/dimension limits and immutable `Cache-Control: public, max-age=31536000, immutable` on static/uploaded assets.
3. **Structured Logging, Health Probes & Telemetry:**
   - Add structured JSON logger (`src/lib/logger.ts`) emitting `{ timestamp, level, requestId, route, userId, durationMs, error }` (never logging PII/secrets).
   - Upgrade `/api/health` into fast `/api/health` (liveness) and `/api/health?deep=1` (readiness verifying Primary DB, Read Replica, Redis ping, and BullMQ worker heartbeat).
   - Add optional OpenTelemetry (`@opentelemetry/*`) + Sentry DSN hooks via env vars so production traces, slow SQL queries, and frontend error boundaries report cleanly.

---

## 3. Cloud Scaling Blueprint (10K → 100K → 1M → 10M+ Users)

| Scale Tier | Active Users / Peak RPS | Compute & App Tier | Database Tier (PostgreSQL) | Redis & Real-Time Tier | Search & Media |
|---|---|---|---|---|---|
| **Launch (10K–100K users)** | ~50–300 RPS | 2× Next.js containers + 1× BullMQ Worker behind Cloudflare + L7 LB | 1× Managed Postgres (4 vCPU, 16 GB RAM) + PgBouncer (transaction pool) | 1× Managed Redis 7 (2 GB, AOF + replica) | Postgres `pg_trgm` + Bounding Box + UploadThing/Cloudflare CDN |
| **Growth (100K–1M users)** | ~300–3,000 RPS | 6–12× autoscaled Next.js replicas + 3–6× BullMQ Workers across 2–3 AZs | Primary (16 vCPU, 64 GB) + **2× Read Replicas** + PgBouncer + **Monthly Table Partitioning** (`orders`, `audit_logs`, `notifications`, `order_status_history`) | Managed Redis Sentinel / Cluster (16 GB; separate Cache/GEO vs. BullMQ instances) | Postgres Read Replicas + `pg_trgm` OR plug in **Meilisearch Cluster** via `RestaurantSearchProvider` |
| **Mass Scale (1M–10M+ users)** | ~3,000–30,000+ RPS | Multi-Region Kubernetes (EKS/GKE) with HPA (20–100+ pods per region) + Dedicated Stateless SSE/WebSocket Gateway Pods | **Regional PostgreSQL Clusters** (EU/Turkey/MENA/Americas data residency!) + Read Replicas + Citus/Hash Sharding by `region` + S3 Parquet Cold Archive (>12 months) | Multi-Region Redis Cluster + Dedicated Pub/Sub / Centrifugo Gateway | Dedicated OpenSearch / Meilisearch per Region + Cloudflare R2/S3 Multi-Region + Image Resizing at Edge |

### Database Partitioning & Lifecycle Strategy (1M+ Rows/Month)
- **Declarative Range Partitioning by `createdAt` (Monthly)** for append-heavy tables:
  - `orders`, `order_status_history`, `notifications`, `audit_logs`, `payments`
  - Active hot queries hit only the current/previous 1–2 monthly partitions (keeping B-Tree indexes resident in Postgres `shared_buffers` RAM!).
  - Partitions older than 12 months are `DETACH`ed, exported to encrypted S3 Parquet (for legal/financial compliance), and dropped with **zero `VACUUM` freeze or lock**.
- **Backup, DR & Zero-Downtime Migrations:**
  - Continuous WAL archiving + **Point-in-Time Recovery (PITR)** to 1-second granularity + automated daily cross-region snapshots.
  - All schema changes follow **Expand-and-Contract** zero-downtime migration rules (`CREATE INDEX CONCURRENTLY`, nullable column add → backfill → enforce constraint) so rolling deploys never lock production tables.
  - Automated CI/CD gate: `prisma validate` → `tsc --noEmit` → `vitest` → `eslint --max-warnings=0` → `next build` → Docker build & vulnerability scan → staging smoke tests → Canary/Rolling production deploy.

---

## 4. Proposed Technical Implementation Phases (Stage 2)

1. **Phase T1 — Unified Redis Backbone, Auth Cache & Distributed Rate Limiting:** Implement `src/lib/redis.ts` (`ioredis`), `src/lib/cache.ts`, `src/lib/auth-cache.ts` (with invalidation hooks across all user/role/ban/password mutations), and atomic Redis rate limiting in `src/lib/rate-limit.ts`.
2. **Phase T2 — Multi-Instance Redis Pub/Sub SSE & Redis GEO Courier Tracking:** Upgrade `order-status.ts` to Redis Pub/Sub, add `/api/notifications/stream` + Redis unread counters, move live courier GPS to Redis GEO (`src/lib/courier-geo.ts`) with 60s throttled Postgres snapshots, and eliminate client polling storms.
3. **Phase T3 — PostgreSQL Scale Indexes, Read-Replica Client, Search Provider & Cursor Pagination:** Prisma migration adding `pg_trgm` GIN + composite + bounding-box indexes + `cityNormalized`, export `prismaRead` in `prisma/client.ts`, implement `PostgresTrgmGeoSearchProvider`, and add cursor pagination to high-volume endpoints.
4. **Phase T4 — BullMQ Async Worker Queue, Docker Stack, Media & Observability:** Add `bullmq` queues (`email`, `notification-fanout`, `lifecycle-cron`, `analytics-rollup`), `src/worker/index.ts`, `worker` service in `docker-compose.yml`, structured JSON logging (`src/lib/logger.ts`), deep `/api/health?deep=1`, and CDN `<Image>` optimization.

---

*Once you approve this Stage 2 Technical Spec, we will generate the unified **Master Implementation Plan** (combining Stage 1 Functional Phases F1–F5 + Stage 2 Technical Phases T1–T4) ready for phased execution.*
