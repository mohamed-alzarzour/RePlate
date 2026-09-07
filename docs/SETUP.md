# RePlate - Full Setup Guide

Complete guide to run the RePlate food delivery platform locally.

---

## Prerequisites

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **PostgreSQL** 15+ (Option A: Docker, Option B: Local install)
- **npm** or **pnpm**

---

## Quick Start (Docker Database)

### 1. Start PostgreSQL with Docker

```bash
docker run -d \
  --name replate-db \
  -e POSTGRES_USER=replate \
  -e POSTGRES_PASSWORD=replate_secret_2024 \
  -e POSTGRES_DB=replate \
  -p 5432:5432 \
  postgres:15-alpine
```

### 2. Configure Environment

```bash
# Copy the example env file
cp .env.example .env
```

Your `.env` should contain:

```env
DATABASE_URL="postgresql://replate:replate_secret_2024@localhost:5432/replate?schema=public"
AUTH_SECRET="your-super-secret-key-at-least-32-characters-long"
AUTH_URL="http://localhost:3000"
AUTH_TRUST_HOST=true
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Setup Database

```bash
# Generate Prisma client
npx prisma generate

# Push schema to database
npx prisma db push

# Seed with sample data (includes demo accounts)
npm run db:seed
```

### 5. Run the App

```bash
npm run dev
```

🎉 **Open [http://localhost:3000](http://localhost:3000)**

---

## Demo Accounts

After seeding, these accounts are available on the login page via quick-access buttons:

| Role             | Email                  | Password | Notes                     |
| ---------------- | ---------------------- | -------- | ------------------------- |
| Customer         | customer@example.com   | password | Demo customer account     |
| Restaurant Owner | restaurant@example.com | password | Manages sample restaurant |
| Admin            | admin@replate.com      | password | Full admin access         |

> **Note**: You can also register new accounts via the registration page. The registration form includes role selection.

---

## Optional Integrations

For full functionality, add these to your `.env`:

### Stripe (Payments)

```env
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxx
```

### Resend (Emails)

```env
RESEND_API_KEY=re_xxx
RESEND_FROM_EMAIL=onboarding@resend.dev
```

### Mapbox (Maps/Tracking)

```env
NEXT_PUBLIC_MAPBOX_TOKEN=pk.xxx
```

### UploadThing (File Uploads)

```env
UPLOADTHING_SECRET=sk_live_xxx
UPLOADTHING_APP_ID=xxx
```

See [PRODUCTION_GUIDE.md](./PRODUCTION_GUIDE.md) for detailed integration instructions.

---

## Useful Commands

| Command                  | Description              |
| ------------------------ | ------------------------ |
| `npm run dev`            | Start development server |
| `npm run build`          | Build for production     |
| `npm run start`          | Start production server  |
| `npx prisma studio`      | Open database GUI        |
| `npm run db:seed`        | Seed/reseed database     |
| `npx prisma migrate dev` | Create new migration     |

---

## Project Structure

```
RePlate/
├── prisma/
│   ├── schema.prisma    # Database schema (30+ models)
│   └── seed.ts          # Sample data
├── src/
│   ├── app/             # Next.js App Router (pages, layouts, API routes)
│   │   ├── (auth)/      # Auth pages (login, register, reset)
│   │   ├── (main)/      # Public pages (home, search, restaurants)
│   │   ├── admin/       # Admin dashboard
│   │   ├── dashboard/   # Restaurant owner dashboard
│   │   ├── profile/     # User profile & settings
│   │   └── api/         # API routes (37+ endpoints)
│   ├── lib/             # Auth config, utilities, server actions
│   ├── presentation/    # React components
│   │   ├── components/  # UI & feature components
│   │   └── stores/      # Zustand state stores
│   └── infrastructure/  # Database client (Prisma)
├── docs/                # Documentation
└── .env                 # Environment variables
```

---

## Troubleshooting

### Database Connection Error

```bash
# Check if PostgreSQL is running
docker ps

# Restart container if needed
docker start replate-db
```

### Prisma Client Issues

```bash
# Regenerate Prisma client
npx prisma generate
```

### Port Already in Use

```bash
# Kill process on port 3000
npx kill-port 3000
```

### Seed Data Issues

```bash
# Reset and reseed the database
npx prisma db push --force-reset
npm run db:seed
```

---

_Last updated: January 2026_
