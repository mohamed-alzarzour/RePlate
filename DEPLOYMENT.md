# Deploying RePlate Live (Demo & Full Production Guide)

This guide explains how to take RePlate from your local computer to a live URL on the internet. It covers two real-world paths:

1. **Path A — Live Demo Setup (~15 minutes, Free / Low Cost):** Best for portfolios, internships, client demos, and testing every portal live online using Vercel + managed PostgreSQL (Neon or Supabase) + Upstash Redis.
2. **Path B — Full Production Launch (Real Users & Payments):** Either on managed cloud (Vercel + Neon/Supabase) or self-hosted on your own Linux VPS using Docker Compose + automatic HTTPS.

---

## Before You Deploy: Environment Variables Checklist

Generate two strong random secrets on your machine first:

```bash
# Generate AUTH_SECRET (32+ bytes)
openssl rand -base64 32

# Generate CRON_SECRET
openssl rand -hex 24
```

| Variable | Required? | Purpose |
|---|---|---|
| `DATABASE_URL` | **Required** | PostgreSQL 16 connection string (append `?sslmode=require` on Neon/Supabase/RDS) |
| `AUTH_SECRET` | **Required** | Auth.js v5 JWT signing key (`32+` random chars) |
| `AUTH_URL` | **Required** | Exact live URL, e.g. `https://replate-demo.vercel.app` or `https://replate.yourdomain.com` |
| `AUTH_TRUST_HOST` | **Required** | Set to `"true"` behind Vercel, Nginx, Caddy, or Cloudflare |
| `NEXT_PUBLIC_APP_URL` | **Required** | Same live URL as `AUTH_URL` (used for canonical URLs & email links) |
| `CRON_SECRET` | **Recommended** | Protects `/api/cron/rescue-lifecycle` so only your scheduler can trigger it |
| `STRIPE_SECRET_KEY` | Optional (Card Pay) | `sk_test_...` for Demo, `sk_live_...` for Production (Cash on Delivery works even without Stripe) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Optional (Card Pay) | `pk_test_...` for Demo, `pk_live_...` for Production |
| `STRIPE_WEBHOOK_SECRET` | Optional (Card Pay) | `whsec_...` from Stripe Webhooks dashboard |
| `UPLOADTHING_TOKEN` | Optional (Uploads) | UploadThing v7 token for restaurant banners, menu photos, avatars & courier ID uploads |
| `RESEND_API_KEY` | Optional (Emails) | Resend API key for verification, password reset & order confirmation emails |
| `RESEND_FROM_EMAIL` | Optional (Emails) | e.g. `RePlate <noreply@yourdomain.com>` (or `RePlate <onboarding@resend.dev>` for demo) |
| `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` | Optional (Rate Limit) | Distributed Redis rate limiting across serverless instances (falls back cleanly in memory if unset) |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Optional (Maps) | Mapbox GL live map token (RePlate renders a clean built-in fallback map if unset) |

---

## Path A — Publish a Full Working Live Demo (Vercel + Neon PostgreSQL)

This is the fastest way to put RePlate online with zero server maintenance so anyone (professors, recruiters, or testers) can log in and test every role immediately.

### Step 1: Push Your Code to GitHub
If you haven't pushed your latest commits yet:

```bash
git push origin main
```

