# RePlate - Production Integration Guide

This guide explains how to set up all the backend services when you're ready for production.

---

## 📧 Email System (Resend)

### Development Mode (No Domain Required)

```env
RESEND_API_KEY=re_xxxxxxxxxxxx
RESEND_FROM_EMAIL=onboarding@resend.dev
```

- Emails only go to your own verified email address
- Get API key from: https://resend.com/api-keys

### Production Mode (With Domain)

1. Add domain at https://resend.com/domains
2. Add DNS records (SPF, DKIM) to your domain provider
3. Wait for verification (1-24 hours)
4. Update `.env`:

```env
RESEND_FROM_EMAIL=RePlate <noreply@yourdomain.com>
```

### Install

```bash
npm install resend @react-email/components
```

---

## 💳 Payments (Stripe)

### Development Mode

1. Create Stripe account: https://dashboard.stripe.com
2. Use **test mode** keys (pk_test_xxx, sk_test_xxx)
3. Add to `.env`:

```env
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxx
```

### Testing Webhooks Locally

```bash
# Install Stripe CLI
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

### Test Card Numbers

| Card      | Number              |
| --------- | ------------------- |
| Success   | 4242 4242 4242 4242 |
| Decline   | 4000 0000 0000 0002 |
| 3D Secure | 4000 0027 6000 3184 |

### Production Mode

1. Complete Stripe business verification
2. Switch to live keys (pk_live_xxx, sk_live_xxx)
3. Add webhook endpoint in Stripe dashboard

### Install

```bash
npm install stripe @stripe/stripe-js
```

---

## 🗺️ Maps (Mapbox)

### Getting Started

1. Create account: https://account.mapbox.com
2. Get access token from dashboard
3. Add to `.env`:

```env
NEXT_PUBLIC_MAPBOX_TOKEN=pk.xxxxxxxxxxxx
```

### Free Tier

- 50,000 map loads/month
- Geocoding: 100,000 requests/month
- Directions: 100,000 requests/month

### Already Implemented

- `TrackingMap.tsx` - Live order tracking
- `useCourierSimulation.ts` - Courier animation

---

## 🔔 Push Notifications (Firebase)

### Setup

1. Create project: https://console.firebase.google.com
2. Enable Cloud Messaging
3. Add to `.env`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=xxx
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=xxx.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=xxx
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=xxx.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=xxx
NEXT_PUBLIC_FIREBASE_APP_ID=xxx
NEXT_PUBLIC_FIREBASE_VAPID_KEY=xxx
```

### VAPID Key

Firebase Console → Project Settings → Cloud Messaging → Web Push certificates

### Install

```bash
npm install firebase
```

### Update Service Worker

Edit `public/firebase-messaging-sw.js` with your Firebase config.

---

## 🗄️ Database (PostgreSQL)

### Local Development

```bash
# Using Docker
docker run --name replate-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres

# .env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/replate"
```

### Production Options

| Service                                | Free Tier | Notes             |
| -------------------------------------- | --------- | ----------------- |
| [Supabase](https://supabase.com)       | 500MB     | Best for starters |
| [Neon](https://neon.tech)              | 512MB     | Serverless        |
| [Railway](https://railway.app)         | $5 credit | Easy deploy       |
| [PlanetScale](https://planetscale.com) | 5GB       | MySQL only        |

### Migrations

```bash
npx prisma migrate dev    # Development
npx prisma migrate deploy # Production
```

---

## 🔐 Authentication (NextAuth.js)

### Already Configured

- Credentials provider (email/password)
- Session strategy: JWT

### .env Required

```env
NEXTAUTH_SECRET=your-random-secret-key
NEXTAUTH_URL=http://localhost:3000
```

### Generate Secret

```bash
openssl rand -base64 32
```

---

## � File Uploads (UploadThing)

### Setup

1. Create account: https://uploadthing.com/dashboard
2. Create a new app
3. Add to `.env`:

```env
UPLOADTHING_SECRET=sk_live_xxxxxxxxxxxx
UPLOADTHING_APP_ID=xxxxxxxxxxxx
```

### Free Tier

- 2GB storage
- 2GB bandwidth/month
- Automatic image optimization

### File Routes Configured

| Route              | Access                 | Max Size |
| ------------------ | ---------------------- | -------- |
| `menuItemImage`    | Restaurant owners only | 4MB      |
| `profilePicture`   | Any logged-in user     | 4MB      |
| `restaurantBanner` | Restaurant owners only | 4MB      |

### Install

```bash
npm install uploadthing @uploadthing/react
```

### Already Implemented

- `MenuManagement.tsx` - Drag & drop menu item images
- `ProfileSettings.tsx` - Profile picture upload

---

## 🚀 Quick Start Checklist

### Minimum to Run Locally

- [x] PostgreSQL running (Docker)
- [x] `DATABASE_URL` in `.env`
- [x] `NEXTAUTH_SECRET` in `.env`
- [x] Run `npx prisma generate && npx prisma db push`
- [x] Run `npx prisma db seed`

### For Full Features

- [ ] Mapbox token (for tracking maps)
- [ ] Stripe keys (for payments)
- [ ] Resend key (for emails)
- [ ] Firebase keys (for push notifications)
- [ ] UploadThing keys (for file uploads)

---

## 📝 Complete .env Template

```env
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/replate"

# Auth
NEXTAUTH_SECRET="generate-with-openssl-rand-base64-32"
NEXTAUTH_URL="http://localhost:3000"

# Stripe (test mode)
STRIPE_SECRET_KEY="sk_test_xxx"
STRIPE_PUBLISHABLE_KEY="pk_test_xxx"
STRIPE_WEBHOOK_SECRET="whsec_xxx"

# Resend (dev mode)
RESEND_API_KEY="re_xxx"
RESEND_FROM_EMAIL="onboarding@resend.dev"

# Mapbox
NEXT_PUBLIC_MAPBOX_TOKEN="pk.xxx"

# UploadThing
UPLOADTHING_SECRET="sk_live_xxx"
UPLOADTHING_APP_ID="xxx"

# Firebase (optional)
NEXT_PUBLIC_FIREBASE_API_KEY=""
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=""
NEXT_PUBLIC_FIREBASE_PROJECT_ID=""
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=""
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=""
NEXT_PUBLIC_FIREBASE_APP_ID=""
NEXT_PUBLIC_FIREBASE_VAPID_KEY=""

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

---

_Created: January 2026_
