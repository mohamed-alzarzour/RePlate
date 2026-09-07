# RePlate — Complete Project Analysis

> **A hyper-modern food delivery platform with a unique "Nightly Food Rescue" system to fight food waste.**

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Architecture](#3-architecture)
4. [Project Structure](#4-project-structure)
5. [Database Schema](#5-database-schema)
6. [Features Breakdown](#6-features-breakdown)
7. [Authentication & Authorization](#7-authentication--authorization)
8. [Real-Time Features](#8-real-time-features)
9. [API Routes](#9-api-routes)
10. [State Management](#10-state-management)
11. [Third-Party Integrations](#11-third-party-integrations)
12. [Security Measures](#12-security-measures)
13. [How to Run](#13-how-to-run)
14. [Environment Variables](#14-environment-variables)
15. [Codebase Statistics](#15-codebase-statistics)

---

## 1. Project Overview

**RePlate** is a full-stack food delivery web application built with Next.js 16 (App Router). Beyond standard food ordering, it introduces a **Nightly Food Rescue** feature that allows restaurants to list surplus food at steep discounts (up to 50% off) during nighttime hours (9 PM – 2 AM), reducing food waste while giving customers great deals.

The platform serves **four distinct user roles**:

| Role | Description |
|------|-------------|
| **Customer** | Browse restaurants, place orders, track deliveries, claim rescue deals |
| **Restaurant Owner** | Manage menus, process orders, list rescue items, view analytics |
| **Courier** | Accept deliveries, update driver location in real-time |
| **Admin / Super Admin** | Approve restaurants, manage users, handle support tickets, oversee platform |

---

## 2. Technology Stack

### Core Framework
| Technology | Version | Purpose |
|------------|---------|---------|
| **Next.js** | 16.x | Full-stack React framework (App Router, Server Components, Server Actions) |
| **React** | 19.x | UI library |
| **TypeScript** | 5.x | Type-safe development |

### Backend & Database
| Technology | Purpose |
|------------|---------|
| **PostgreSQL 16** | Primary relational database (via Docker) |
| **Prisma 7** | ORM with `@prisma/adapter-pg` driver adapter |
| **NextAuth.js v5** | Authentication (JWT strategy, Credentials provider) |
| **Socket.IO** | Real-time WebSocket communication for order tracking |

### Frontend
| Technology | Purpose |
|------------|---------|
| **Tailwind CSS 4** | Utility-first styling with custom design tokens |
| **Zustand** | Lightweight client-side state management |
| **SWR** | Data fetching and caching |
| **Framer Motion** | Animations and transitions |
| **Recharts** | Data visualization (analytics charts) |
| **Lucide React** | Icon library |
| **Mapbox GL** | Interactive maps for order tracking and restaurant locations |

### Services & Tooling
| Technology | Purpose |
|------------|---------|
| **Resend** | Transactional email service (React Email templates) |
| **Firebase Cloud Messaging** | Push notifications |
| **UploadThing** | File/image uploads |
| **Zod** | Runtime schema validation |
| **bcryptjs** | Password hashing |
| **Docker / Docker Compose** | Containerized PostgreSQL + pgAdmin |

---

## 3. Architecture

RePlate follows a **Clean Architecture** (layered) pattern with clear separation of concerns:

```
src/
├── domain/           ← Enterprise business rules (entities, value objects, repository interfaces)
├── application/      ← Application business rules (use cases, DTOs, service interfaces)
├── infrastructure/   ← External concerns (database clients, socket server, config)
├── presentation/     ← UI layer (components, hooks, stores)
├── lib/              ← Shared utilities (auth, email, payments, validations, server actions)
├── app/              ← Next.js App Router (pages, API routes, layouts)
├── emails/           ← React Email templates
└── types/            ← Shared TypeScript type definitions
```

### Layer Responsibilities

| Layer | Contents |
|-------|----------|
| **Domain** | `User`, `Restaurant`, `Order`, `MenuItem`, `FoodRescueItem` entities; Repository interfaces (`IUserRepository`, `IOrderRepository`, `IFoodRescueRepository`) |
| **Application** | Use cases for food rescue and orders; DTOs (`FoodRescueDTO`, `OrderDTO`); Service interfaces (`INotificationService`, `IPaymentGateway`); `MoodMatcherService` |
| **Infrastructure** | Prisma client singleton (with pg adapter), Socket.IO server configuration |
| **Presentation** | React components organized by feature; Custom hooks (`useSocket`, `useAuth`, `useOrders`, `useCountdown`, `useCourierSimulation`); Zustand stores (`cartStore`, `authStore`, `addressStore`, `orderTrackingStore`) |
| **Lib** | NextAuth config, Server Actions (auth, password-reset, support, user), email service, payment abstraction, rate limiter, audit logging, Zod validation schemas |

---

## 4. Project Structure

```
RePlate/
├── prisma/
│   ├── schema.prisma          # 1,141 lines — complete data model (20+ models)
│   ├── seed.ts                # Database seeding (15 restaurants, admin user)
│   ├── migrations/            # Database migration history
│   └── ReplateDB.erd          # ERD diagram file
│
├── src/
│   ├── app/                   # Next.js App Router
│   │   ├── layout.tsx         # Root layout (Inter font, Navbar, Providers)
│   │   ├── page.tsx           # Homepage (hero, categories, restaurants, rescue feed)
│   │   ├── globals.css        # Tailwind v4 theme + design tokens
│   │   ├── providers.tsx      # Client-side providers wrapper
│   │   │
│   │   ├── api/               # 19 API route groups
│   │   │   ├── admin/         # Admin dashboard API (users, audit logs, coupons, ads, support)
│   │   │   ├── auth/          # NextAuth route handlers
│   │   │   ├── checkout/      # Checkout & payment processing
│   │   │   ├── orders/        # Order CRUD & status updates
│   │   │   ├── restaurant/    # Restaurant management (menu, orders, rescue, analytics, tasks)
│   │   │   ├── restaurants/   # Public restaurant listing & details
│   │   │   ├── rescue/        # Nightly rescue items
│   │   │   ├── search/        # Restaurant & menu search
│   │   │   ├── reviews/       # Review submission & retrieval
│   │   │   ├── favorites/     # User favorites
│   │   │   ├── marketplace/   # Marketplace items
│   │   │   ├── offers/        # Special offers
│   │   │   ├── coupons/       # Coupon validation
│   │   │   ├── support/       # Support ticket system
│   │   │   ├── user/          # User profile management
│   │   │   ├── homepage/      # Homepage data aggregation
│   │   │   ├── ads/           # Advertisement banners
│   │   │   ├── uploadthing/   # File upload endpoint
│   │   │   └── webhooks/      # Payment webhooks
│   │   │
│   │   ├── admin/             # Admin portal pages
│   │   ├── dashboard/         # Restaurant owner dashboard
│   │   ├── restaurants/       # Public restaurant pages
│   │   ├── rescue/            # Nightly rescue browsing
│   │   ├── search/            # Search & discovery
│   │   ├── cart/              # Shopping cart
│   │   ├── tracking/          # Live order tracking
│   │   ├── marketplace/       # Marketplace browsing
│   │   ├── profile/           # User profile & settings
│   │   ├── login/             # Login page
│   │   ├── register/          # Registration page
│   │   ├── forgot-password/   # Password recovery
│   │   ├── reset-password/    # Password reset
│   │   └── ads/               # Advertisement pages
│   │
│   ├── presentation/
│   │   ├── components/
│   │   │   ├── ui/            # Reusable UI primitives (Button, Card, Input, StarRating, ShareButton)
│   │   │   ├── common/        # Shared components (DualImageInput)
│   │   │   ├── layout/        # Layout components (Navbar, SupportButtonWrapper)
│   │   │   └── features/      # Feature-specific components
│   │   │       ├── admin/     # UserDetailsModal
│   │   │       ├── dashboard/ # OrdersKanban, RescueModeToggle, WasteAnalyticsChart
│   │   │       ├── home/      # AdBannerCarousel, SpecialOffersCarousel
│   │   │       ├── search/    # SearchBar, RestaurantCard, CategoryCarousel, FilterSidebar/Modal
│   │   │       ├── rescue/    # RescueCard, RescueFeed
│   │   │       ├── restaurant/# MenuManagement, OrdersManagement, RestaurantSettings, Analytics, Reviews
│   │   │       ├── tracking/  # TrackingMap, OrderStatusTimeline
│   │   │       ├── profile/   # Favorites, OrderHistory, SavedAddresses
│   │   │       ├── mood/      # Mood-based food recommendation UI
│   │   │       ├── address/   # Address selection modal
│   │   │       └── support/   # ContactSupportButton
│   │   │
│   │   ├── hooks/             # Custom React hooks (7 hooks)
│   │   └── stores/            # Zustand state stores (4 stores)
│   │
│   ├── domain/                # Domain entities & repository interfaces
│   ├── application/           # Use cases, DTOs, services
│   ├── infrastructure/        # Database client, Socket.IO server
│   ├── lib/                   # Auth, email, payments, validations, server actions
│   ├── emails/                # React Email templates (Welcome, OrderConfirmation, ResetPassword)
│   └── types/                 # TypeScript type definitions
│
├── public/                    # Static assets, Firebase service worker, PWA manifest
├── docs/                      # 11 documentation files
├── scripts/                   # Utility scripts (DB debug, marketplace seed)
├── middleware.ts              # Auth protection, rate limiting, RBAC
├── Dockerfile                 # Multi-stage Docker build
├── docker-compose.yml         # PostgreSQL 16 + pgAdmin
└── package.json               # Dependencies & scripts
```

---

## 5. Database Schema

The Prisma schema contains **28 models** and **20+ enums** across 1,141 lines:

### Core Models

| Model | Description |
|-------|-------------|
| `User` | Users with role-based access (Customer, Restaurant Owner, Courier, Admin, Super Admin) |
| `CourierProfile` | Courier-specific data (vehicle type, location, availability, ratings) |
| `Restaurant` | Restaurant profiles with location, cuisine types, ratings, sustainability score |
| `MenuItem` | Menu items with dietary info, allergens, nutrition, stock tracking, approval status |
| `MenuItemOption` / `MenuItemOptionChoice` | Customization options (size, spice level, etc.) |
| `Order` | Orders with full pricing breakdown, delivery details, payment tracking |
| `OrderItem` | Individual order line items (snapshot of menu item at time of order) |
| `OrderStatusHistory` | Immutable status change log for order lifecycle |
| `Payment` | Payment transaction log (Stripe/PayPal/Cash) |

### Nightly Rescue Models

| Model | Description |
|-------|-------------|
| `NightlyRescueItem` | Surplus food listings with discount pricing, time windows, sustainability metrics |
| `NightlyRescueClaim` | Customer claims on rescue items with pickup tracking |

### Supporting Models

| Model | Description |
|-------|-------------|
| `Address` | User delivery addresses |
| `Review` / `ReviewResponse` | Multi-dimensional ratings (food, delivery, value, sustainability) |
| `Notification` | Push notification records |
| `Favorite` | User restaurant favorites |
| `SupportTicket` / `TicketMessage` | Customer support ticket system |
| `SupportConversation` | Live support chat conversations |
| `ModificationRequest` | Restaurant change request workflow (admin approval) |
| `AuditLog` | Immutable admin action audit trail |
| `Coupon` | Discount coupons (percentage or fixed) |
| `Offer` | Restaurant/menu item promotions |
| `Ad` / `AdRequest` | Advertisement system with admin approval |
| `OperatingHours` | Per-day restaurant hours with rescue time windows |
| `RestaurantTask` | Restaurant to-do list items |
| `MarketplaceItem` | Restaurant marketplace product listings |

### Key Enums

`UserRole`, `OrderStatus` (9 states), `RescueStatus`, `RescueReason`, `CuisineType` (50+ types), `Allergen` (15 types), `DietaryTag` (14 types), `PaymentMethod`, `PaymentStatus`, `ModificationType`, `ModificationStatus`, `TicketStatus`, `TicketPriority`, and more.

---

## 6. Features Breakdown

### 🍔 Customer Features
- **Restaurant Discovery** — Search, filter by cuisine/price/rating/distance, category carousel
- **Restaurant Pages** — Menu browsing with dietary filters, allergen info, nutrition data
- **Shopping Cart** — Multi-restaurant cart with quantity management (Zustand + localStorage persistence)
- **Order Placement** — Checkout with address selection, delivery instructions, coupon application
- **Live Order Tracking** — Real-time status updates via Socket.IO, map-based driver tracking (Mapbox)
- **Nightly Food Rescue** — Browse and claim discounted surplus food (9 PM – 2 AM)
- **Mood-Based Recommendations** — AI-style food suggestions based on user's current mood
- **Reviews & Ratings** — Multi-dimensional rating system (food quality, delivery, value, sustainability)
- **Favorites** — Save favorite restaurants
- **Order History** — View past orders with reorder capability
- **Address Management** — Multiple saved delivery addresses with default selection
- **Push Notifications** — Firebase Cloud Messaging for order updates
- **Support Tickets** — In-app support with real-time chat

### 🏪 Restaurant Owner Features
- **Dashboard** — Overview of active orders, revenue, analytics
- **Menu Management** — Full CRUD for menu items with options/choices, image uploads, dietary tagging
- **Orders Kanban** — Visual order management board with status transitions
- **Rescue Mode** — Toggle rescue mode, bulk-list surplus items with custom pricing
- **Waste Analytics** — Charts showing food waste reduction, CO₂ saved, sustainability metrics
- **Restaurant Settings** — Profile editing, operating hours, delivery settings (admin-approved changes)
- **Task Management** — To-do list for restaurant operations
- **Reviews Dashboard** — View and respond to customer reviews
- **Ad Requests** — Submit advertisements for admin approval
- **Analytics** — Revenue, order volume, popular items (Recharts)

### 🛡️ Admin Features
- **Admin Dashboard** — Platform-wide statistics, user/restaurant management (34KB component)
- **User Management** — View, ban/unban users, change roles, view details modal
- **Restaurant Approval** — Approve/reject new restaurant registrations
- **Modification Requests** — Review and approve restaurant info/menu changes
- **Coupon Management** — Create and manage discount coupons
- **Support System** — Handle support tickets, assign to admins
- **Audit Logs** — Immutable log of all admin actions (append-only)
- **Ad Management** — Approve/reject restaurant ad requests

---

## 7. Authentication & Authorization

### NextAuth.js v5 Configuration
- **Strategy**: JWT-based sessions (30-day expiry)
- **Provider**: Credentials (email + password)
- **Password Hashing**: bcryptjs (10 rounds for registration, 12 for seed)
- **Session Extension**: Custom `id` and `role` fields injected into JWT and session

### Role-Based Access Control (Middleware)
The `middleware.ts` enforces route protection:

| Route Pattern | Required Role |
|---------------|---------------|
| `/profile`, `/orders`, `/settings` | Any authenticated user |
| `/restaurant/*`, `/dashboard/*` | `RESTAURANT_OWNER` or `ADMIN` |
| `/admin/*` | `ADMIN` only |
| `/login`, `/register` | Redirects to `/` if already authenticated |

### Rate Limiting
- In-memory sliding window counter
- **10 requests per minute** on `/login`, `/register`, and `/api/auth/*`
- Automatic cleanup of stale entries every 60 seconds

---

## 8. Real-Time Features

### Socket.IO Architecture

**Server** (`src/infrastructure/socket/server.ts`):
- Runs alongside the Next.js server
- Room-based subscriptions per order (`order:{orderId}`)
- Handles driver location broadcasts

**Client Hook** (`src/presentation/hooks/useSocket.ts`):
- Auto-connects to socket server on mount
- Listens for `order:status-update` and `order:driver-location` events
- Updates Zustand `orderTrackingStore` in real-time

**Events**:

| Direction | Event | Purpose |
|-----------|-------|---------|
| Client → Server | `order:subscribe` | Join order tracking room |
| Client → Server | `order:unsubscribe` | Leave order tracking room |
| Client → Server | `driver:location-update` | Courier pushes GPS coordinates |
| Server → Client | `order:status-update` | Order status change notification |
| Server → Client | `order:driver-location` | Live driver position update |

### Firebase Push Notifications
- Service Worker at `/public/firebase-messaging-sw.js`
- Foreground message handling with browser Notification API
- FCM token stored per user in database

---

## 9. API Routes

19 API route groups under `/api/`:

| Route Group | Key Endpoints |
|-------------|---------------|
| `/api/admin` | Dashboard stats, user management, audit logs, coupons, support, modification requests, ads |
| `/api/auth` | NextAuth route handlers (login, session, etc.) |
| `/api/checkout` | Order checkout and payment processing |
| `/api/orders/[orderId]` | Order details and status updates |
| `/api/restaurant` | Restaurant CRUD, menu management, orders, rescue mode, analytics, tasks, ad requests |
| `/api/restaurants` | Public restaurant listing and detail pages |
| `/api/rescue` | Browse and claim nightly rescue items |
| `/api/search` | Full-text search across restaurants and menus |
| `/api/reviews` | Submit and retrieve reviews |
| `/api/favorites` | Toggle restaurant favorites |
| `/api/marketplace` | Marketplace item browsing |
| `/api/offers` | Special offers and promotions |
| `/api/coupons` | Coupon validation and application |
| `/api/support` | Support ticket creation and messaging |
| `/api/user` | Profile management and settings |
| `/api/homepage` | Aggregated homepage data (popular + new restaurants) |
| `/api/ads` | Ad banner retrieval |
| `/api/uploadthing` | File upload handling |
| `/api/webhooks` | Payment webhook processing |

### Server Actions (`src/lib/actions/`)
- `auth.ts` — Login, Register, Logout
- `password-reset.ts` — Forgot/reset password flow
- `support.ts` — Support ticket actions
- `user.ts` — User profile updates

---

## 10. State Management

### Client-Side (Zustand)

| Store | Purpose | Persistence |
|-------|---------|-------------|
| `cartStore` | Multi-restaurant shopping cart, per-user isolation | localStorage (keyed by userId) |
| `authStore` | Client-side auth state cache | None |
| `addressStore` | Selected delivery address, default address fetching | None |
| `orderTrackingStore` | Active order tracking state, driver location | None |

### Server-Side
- **SWR** for data fetching with caching
- **React Server Components** for initial data loading
- **Server Actions** for form submissions (login, register, password reset)

---

## 11. Third-Party Integrations

| Service | Status | Purpose |
|---------|--------|---------|
| **Resend** | ✅ Configured | Transactional emails (Welcome, Order Confirmation, Password Reset) |
| **Firebase FCM** | ⚙️ Requires setup | Push notifications |
| **Mapbox GL** | ⚙️ Requires token | Interactive maps for tracking and restaurant locations |
| **UploadThing** | ⚙️ Requires setup | Image uploads for menus and restaurants |
| **Stripe** | 🔧 Mock implementation | Payment processing (MockStripeProvider with real interface ready) |

---

## 12. Security Measures

| Feature | Implementation |
|---------|----------------|
| **Password Hashing** | bcryptjs with 10-12 salt rounds |
| **JWT Sessions** | 30-day expiry, role-embedded tokens |
| **Rate Limiting** | In-memory sliding window (10 req/min on auth routes) |
| **RBAC Middleware** | Route-level role enforcement |
| **Security Headers** | HSTS, X-XSS-Protection, X-Frame-Options, X-Content-Type-Options, Referrer-Policy |
| **Input Validation** | Zod schemas on all forms and API inputs |
| **Audit Logging** | Immutable append-only log of all admin actions |
| **Environment Validation** | Zod schema validation of env vars at startup |
| **Server-Only Imports** | `import 'server-only'` on sensitive modules (auth, DB, email, payments) |
| **CORS** | Socket.IO configured with origin whitelist |

---

## 13. How to Run

### Prerequisites
- **Node.js** ≥ 18
- **Docker** & **Docker Compose** (for PostgreSQL)
- **npm** (package manager)

### Step 1: Clone and Install

```bash
git clone <repository-url>
cd RePlate
npm install
```

### Step 2: Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your values (see [Environment Variables](#14-environment-variables)).

### Step 3: Start the Database

```bash
docker-compose up -d
```

This starts:
- **PostgreSQL 16** on `localhost:5432`
- **pgAdmin** on `localhost:5050` (admin@replate.com / admin123)

### Step 4: Initialize the Database

```bash
# Generate Prisma client
npm run prisma:generate

# Push schema to database
npm run db:push

# Seed with test data (15 restaurants + admin user)
npm run db:seed
```

### Step 5: Start the Development Server

```bash
npm run dev
```

The app will be available at **http://localhost:3000**.

### Step 6: Login with Seed Credentials

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@replate.com | admin123 |

> Register new accounts via `/register` to create Customer or Restaurant Owner users.

### Useful Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Create production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Push Prisma schema to DB |
| `npm run db:seed` | Seed the database |
| `npm run db:reset` | Force reset DB + re-seed |
| `npm run prisma:generate` | Regenerate Prisma client |
| `npm run prisma:studio` | Open Prisma Studio (DB GUI) |

### Docker Production Build

```bash
docker build -t replate .
docker run -p 3000:3000 --env-file .env replate
```

---

## 14. Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `AUTH_SECRET` | ✅ | NextAuth.js secret key (min 32 chars) |
| `AUTH_URL` | ✅ | App base URL for auth callbacks |
| `AUTH_TRUST_HOST` | ✅ | Set to `true` for local development |
| `NEXT_PUBLIC_APP_URL` | Recommended | Public app URL |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Optional | Mapbox GL access token (for maps) |
| `RESEND_API_KEY` | Optional | Resend API key for transactional emails |
| `RESEND_FROM_EMAIL` | Optional | Sender email address |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Optional | Firebase API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Optional | Firebase auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Optional | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Optional | Firebase storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Optional | Firebase messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Optional | Firebase app ID |
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Optional | Firebase VAPID key for web push |
| `NEXT_PUBLIC_SOCKET_URL` | Optional | Socket.IO server URL (default: `http://localhost:3001`) |

---

## 15. Codebase Statistics

| Metric | Value |
|--------|-------|
| **Total Source Files** | 207 |
| **TypeScript/TSX Files** | 205 |
| **Total Lines of Code** | ~19,400 |
| **Prisma Schema Lines** | 1,141 |
| **Database Models** | 28 |
| **Database Enums** | 20+ |
| **API Route Groups** | 19 |
| **React Components** | 40+ |
| **Custom Hooks** | 7 |
| **Zustand Stores** | 4 |
| **Server Actions** | 4 files |
| **Email Templates** | 3 (Welcome, OrderConfirmation, ResetPassword) |
| **Design System** | Tailwind v4 with custom theme (light + dark mode) |
| **Font** | Inter (Google Fonts) |

---

*Analysis generated on June 16, 2026.*