### Step 2: Create a Free PostgreSQL 16 Database (Neon or Supabase)
1. Sign in to **[Neon.tech](https://neon.tech)** (or **[Supabase](https://supabase.com)**) and create a new PostgreSQL 16 project (pick the region closest to your users, e.g., **Frankfurt `eu-central-1`**).
2. Copy the **Pooled connection string** (`DATABASE_URL`), making sure it ends with `?sslmode=require`.
   - *Note:* If using Supabase transaction pooler (port `6543`), append `&pgbouncer=true` for runtime and use the direct connection string (port `5432`) when running `prisma migrate deploy`.

### Step 3: Push Schema Migrations & Seed Demo Data to the Live Database
Run these commands from your local terminal pointed at your new cloud database (do **not** overwrite your local `.env`—pass `DATABASE_URL` inline):

```bash
DATABASE_URL="postgresql://USER:PASS@HOST/DB?sslmode=require" npx prisma migrate deploy
DATABASE_URL="postgresql://USER:PASS@HOST/DB?sslmode=require" npm run db:seed
```

That creates all tables and loads the complete 24/7 demo dataset (Super Admin, Regional Admins, City Admins, 8 Restaurants, Active & Suspended Couriers, Customers, Rescue Deals, PINs `RP-123456` / `RP-654321`, and coupons).

### Step 4: (Optional) Enable Free Add-On Services for Full Demo Features
- **Images (UploadThing):** Create a free app at **[uploadthing.com](https://uploadthing.com)** and copy `UPLOADTHING_TOKEN`.
- **Rate Limiting (Upstash):** Create a free Redis database at **[upstash.com](https://upstash.com)** and copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
- **Test Card Payments (Stripe):** Enable Test Mode in **[dashboard.stripe.com](https://dashboard.stripe.com)** and copy `STRIPE_SECRET_KEY` (`sk_test_...`) and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`).
- **Emails (Resend):** Create a free key at **[resend.com](https://resend.com)** (`RESEND_API_KEY`).

### Step 5: Deploy on Vercel
1. Go to **[vercel.com/new](https://vercel.com/new)** and import your `RePlate` GitHub repository.
2. Keep the default Next.js build settings (`next build`).
   - Make sure the build command generates Prisma Client first: set **Build Command** to `npx prisma generate && npm run build`.
3. Add the environment variables from the checklist above.
   - For the very first deploy, set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to your expected `https://<project-name>.vercel.app` URL (or update them right after Vercel assigns the URL and click **Redeploy**).
4. Click **Deploy**.

### Step 6: Wire Stripe Test Webhook & Verify the Live Demo
1. Once live, open `https://<your-domain>/api/health` — it should return `200 OK` with `"database": "connected"`.
2. If using Stripe Test Mode, open Stripe Dashboard → **Developers → Webhooks → Add endpoint**:
   - **Endpoint URL:** `https://<your-domain>/api/webhooks/stripe`
   - **Events to listen to:**
     - `payment_intent.succeeded`
     - `payment_intent.payment_failed`
     - `payment_intent.canceled`
     - `charge.refunded`
   - Copy the generated Signing Secret (`whsec_...`) into Vercel as `STRIPE_WEBHOOK_SECRET` and redeploy.
3. **Nightly Rescue Cron Job:** [`vercel.json`](vercel.json) configures Vercel Cron to hit `/api/cron/rescue-lifecycle` every 15 minutes (`*/15 * * * *`) using `Authorization: Bearer <CRON_SECRET>`.
   - *Tip for Vercel Free (Hobby) plan:* Vercel Hobby only allows daily crons. If Vercel rejects the 15-minute schedule on Hobby, either remove the `crons` block from `vercel.json` or use a free external scheduler like **[cron-job.org](https://cron-job.org)** to `GET https://<your-domain>/api/cron/rescue-lifecycle` every 15 minutes with header `Authorization: Bearer <YOUR_CRON_SECRET>`.

### Step 7: Smoke-Test Your Live Demo
Log in on your live URL with the seeded accounts (password `password123`):
- Customer: `ali@customer.com` → place a test order or rescue claim
- Restaurant Partner: `partner1@replate.com` → accept order, test Early Close & Rescue PIN `RP-654321`
- Courier: `courier1@replate.com` → test live delivery & PIN `RP-123456`
- City Admin: `admin.elif@replate.com` → inspect orders, partner/courier logs & local search
- Regional Admin: `admin.karabuk@replate.com` → test delivery pricing & region search
- Global Super Admin: `admin@replate.com` → test top-bar global search & admin management

---

## Path B — Full Real-World Production Deployment

When moving from a demo to real paying customers, complete **two critical things** regardless of hosting provider:

1. **Do NOT run `npm run db:seed` on your production database.** Instead, run only `npx prisma migrate deploy`, register your owner account normally (or promote a single real admin in Prisma Studio with a strong password), and create your real Regional/City Admins from `/admin/users/admins`.
2. **Switch all third-party keys to Live Mode:**
   - Stripe: `sk_live_...`, `pk_live_...`, and a live webhook secret (`whsec_...`).
   - Resend: verify your real sending domain (DNS SPF, DKIM, DMARC records) and set `RESEND_FROM_EMAIL="RePlate <noreply@yourdomain.com>"`.
   - Custom Domain: point your DNS (`A` / `CNAME`) to your deployment and set `AUTH_URL` and `NEXT_PUBLIC_APP_URL` to `https://yourdomain.com`.

### Option B1: Managed Production (Vercel Pro + Neon/Supabase/AWS RDS)
Follow Path A with:
- A paid PostgreSQL tier with **automated daily backups & Point-in-Time Recovery (PITR)** enabled.
- Vercel Pro (supports 15-minute native cron jobs and longer SSE durations).
- Upstash Redis (standard tier) for distributed rate limiting.

### Option B2: Self-Hosted Production on a Linux VPS (Docker Compose + Caddy HTTPS)
If you want full control on a single server (Hetzner, DigitalOcean, AWS EC2, or Linode — Ubuntu 24.04 LTS, 2–4 vCPU, 4–8 GB RAM):

#### 1. Prepare the Server & Clone the Repo
```bash
sudo apt update && sudo apt install -y git curl ca-certificates
# Install Docker Engine + Compose plugin (official script)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
newgrp docker

git clone https://github.com/mohamed-alzarzour/RePlate.git /opt/replate
cd /opt/replate
```

#### 2. Configure Production `.env`
```bash
cp .env.example .env
nano .env
```
Set strong unique values for `POSTGRES_PASSWORD`, `AUTH_SECRET`, `CRON_SECRET`, `AUTH_URL=https://yourdomain.com`, `NEXT_PUBLIC_APP_URL=https://yourdomain.com`, and your live Stripe / UploadThing / Resend keys.

#### 3. Build & Start the Stack
```bash
docker compose up -d --build

# Run database migrations inside the running stack
docker compose exec app npx prisma migrate deploy

# Verify health
curl -f http://127.0.0.1:3000/api/health
```

#### 4. Put Automatic HTTPS in Front with Caddy (SSE-Safe!)
Install Caddy (`sudo apt install -y caddy`) and edit `/etc/caddy/Caddyfile`:

```caddyfile
yourdomain.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000 {
        # Important: flush Server-Sent Events (SSE) immediately without buffering
        flush_interval -1
    }
}
```

Reload Caddy (`sudo systemctl reload caddy`). Caddy provisions and renews Let's Encrypt HTTPS certificates automatically.

> **Using Nginx instead of Caddy?** Add `proxy_buffering off; proxy_cache off; proxy_read_timeout 3600s; proxy_http_version 1.1; proxy_set_header Connection "";` to your `/api/` location block so live SSE order tracking streams don't buffer or drop.

#### 5. Schedule the Nightly Rescue Cron & Daily Database Backups
Add both jobs via `crontab -e`:

```cron
# Run Nightly Rescue lifecycle & stale-order cleanup every 15 minutes
*/15 * * * * curl -fsS -H "Authorization: Bearer YOUR_CRON_SECRET" https://yourdomain.com/api/cron/rescue-lifecycle > /dev/null 2>&1

# Daily compressed PostgreSQL backup at 03:30 AM (keeps last 14 days)
30 3 * * * docker exec replate-postgres pg_dump -U replate replate | gzip > /var/backups/replate_$(date +\%F).sql.gz && find /var/backups -name "replate_*.sql.gz" -mtime +14 -delete
```

---

## Common Deployment Pitfalls & Quick Fixes

| Issue | Cause | Fix |
|---|---|---|
| Login redirects back to `/login` in production | `AUTH_URL` mismatch or `AUTH_TRUST_HOST` missing | Set `AUTH_TRUST_HOST="true"` and ensure `AUTH_URL` matches the exact `https://` domain (no trailing slash). |
| `Prisma P1000` / SSL connection error | Managed Postgres requires TLS or mismatched password | Append `?sslmode=require` to `DATABASE_URL` and double-check credentials. |
| Live order updates lag on VPS | Reverse proxy is buffering SSE streams | Set `flush_interval -1` in Caddy or `proxy_buffering off;` in Nginx. |
| Card payments stay `PENDING` after checkout | Stripe webhook not configured or wrong secret | Add `/api/webhooks/stripe` in Stripe Dashboard and copy `whsec_...` into `STRIPE_WEBHOOK_SECRET`. |
| Images fail to upload | `UPLOADTHING_TOKEN` unset | Add your UploadThing v7 token in environment variables and redeploy. |

---

Ready to grow beyond a single server? See **[SCALING.md](SCALING.md)** for the full step-by-step scaling roadmap from 1 server to 1,000,000+ users.
