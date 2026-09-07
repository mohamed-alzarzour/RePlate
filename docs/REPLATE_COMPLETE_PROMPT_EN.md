# 🍽️ RePlate - Complete Project Prompt

## Nightly Food Rescue Platform - From A to Z

**Version:** 1.0.0  
**Last Updated:** February 2026  
**Status:** Production-Ready with Required Improvements

---

## 📋 Table of Contents

1. [Project Overview](#1-project-overview)
2. [Technology Stack](#2-technology-stack)
3. [Database Architecture](#3-database-architecture)
4. [Authentication & RBAC](#4-authentication--rbac)
5. [Core Features](#5-core-features)
6. [API Endpoints](#6-api-endpoints)
7. [Security](#7-security)
8. [External Integrations](#8-external-integrations)
9. [Incomplete Features](#9-incomplete-features)
10. [Completion Roadmap](#10-completion-roadmap)
11. [Testing Strategy](#11-testing-strategy)
12. [Deployment Guide](#12-deployment-guide)
13. [Environment Variables](#13-environment-variables)

---

## 1. Project Overview

### 1.1 Description

**RePlate** is an innovative food delivery platform focused on **reducing food waste** by connecting customers with local restaurants to "rescue" surplus food at discounted prices during nightly windows, alongside standard delivery operations.

### 1.2 Vision

- Reduce food waste by 50% or more
- Provide high-quality food at discounted prices to consumers
- Increase restaurant revenue from surplus food
- Track environmental impact (CO2 saved, food rescued)

### 1.3 Key Roles

| Role                 | Description                                  |
| -------------------- | -------------------------------------------- |
| **Customer**         | Browse restaurants, order food, track orders |
| **Restaurant Owner** | Manage menu, orders, nightly rescue items    |
| **Courier**          | Pick up and deliver orders                   |
| **Admin**            | Manage users, ads, coupons, support tickets  |

---

## 2. Technology Stack

### 2.1 Complete Tech Stack

| Layer                  | Technology               | Version  | Purpose                    |
| ---------------------- | ------------------------ | -------- | -------------------------- |
| **Frontend**           | Next.js (App Router)     | 16+      | Modern React framework     |
| **UI Library**         | React                    | 19       | Interactive UI             |
| **Language**           | TypeScript               | 5+       | Type Safety                |
| **Styling**            | Tailwind CSS             | 4        | Rapid, responsive design   |
| **Animations**         | Framer Motion            | 12+      | Smooth transitions         |
| **Icons**              | Lucide React             | -        | Vector icons               |
| **ORM**                | Prisma                   | 7        | Database management        |
| **Database**           | PostgreSQL               | 15+      | Data storage               |
| **Auth**               | NextAuth.js              | 5 (Beta) | Authentication & sessions  |
| **State**              | Zustand                  | 5+       | Client-side state          |
| **Forms**              | React Hook Form + Zod    | 7+ / 4+  | Forms & validation         |
| **Email**              | Resend                   | 6+       | Transactional emails       |
| **Payments**           | Stripe                   | -        | Payment processing         |
| **Maps**               | Mapbox GL                | 3+       | Maps & tracking            |
| **File Upload**        | UploadThing              | 7+       | File uploads               |
| **Push Notifications** | Firebase Cloud Messaging | 12+      | Push notifications         |
| **Real-time**          | Socket.io                | 4+       | Real-time communication    |
| **Charts**             | Recharts                 | 3+       | Data visualization         |
| **Date**               | date-fns                 | 3+       | Date handling              |
| **HTTP**               | SWR                      | 2+       | Data fetching with caching |
| **Container**          | Docker                   | -        | Development & deployment   |

### 2.2 Project Structure (Clean Architecture)

```
src/
├── app/                    # Next.js App Router (Pages & API)
│   ├── api/               # REST API endpoints (49 routes)
│   ├── admin/             # Admin dashboard
│   ├── restaurant/        # Restaurant dashboard
│   ├── profile/           # Profile pages
│   ├── rescue/            # Nightly rescue pages
│   ├── search/            # Search & filters
│   ├── tracking/          # Order tracking
│   └── ...
├── application/           # Use Cases / Business Logic
├── domain/                # Entity Types & Domain Models
├── infrastructure/        # External Services Integration
├── presentation/          # UI Components & Hooks
│   ├── components/        # 48+ components
│   ├── hooks/             # 7 custom hooks
│   └── stores/            # 5 Zustand stores
├── lib/                   # Utilities & Configurations
│   ├── actions/           # Server Actions
│   ├── auth.ts            # NextAuth Configuration
│   ├── email.ts           # Resend Email Service
│   ├── payment.ts         # Stripe Integration
│   ├── firebase.ts        # FCM Push Notifications
│   ├── rate-limit.ts      # Rate Limiting
│   ├── validations.ts     # Zod Schemas
│   └── utils.ts           # Helper Functions
├── emails/                # React Email Templates
└── types/                 # TypeScript Types
```

---

## 3. Database Architecture

### 3.1 Data Models (40+ Models)

#### Users & Authentication

```prisma
model User {
  id                String    @id @default(cuid())
  email             String    @unique
  name              String
  phone             String?
  avatar            String?
  birthDate         DateTime?
  passwordHash      String
  role              UserRole  @default(CUSTOMER)
  emailVerified     Boolean   @default(false)
  phoneVerified     Boolean   @default(false)
  isActive          Boolean   @default(true)
  lastLoginAt       DateTime?
  fcmToken          String?   // For push notifications
  adminJurisdiction String[]  @default([])

  // Relations
  ownedRestaurants  Restaurant[]
  orders            Order[]
  addresses         Address[]
  reviews           Review[]
  notifications     Notification[]
  favorites         Favorite[]
  supportTickets    SupportTicket[]
  courierProfile    CourierProfile?
}

enum UserRole {
  CUSTOMER
  RESTAURANT_OWNER
  COURIER
  ADMIN
  SUPER_ADMIN
}
```

#### Restaurants

```prisma
model Restaurant {
  id                  String   @id @default(cuid())
  name                String
  slug                String   @unique
  description         String
  ownerId             String

  // Location
  address             String
  city                String
  state               String
  zipCode             String
  latitude            Float
  longitude           Float

  // Details
  cuisineTypes        CuisineType[]  // 60+ types
  phone               String?
  priceRange          String?        // $, $$, $$$, $$$$

  imageUrl            String?
  bannerUrl           String?
  coverImage          String?
  themeColor          String?        // For branding

  // Ratings
  rating              Float    @default(0)
  reviewCount         Int      @default(0)
  sustainabilityScore Float    @default(0)  // Eco-friendliness

  // Status
  isActive            Boolean  @default(true)
  isVerified          Boolean  @default(false)
  isApproved          Boolean  @default(false)
  acceptsRescue       Boolean  @default(true)
  isRescueActive      Boolean  @default(false)

  // Settings
  minimumOrderAmount  Float    @default(0)
  deliveryFee         Float    @default(2.99)
  estimatedPrepTime   Int      @default(30)
  deliveryRadius      Float    @default(10)
}
```

#### Orders

```prisma
model Order {
  id                    String      @id @default(cuid())
  orderNumber           String      @unique
  customerId            String
  restaurantId          String
  courierId             String?

  status                OrderStatus @default(PENDING)

  // Pricing
  subtotal              Float
  deliveryFee           Float
  serviceFee            Float
  tax                   Float
  tip                   Float       @default(0)
  discount              Float       @default(0)
  total                 Float

  // Delivery Details
  deliveryType          DeliveryType @default(DELIVERY)
  deliveryAddress       String?
  deliveryLatitude      Float?
  deliveryLongitude     Float?
  deliveryInstructions  String?

  // Payment
  paymentMethod         PaymentMethod?
  paymentStatus         PaymentStatus @default(PENDING)
  paymentIntentId       String?
  currency              String        @default("TRY")

  isRescueOrder         Boolean     @default(false)
}

enum OrderStatus {
  PENDING           // Awaiting restaurant confirmation
  CONFIRMED         // Restaurant confirmed the order
  PREPARING         // Being prepared
  READY_FOR_PICKUP  // Ready for pickup
  PICKED_UP         // Picked up by courier
  ON_THE_WAY        // In transit
  DELIVERED         // Successfully delivered
  CANCELLED         // Cancelled
  REFUNDED          // Refunded
}
```

#### Nightly Rescue System (Core Feature)

```prisma
model NightlyRescueItem {
  id                 String      @id @default(cuid())
  restaurantId       String
  menuItemId         String

  // Pricing
  originalPrice      Float
  rescuePrice        Float
  discountPercent    Float       // Usually 50%+

  // Inventory
  quantityAvailable  Int
  quantityClaimed    Int         @default(0)

  // Timing (Auto-activates at night)
  listingDate        DateTime
  listingStartTime   DateTime
  listingEndTime     DateTime

  // Pickup Window
  pickupWindowStart  DateTime
  pickupWindowEnd    DateTime

  status             RescueStatus @default(SCHEDULED)
  reason             RescueReason

  // Sustainability Metrics
  estimatedCO2Saved  Float?
  estimatedWasteSaved Float?
}

enum RescueStatus {
  SCHEDULED    // Scheduled for future
  ACTIVE       // Currently available
  SOLD_OUT     // All claimed
  EXPIRED      // Past listing time
  CANCELLED    // Cancelled by restaurant
}

enum RescueReason {
  END_OF_DAY            // End-of-day surplus
  OVERPRODUCTION        // Made too much
  EVENT_CANCELLATION    // Event cancelled
  APPROACHING_EXPIRY    // Nearing expiry
  SEASONAL_CLEARANCE    // Seasonal clearance
  OTHER
}
```

#### Additional Systems

```prisma
// Reviews
model Review {
  overallRating        Int      // 1-5
  foodQualityRating    Int?
  deliveryRating       Int?
  valueRating          Int?
  sustainabilityRating Int?
  comment              String?
  wasRescueOrder       Boolean  @default(false)
}

// Coupons
model Coupon {
  code           String       @unique
  discountType   DiscountType // PERCENT or FIXED
  value          Float
  expirationDate DateTime
  usageLimit     Int?
  usedCount      Int          @default(0)
  minOrderAmount Float?
}

// Advertisements
model AdRequest {
  title           String
  content         String
  requestedRegion String
  status          AdRequestStatus // PENDING, APPROVED, REJECTED
}

model Ad {
  title     String
  imageUrl  String
  targetUrl String
  region    String     // Geographic targeting
  city      String?
  startDate DateTime
  endDate   DateTime
  price     Float
  isActive  Boolean
}

// Support System
model SupportTicket {
  subject     String
  status      TicketStatus   // OPEN, IN_PROGRESS, RESOLVED, CLOSED
  priority    TicketPriority // LOW, MEDIUM, HIGH, URGENT
  messages    TicketMessage[]
}

// Audit Logs
model AuditLog {
  action     String   // "user.banned", "order.refunded"
  adminId    String
  targetId   String
  targetType String   // "User", "Restaurant", "Order"
  details    Json?
  ipAddress  String?
}
```

---

## 4. Authentication & RBAC

### 4.1 NextAuth.js v5 Configuration

```typescript
// src/lib/auth.ts
export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 }, // 30 days
  providers: [
    Credentials({
      async authorize(credentials) {
        const user = await getUserByEmail(email);
        const isValid = await bcrypt.compare(password, user.passwordHash);
        return isValid ? { id, email, name, role } : null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
});
```

### 4.2 Access Control Middleware

```typescript
// middleware.ts
export default async function middleware(request: NextRequest) {
  const session = await auth();
  const userRole = session?.user?.role;
  const pathname = request.nextUrl.pathname;

  // Rate Limiting for authentication
  if (pathname === "/login" || pathname === "/register") {
    const ip = request.ip || "127.0.0.1";
    const isAllowed = rateLimit(ip, 10, 60000); // 10 requests/minute
    if (!isAllowed) {
      return new NextResponse("Too Many Requests", { status: 429 });
    }
  }

  // Protect restaurant routes
  if (pathname.startsWith("/restaurant") || pathname.startsWith("/dashboard")) {
    if (userRole !== "RESTAURANT_OWNER" && userRole !== "ADMIN") {
      return NextResponse.redirect(
        new URL("/?error=unauthorized", request.url),
      );
    }
  }

  // Protect admin routes
  if (pathname.startsWith("/admin")) {
    if (userRole !== "ADMIN") {
      return NextResponse.redirect(
        new URL("/?error=unauthorized", request.url),
      );
    }
  }
}
```

### 4.3 Access Matrix

| Route                              | Required Role             |
| ---------------------------------- | ------------------------- |
| `/`, `/search`, `/rescue`          | Public                    |
| `/login`, `/register`              | Unauthenticated only      |
| `/profile/*`, `/orders/*`, `/cart` | Authenticated user        |
| `/restaurant/*`, `/dashboard/*`    | RESTAURANT_OWNER or ADMIN |
| `/admin/*`                         | ADMIN only                |

---

## 5. Core Features

### 5.1 Completed Features ✅

| Feature                   | Description                                         | Status      |
| ------------------------- | --------------------------------------------------- | ----------- |
| **Authentication**        | Email/password registration & login                 | ✅ Complete |
| **Role-Based Access**     | Customer, Restaurant Owner, Admin, Courier          | ✅ Complete |
| **Multi-Restaurant Cart** | Order from multiple restaurants in one session      | ✅ Complete |
| **Payments**              | Stripe + Cash on Delivery                           | ✅ Complete |
| **Nightly Rescue**        | 50%+ discounted items with countdown timer          | ✅ Complete |
| **Reviews**               | Multi-dimensional ratings with restaurant responses | ✅ Complete |
| **Favorites**             | Save favorite restaurants                           | ✅ Complete |
| **Search & Filters**      | Search by cuisine, rating, price                    | ✅ Complete |
| **Coupons**               | Discount system with validation                     | ✅ Complete |
| **Advertisements**        | Ad system with admin approval                       | ✅ Complete |
| **Support Tickets**       | Support tickets with conversations                  | ✅ Complete |
| **Image Upload**          | UploadThing for menus and profiles                  | ✅ Complete |
| **Email**                 | Resend for order confirmations and password reset   | ✅ Complete |
| **Restaurant Dashboard**  | Menu, orders, and analytics management              | ✅ Complete |
| **Admin Panel**           | User, ad, and coupon management                     | ✅ Complete |

### 5.2 Partial Features 🟡

| Feature                 | Current State                         | Required                            |
| ----------------------- | ------------------------------------- | ----------------------------------- |
| **Live Order Tracking** | UI complete with mock data            | WebSocket for live courier location |
| **Push Notifications**  | Firebase configured, FCM token stored | Backend trigger for notifications   |

### 5.3 Incomplete Features 🔴

| Feature                    | Priority | Description                    |
| -------------------------- | -------- | ------------------------------ |
| **Unit Tests**             | High     | Jest + Testing Library         |
| **E2E Tests**              | High     | Playwright                     |
| **CI/CD Pipeline**         | High     | GitHub Actions                 |
| **Health Check Endpoints** | High     | For monitoring                 |
| **Mobile App**             | Medium   | React Native                   |
| **Courier App**            | Medium   | Dedicated interface            |
| **AI Recommendations**     | Low      | Personalized suggestions       |
| **Subscription Model**     | Low      | RePlate Plus for free delivery |
| **Loyalty Points**         | Low      | Earn points per order          |
| **Referral Program**       | Low      | Invite friends                 |
| **Multi-language Support** | Low      | i18n for Turkish/English       |

---

## 6. API Endpoints

### 6.1 API Endpoints List (37+ endpoints)

#### Authentication

| Method | Endpoint                    | Description      |
| ------ | --------------------------- | ---------------- |
| POST   | `/api/auth/[...nextauth]`   | NextAuth handler |
| PATCH  | `/api/auth/change-password` | Change password  |

#### User

| Method | Endpoint              | Description        |
| ------ | --------------------- | ------------------ |
| GET    | `/api/user/profile`   | Get user profile   |
| PATCH  | `/api/user/profile`   | Update profile     |
| DELETE | `/api/user/profile`   | Delete account     |
| POST   | `/api/user/fcm-token` | Register FCM token |

#### Orders

| Method | Endpoint                | Description         |
| ------ | ----------------------- | ------------------- |
| GET    | `/api/orders`           | Get user orders     |
| GET    | `/api/orders/[orderId]` | Get specific order  |
| PATCH  | `/api/orders/[orderId]` | Update order status |
| POST   | `/api/checkout`         | Create new order    |

#### Restaurants

| Method | Endpoint                      | Description                  |
| ------ | ----------------------------- | ---------------------------- |
| GET    | `/api/restaurant/[id]`        | Restaurant details with menu |
| GET    | `/api/restaurant/orders`      | Restaurant orders            |
| PATCH  | `/api/restaurant/orders`      | Update order status          |
| GET    | `/api/restaurant/analytics`   | Restaurant analytics         |
| POST   | `/api/restaurant/rescue-mode` | Toggle rescue mode           |
| POST   | `/api/restaurant/ad-requests` | Submit ad request            |

#### Search & Rescue

| Method | Endpoint      | Description                     |
| ------ | ------------- | ------------------------------- |
| GET    | `/api/search` | Search restaurants with filters |
| GET    | `/api/rescue` | Get active rescue items         |
| POST   | `/api/rescue` | Claim a rescue item             |

#### Reviews & Favorites

| Method | Endpoint                        | Description          |
| ------ | ------------------------------- | -------------------- |
| GET    | `/api/reviews?restaurantId=xxx` | Restaurant reviews   |
| POST   | `/api/reviews`                  | Add review           |
| GET    | `/api/favorites`                | Favorite restaurants |
| POST   | `/api/favorites`                | Toggle favorite      |

#### Coupons & Ads

| Method | Endpoint                | Description           |
| ------ | ----------------------- | --------------------- |
| GET    | `/api/coupons`          | Get available coupons |
| POST   | `/api/coupons/validate` | Validate coupon       |
| GET    | `/api/ads`              | Get active ads        |

#### Support

| Method | Endpoint                     | Description           |
| ------ | ---------------------------- | --------------------- |
| GET    | `/api/support/tickets`       | User tickets          |
| POST   | `/api/support/tickets`       | Create ticket         |
| GET    | `/api/support/conversations` | Conversation messages |

#### Admin (Admin only)

| Method    | Endpoint             | Description             |
| --------- | -------------------- | ----------------------- |
| GET       | `/api/admin/users`   | Get users               |
| PATCH     | `/api/admin/users`   | Update user status/role |
| GET       | `/api/admin/ads`     | Get ad requests         |
| PATCH     | `/api/admin/ads`     | Approve/reject          |
| GET/POST  | `/api/admin/coupons` | Manage coupons          |
| GET/PATCH | `/api/admin/support` | Manage tickets          |
| GET       | `/api/admin/logs`    | Audit logs              |

#### Webhooks

| Method | Endpoint               | Description           |
| ------ | ---------------------- | --------------------- |
| POST   | `/api/webhooks/stripe` | Receive Stripe events |

### 6.2 Server Actions

```typescript
// src/lib/actions/auth.ts
loginAction(prevState, formData); // Login
registerAction(prevState, formData); // Registration
logoutAction(); // Logout

// src/lib/actions/password-reset.ts
forgotPasswordAction(prevState, formData); // Request reset
resetPasswordAction(prevState, formData); // Reset password

// src/lib/actions/support.ts
createTicketAction(prevState, formData); // Create support ticket
```

---

## 7. Security

### 7.1 Implemented Security Measures

| Measure                      | Implementation                 | Description                    |
| ---------------------------- | ------------------------------ | ------------------------------ |
| **Password Hashing**         | bcrypt (cost 10-12)            | Secure encryption              |
| **CSRF Protection**          | Built into Server Actions      | Automatic protection           |
| **Rate Limiting**            | IP-based (10 req/min for auth) | Attack prevention              |
| **Role Verification**        | Middleware + API-level         | Multi-layered                  |
| **Input Validation**         | Zod schemas                    | Strict validation              |
| **SQL Injection Prevention** | Prisma parameterized queries   | Automatic protection           |
| **Audit Logs**               | AuditLog model (Append-only)   | Track admin actions            |
| **server-only Protection**   | `import 'server-only'`         | Prevent code leakage to client |

### 7.2 Rate Limiting Implementation

```typescript
// src/lib/rate-limit.ts
const store = new Map<string, { count: number; resetTime: number }>();

export function rateLimit(
  ip: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const record = store.get(ip);

  if (!record || now > record.resetTime) {
    store.set(ip, { count: 1, resetTime: now + windowMs });
    return true;
  }

  if (record.count >= limit) return false;
  record.count++;
  return true;
}
```

### 7.3 Input Validation (Zod)

```typescript
// src/lib/validations.ts
export const registerSchema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
    phoneNumber: z
      .string()
      .min(10, "Phone number must be at least 10 digits")
      .regex(
        /^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/,
        "Invalid phone number",
      ),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Must contain uppercase letter")
      .regex(/[0-9]/, "Must contain number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });
```

### 7.4 Required Security Improvements

1. **Enforce HTTPS** - In Production
2. **CSP Headers** - Content Security Policy
3. **Advanced Rate Limiting** - Redis for Distributed systems
4. **2FA** - Two-Factor Authentication
5. **Session Invalidation** - On password change
6. **Password History** - Prevent password reuse

---

## 8. External Integrations

### 8.1 Stripe (Payments)

#### Setup

```env
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxx
```

#### Test Cards

| Card      | Number              |
| --------- | ------------------- |
| Success   | 4242 4242 4242 4242 |
| Decline   | 4000 0000 0000 0002 |
| 3D Secure | 4000 0027 6000 3184 |

#### Testing Webhooks Locally

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

#### For Production

1. Complete business verification in Stripe
2. Switch to Live keys (pk_live_xxx, sk_live_xxx)
3. Add webhook endpoint in Stripe dashboard

---

### 8.2 Mapbox (Maps)

#### Setup

```env
NEXT_PUBLIC_MAPBOX_TOKEN=pk.xxxxxxxxxxxx
```

#### Getting the Key

1. Create account: https://account.mapbox.com
2. Copy Access token from Dashboard

#### Free Tier

- 50,000 map loads/month
- 100,000 Geocoding requests/month
- 100,000 Directions requests/month

#### Implemented Components

- `TrackingMap.tsx` - Live order tracking
- `useCourierSimulation.ts` - Courier movement simulation

---

### 8.3 Resend (Email)

#### Development Mode

```env
RESEND_API_KEY=re_xxxxxxxxxxxx
RESEND_FROM_EMAIL=onboarding@resend.dev
```

> Note: In development mode, emails only go to your verified email

#### Production Mode

1. Add domain: https://resend.com/domains
2. Add DNS records (SPF, DKIM)
3. Wait for verification (1-24 hours)
4. Update `.env`:

```env
RESEND_FROM_EMAIL=RePlate <noreply@yourdomain.com>
```

#### Implemented Emails

- Order confirmation
- Password reset
- (Planned) Marketing emails

---

### 8.4 Firebase (Push Notifications)

#### Setup

```env
NEXT_PUBLIC_FIREBASE_API_KEY=xxx
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=xxx.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=xxx
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=xxx.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=xxx
NEXT_PUBLIC_FIREBASE_APP_ID=xxx
NEXT_PUBLIC_FIREBASE_VAPID_KEY=xxx
```

#### Setup Steps

1. Create project: https://console.firebase.google.com
2. Enable Cloud Messaging
3. Get VAPID Key from: Project Settings → Cloud Messaging → Web Push certificates
4. Update `public/firebase-messaging-sw.js` with your config

#### Status

- ✅ Configuration ready
- ✅ FCM token storage
- ❌ Backend trigger for notifications (required)

---

### 8.5 UploadThing (File Upload)

#### Setup

```env
UPLOADTHING_SECRET=sk_live_xxxxxxxxxxxx
UPLOADTHING_APP_ID=xxxxxxxxxxxx
```

#### Getting Keys

1. Create account: https://uploadthing.com/dashboard
2. Create new app
3. Copy keys

#### Free Tier

- 2GB storage
- 2GB bandwidth/month
- Automatic image optimization

#### Configured Routes

| Route              | Access                 | Max Size |
| ------------------ | ---------------------- | -------- |
| `menuItemImage`    | Restaurant owners only | 4MB      |
| `profilePicture`   | Any authenticated user | 4MB      |
| `restaurantBanner` | Restaurant owners only | 4MB      |

---

## 9. Incomplete Features

### 9.1 Technical Features Required for Production

#### 1. Testing (Priority: Very High)

```bash
# Install required libraries
npm install -D jest @testing-library/react @testing-library/jest-dom playwright
```

**Required:**

- [ ] Unit tests for Server Actions
- [ ] Unit tests for Utility functions
- [ ] Integration tests for API routes
- [ ] E2E tests for core scenarios:
  - Registration and login
  - Add to cart and checkout
  - Restaurant menu management
  - Admin panel

#### 2. CI/CD Pipeline (Priority: High)

```yaml
# .github/workflows/ci.yml
name: CI/CD Pipeline
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npm run lint
      - run: npm run test
      - run: npm run build

  deploy:
    needs: test
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    steps:
      # Deploy to Vercel or other server
```

#### 3. Health Check Endpoints (Priority: High)

```typescript
// src/app/api/health/route.ts
export async function GET() {
  const checks = {
    database: await checkDatabase(),
    redis: await checkRedis(),
    stripe: await checkStripe(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
  };

  const isHealthy = Object.values(checks).every((c) => c.status === "ok");

  return Response.json(checks, {
    status: isHealthy ? 200 : 503,
  });
}
```

#### 4. Live Order Tracking (Priority: Medium)

**Current State:** UI complete with simulation

**Required:**

```typescript
// WebSocket server for live tracking
import { Server } from "socket.io";

io.on("connection", (socket) => {
  socket.on("courier:location:update", (data) => {
    // Update courier location in DB
    // Broadcast to customer
    io.to(`order:${data.orderId}`).emit("location:updated", data);
  });
});
```

#### 5. Push Notification Sending (Priority: Medium)

```typescript
// src/lib/notifications.ts
import admin from "firebase-admin";

export async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.fcmToken) return;

  await admin.messaging().send({
    token: user.fcmToken,
    notification: { title, body },
    data: {
      /* additional data */
    },
  });
}

// Usage on order status change
await sendPushNotification(
  order.customerId,
  "Order Update",
  "Your order is ready for delivery!",
);
```

---

## 10. Complete Implementation Guide for Required Features

### 10.1 Testing with Jest + Playwright (Complete Implementation)

#### Step 1: Install Dependencies

```bash
# Jest & Testing Library
npm install -D jest @jest/globals ts-jest @types/jest
npm install -D @testing-library/react @testing-library/jest-dom @testing-library/user-event
npm install -D jest-environment-jsdom

# Playwright
npm install -D @playwright/test
npx playwright install
```

#### Step 2: Jest Configuration

```javascript
// jest.config.js
const nextJest = require("next/jest");

const createJestConfig = nextJest({
  dir: "./",
});

const customJestConfig = {
  setupFilesAfterEnv: ["<rootDir>/jest.setup.js"],
  testEnvironment: "jest-environment-jsdom",
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testPathIgnorePatterns: [
    "<rootDir>/node_modules/",
    "<rootDir>/.next/",
    "<rootDir>/e2e/",
  ],
  collectCoverageFrom: [
    "src/**/*.{js,jsx,ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/index.ts",
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70,
    },
  },
};

module.exports = createJestConfig(customJestConfig);
```

```javascript
// jest.setup.js
import "@testing-library/jest-dom";

// Mock next/navigation
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

// Mock next-auth
jest.mock("next-auth", () => ({
  auth: jest.fn(() => Promise.resolve(null)),
}));
```

#### Step 3: Playwright Configuration

```typescript
// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",

  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
    { name: "Mobile Chrome", use: { ...devices["Pixel 5"] } },
    { name: "Mobile Safari", use: { ...devices["iPhone 12"] } },
  ],

  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
```

#### Step 4: Complete Test Examples

```typescript
// __tests__/unit/lib/validations.test.ts
import { registerSchema, loginSchema } from "@/lib/validations";

describe("Validation Schemas", () => {
  describe("registerSchema", () => {
    const validData = {
      name: "John Doe",
      email: "test@example.com",
      phoneNumber: "+905551234567",
      password: "SecurePass123!",
      confirmPassword: "SecurePass123!",
    };

    it("should accept valid registration data", () => {
      const result = registerSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it("should reject passwords without uppercase", () => {
      const result = registerSchema.safeParse({
        ...validData,
        password: "weakpassword123",
        confirmPassword: "weakpassword123",
      });
      expect(result.success).toBe(false);
    });

    it("should reject mismatched passwords", () => {
      const result = registerSchema.safeParse({
        ...validData,
        confirmPassword: "DifferentPass123!",
      });
      expect(result.success).toBe(false);
    });
  });
});
```

```typescript
// e2e/auth.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Authentication Flow", () => {
  test("should register a new user", async ({ page }) => {
    await page.goto("/register");

    await page.fill('[name="name"]', "Test User");
    await page.fill('[name="email"]', `test${Date.now()}@example.com`);
    await page.fill('[name="phoneNumber"]', "+905551234567");
    await page.fill('[name="password"]', "SecurePass123!");
    await page.fill('[name="confirmPassword"]', "SecurePass123!");

    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/(|verify-email)/);
  });

  test("should login with valid credentials", async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "Password123!");
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/");
    await expect(page.locator('[data-testid="user-menu"]')).toBeVisible();
  });
});
```

```typescript
// e2e/checkout.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Checkout Flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "Password123!");
    await page.click('button[type="submit"]');
    await page.waitForURL("/");
  });

  test("complete order from browse to confirmation", async ({ page }) => {
    await page.goto("/restaurants");
    await page.click('[data-testid="restaurant-card"]:first-child');
    await page.click(
      '[data-testid="menu-item"]:first-child [data-testid="add-to-cart"]',
    );
    await page.goto("/cart");

    await expect(page.locator('[data-testid="cart-item"]')).toHaveCount(1);

    await page.click('[data-testid="checkout-btn"]');
    await page.fill('[name="address"]', "123 Test Street");
    await page.click('[data-testid="payment-cash"]');
    await page.click('[data-testid="place-order-btn"]');

    await expect(page.locator('[data-testid="order-success"]')).toBeVisible();
  });
});
```

#### Step 5: Add Scripts to package.json

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:all": "npm run test && npm run test:e2e"
  }
}
```

---

### 10.2 CI/CD Pipeline (Complete GitHub Actions)

```yaml
# .github/workflows/ci.yml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

env:
  NODE_VERSION: "20"
  DATABASE_URL: postgresql://test:test@localhost:5432/replate_test

jobs:
  lint:
    name: Lint & Type Check
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci
      - run: npm run lint
      - run: npx tsc --noEmit

  test:
    name: Unit & Integration Tests
    runs-on: ubuntu-latest
    needs: lint
    services:
      postgres:
        image: postgres:15-alpine
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: replate_test
        ports:
          - 5432:5432
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci
      - run: npx prisma generate
      - run: npx prisma db push
      - run: npm run test -- --coverage

  e2e:
    name: E2E Tests
    runs-on: ubuntu-latest
    needs: test
    services:
      postgres:
        image: postgres:15-alpine
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: replate_test
        ports:
          - 5432:5432
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx prisma generate && npx prisma db push
      - run: npm run db:seed
      - run: npm run build
        env:
          AUTH_SECRET: test-secret
      - run: npm run test:e2e

  deploy:
    name: Deploy to Production
    runs-on: ubuntu-latest
    needs: [test, e2e]
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: "--prod"
```

---

### 10.3 Health Check Endpoints (Complete Implementation)

```typescript
// src/app/api/health/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

async function checkDatabase() {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { status: "ok", latency: Date.now() - start };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "DB failed",
    };
  }
}

function checkMemory() {
  const { heapUsed, heapTotal } = process.memoryUsage();
  const usagePercent = (heapUsed / heapTotal) * 100;
  return usagePercent > 90
    ? { status: "error", message: `High memory: ${usagePercent.toFixed(1)}%` }
    : { status: "ok", message: `Memory: ${usagePercent.toFixed(1)}%` };
}

export async function GET() {
  const [database, memory] = await Promise.all([
    checkDatabase(),
    Promise.resolve(checkMemory()),
  ]);

  const checks = { database, memory };
  const isHealthy = Object.values(checks).every((c) => c.status === "ok");

  return NextResponse.json(
    {
      status: isHealthy ? "healthy" : "unhealthy",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      checks,
    },
    { status: isHealthy ? 200 : 503 },
  );
}
```

```typescript
// src/app/api/health/ready/route.ts - Readiness probe
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ready: true });
  } catch {
    return NextResponse.json({ ready: false }, { status: 503 });
  }
}

// src/app/api/health/live/route.ts - Liveness probe
export async function GET() {
  return NextResponse.json({ alive: true, uptime: process.uptime() });
}
```

---

### 10.4 Push Notifications (Complete Firebase Admin Implementation)

```typescript
// src/lib/firebase-admin.ts
import admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

export const messaging = admin.messaging();
```

```typescript
// src/lib/notifications.ts
import { messaging } from "./firebase-admin";
import { prisma } from "./prisma";

export type NotificationType =
  | "ORDER_CONFIRMED"
  | "ORDER_PREPARING"
  | "ORDER_READY"
  | "ORDER_PICKED_UP"
  | "ORDER_DELIVERED"
  | "ORDER_CANCELLED"
  | "NEW_ORDER"
  | "RESCUE_ACTIVE"
  | "PROMOTION";

export async function sendPushNotification(
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  data?: Record<string, string>,
) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { fcmToken: true },
  });

  if (!user?.fcmToken) return { success: false };

  try {
    const response = await messaging.send({
      token: user.fcmToken,
      notification: { title, body },
      data: { type, ...data },
      android: { priority: "high" },
      apns: { payload: { aps: { badge: 1, sound: "default" } } },
    });

    await prisma.notification.create({
      data: { userId, type, title, body, data, isRead: false },
    });

    return { success: true, messageId: response };
  } catch (error) {
    if (error instanceof Error && error.message.includes("not-registered")) {
      await prisma.user.update({
        where: { id: userId },
        data: { fcmToken: null },
      });
    }
    return { success: false, error };
  }
}

export async function notifyOrderStatusChange(
  orderId: string,
  newStatus: string,
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { customer: true, restaurant: true },
  });

  if (!order) return;

  const messages: Record<string, { title: string; body: string }> = {
    CONFIRMED: {
      title: "Order Confirmed ✅",
      body: `${order.restaurant.name} confirmed your order`,
    },
    PREPARING: {
      title: "Preparing Your Order 👨‍🍳",
      body: "Your food is being prepared",
    },
    PICKED_UP: {
      title: "Courier On The Way 🛵",
      body: "Your order is on the way!",
    },
    DELIVERED: {
      title: "Delivered! 🎉",
      body: "Enjoy your meal! Please rate your experience",
    },
  };

  const msg = messages[newStatus];
  if (msg) {
    await sendPushNotification(
      order.customerId,
      `ORDER_${newStatus}` as NotificationType,
      msg.title,
      msg.body,
      { orderId, orderNumber: order.orderNumber },
    );
  }
}
```

---

### 10.5 Live Courier Tracking (Complete WebSocket Implementation)

```typescript
// src/lib/socket-server.ts
import { Server as HTTPServer } from "http";
import { Server as SocketServer } from "socket.io";
import { prisma } from "./prisma";

interface CourierLocation {
  courierId: string;
  orderId: string;
  latitude: number;
  longitude: number;
  heading: number;
  speed: number;
}

let io: SocketServer | null = null;

export function initSocketServer(httpServer: HTTPServer) {
  io = new SocketServer(httpServer, {
    cors: { origin: process.env.NEXT_PUBLIC_APP_URL, methods: ["GET", "POST"] },
  });

  io.on("connection", (socket) => {
    socket.on("order:subscribe", (orderId) => socket.join(`order:${orderId}`));
    socket.on("order:unsubscribe", (orderId) =>
      socket.leave(`order:${orderId}`),
    );

    socket.on("courier:location:update", async (data: CourierLocation) => {
      await prisma.courierLocation.upsert({
        where: { orderId: data.orderId },
        create: data,
        update: { ...data, updatedAt: new Date() },
      });

      const eta = await calculateETA(data);
      io?.to(`order:${data.orderId}`).emit("location:updated", data);
      io?.to(`order:${data.orderId}`).emit("eta:updated", {
        orderId: data.orderId,
        eta,
      });
    });
  });

  return io;
}

async function calculateETA(location: CourierLocation): Promise<number> {
  const order = await prisma.order.findUnique({
    where: { id: location.orderId },
    select: { deliveryLatitude: true, deliveryLongitude: true },
  });

  if (!order?.deliveryLatitude) return 0;

  // Haversine formula for distance
  const R = 6371;
  const dLat = ((order.deliveryLatitude - location.latitude) * Math.PI) / 180;
  const dLon = ((order.deliveryLongitude - location.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((location.latitude * Math.PI) / 180) *
      Math.cos((order.deliveryLatitude * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  const distance = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.ceil((distance / (location.speed || 30)) * 60);
}
```

```typescript
// src/presentation/hooks/useLiveTracking.ts
"use client";
import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

interface CourierLocation {
  latitude: number;
  longitude: number;
  heading: number;
}

export function useLiveTracking(orderId: string) {
  const [location, setLocation] = useState<CourierLocation | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = io(process.env.NEXT_PUBLIC_APP_URL!);

    socket.on("connect", () => {
      setIsConnected(true);
      socket.emit("order:subscribe", orderId);
    });

    socket.on("disconnect", () => setIsConnected(false));
    socket.on("location:updated", setLocation);
    socket.on("eta:updated", (data) => setEta(data.eta));

    return () => {
      socket.emit("order:unsubscribe", orderId);
      socket.disconnect();
    };
  }, [orderId]);

  return { location, eta, isConnected };
}
```

```prisma
// Add to prisma/schema.prisma
model CourierLocation {
  id        String   @id @default(cuid())
  orderId   String   @unique
  courierId String
  latitude  Float
  longitude Float
  heading   Float    @default(0)
  speed     Float    @default(0)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  order   Order          @relation(fields: [orderId], references: [id], onDelete: Cascade)
  courier CourierProfile @relation(fields: [courierId], references: [id])

  @@map("courier_locations")
}
```

---

## 11. Completion Roadmap

### 10.1 Phase 1: Production Readiness (1-2 weeks)

| Task                              | Estimated Time | Priority |
| --------------------------------- | -------------- | -------- |
| Set up Jest and Testing Library   | 4 hours        | High     |
| Write Unit tests for auth actions | 8 hours        | High     |
| Write Unit tests for validations  | 4 hours        | High     |
| Set up Playwright                 | 4 hours        | High     |
| Write E2E tests for core flows    | 16 hours       | High     |
| Set up GitHub Actions CI/CD       | 4 hours        | High     |
| Add Health Check endpoints        | 2 hours        | High     |
| Configure CSP headers             | 2 hours        | High     |

### 10.2 Phase 2: Integrations (1 week)

| Task                                 | Estimated Time | Priority |
| ------------------------------------ | -------------- | -------- |
| Enable push notification sending     | 8 hours        | Medium   |
| Live courier tracking (WebSocket)    | 16 hours       | Medium   |
| Complete Stripe Webhooks integration | 8 hours        | Medium   |

### 10.3 Phase 3: Enhancements (1-2 weeks)

| Task                           | Estimated Time | Priority |
| ------------------------------ | -------------- | -------- |
| Order scheduling               | 8 hours        | Medium   |
| Quick reorder                  | 4 hours        | Medium   |
| Restaurant analytics dashboard | 16 hours       | Medium   |
| Export orders PDF/CSV          | 8 hours        | Low      |

---

## 11. Testing Strategy

### 11.1 Proposed Test Structure

```
__tests__/
├── unit/
│   ├── lib/
│   │   ├── validations.test.ts
│   │   ├── utils.test.ts
│   │   └── rate-limit.test.ts
│   ├── actions/
│   │   ├── auth.test.ts
│   │   └── password-reset.test.ts
│   └── components/
│       ├── Button.test.tsx
│       └── Card.test.tsx
├── integration/
│   ├── api/
│   │   ├── auth.test.ts
│   │   ├── orders.test.ts
│   │   └── checkout.test.ts
│   └── stores/
│       └── cartStore.test.ts
└── e2e/
    ├── auth.spec.ts
    ├── checkout.spec.ts
    ├── restaurant-dashboard.spec.ts
    └── admin-panel.spec.ts
```

### 11.2 Test Examples

#### Unit Test - Validations

```typescript
// __tests__/unit/lib/validations.test.ts
import { registerSchema } from "@/lib/validations";

describe("registerSchema", () => {
  it("should reject weak passwords", () => {
    const result = registerSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      phoneNumber: "+905551234567",
      password: "123456",
      confirmPassword: "123456",
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: ["password"] }),
    );
  });

  it("should accept valid registration data", () => {
    const result = registerSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      phoneNumber: "+905551234567",
      password: "SecurePass123",
      confirmPassword: "SecurePass123",
    });

    expect(result.success).toBe(true);
  });
});
```

#### E2E Test - Checkout Flow

```typescript
// __tests__/e2e/checkout.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Checkout Flow", () => {
  test("complete order from cart to confirmation", async ({ page }) => {
    // Login
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "password");
    await page.click('button[type="submit"]');

    // Go to restaurant and add item
    await page.goto("/restaurants/test-restaurant");
    await page.click('[data-testid="add-to-cart-btn"]');

    // Go to cart
    await page.goto("/cart");
    expect(await page.locator('[data-testid="cart-item"]').count()).toBe(1);

    // Proceed to checkout
    await page.click('[data-testid="checkout-btn"]');
    await page.fill('[name="address"]', "123 Test Street");
    await page.click('[data-testid="place-order-btn"]');

    // Verify confirmation
    await expect(
      page.locator('[data-testid="order-confirmation"]'),
    ).toBeVisible();
  });
});
```

### 11.3 Run Commands

```bash
# Unit tests
npm run test

# Unit tests with coverage
npm run test:coverage

# E2E tests
npm run test:e2e

# E2E tests with UI
npm run test:e2e:ui
```

---

## 12. Deployment Guide

### 12.1 Deploy to Vercel (Recommended)

```bash
# 1. Install Vercel CLI
npm i -g vercel

# 2. Link to project
vercel link

# 3. Set environment variables
vercel env add DATABASE_URL
vercel env add AUTH_SECRET
# ... other variables

# 4. Deploy
vercel --prod
```

### 12.2 Deploy with Docker

```bash
# Build image
docker build -t replate .

# Run container
docker run -p 3000:3000 \
  -e DATABASE_URL="..." \
  -e AUTH_SECRET="..." \
  replate
```

#### Docker Compose (with PostgreSQL)

```yaml
# docker-compose.yml
version: "3.8"
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://replate:replate_secret@db:5432/replate
      - AUTH_SECRET=${AUTH_SECRET}
    depends_on:
      - db

  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_USER=replate
      - POSTGRES_PASSWORD=replate_secret
      - POSTGRES_DB=replate
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

### 12.3 Pre-Deployment Checklist

- [ ] All tests passing
- [ ] Build succeeds without errors
- [ ] Production environment variables set
- [ ] Production database configured (Supabase/Neon/Railway)
- [ ] Stripe in Live mode
- [ ] Resend domain verified
- [ ] HTTPS enabled
- [ ] Rate Limiting configured (Redis for Distributed)
- [ ] Monitoring set up (Sentry/LogRocket)
- [ ] Automatic database backup

---

## 13. Environment Variables

### 13.1 Complete Template (.env.example)

```env
# =============================================================================
# Database
# =============================================================================
DATABASE_URL="postgresql://replate:replate_secret_2024@localhost:5432/replate?schema=public"

# =============================================================================
# Authentication (NextAuth)
# =============================================================================
AUTH_SECRET="generate-with-openssl-rand-base64-32"
AUTH_URL="http://localhost:3000"
AUTH_TRUST_HOST=true

# =============================================================================
# Stripe (Payments)
# =============================================================================
STRIPE_SECRET_KEY="sk_test_xxx"
STRIPE_PUBLISHABLE_KEY="pk_test_xxx"
STRIPE_WEBHOOK_SECRET="whsec_xxx"

# =============================================================================
# Resend (Email)
# =============================================================================
RESEND_API_KEY="re_xxx"
RESEND_FROM_EMAIL="onboarding@resend.dev"
# For production: RESEND_FROM_EMAIL="RePlate <noreply@yourdomain.com>"

# =============================================================================
# Mapbox (Maps)
# =============================================================================
NEXT_PUBLIC_MAPBOX_TOKEN="pk.xxx"

# =============================================================================
# UploadThing (File Upload)
# =============================================================================
UPLOADTHING_SECRET="sk_live_xxx"
UPLOADTHING_APP_ID="xxx"

# =============================================================================
# Firebase (Push Notifications)
# =============================================================================
NEXT_PUBLIC_FIREBASE_API_KEY=""
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=""
NEXT_PUBLIC_FIREBASE_PROJECT_ID=""
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=""
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=""
NEXT_PUBLIC_FIREBASE_APP_ID=""
NEXT_PUBLIC_FIREBASE_VAPID_KEY=""

# Firebase Admin (Server-side)
FIREBASE_PROJECT_ID=""
FIREBASE_PRIVATE_KEY=""
FIREBASE_CLIENT_EMAIL=""

# =============================================================================
# Application
# =============================================================================
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_APP_NAME="RePlate"
```

### 13.2 Generating AUTH_SECRET

```bash
# Linux/Mac
openssl rand -base64 32

# Windows (PowerShell)
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
```

### 13.3 Production Database Services

| Service                                | Free Tier | Notes             |
| -------------------------------------- | --------- | ----------------- |
| [Supabase](https://supabase.com)       | 500MB     | Best for starters |
| [Neon](https://neon.tech)              | 512MB     | Serverless        |
| [Railway](https://railway.app)         | $5 credit | Easy deploy       |
| [PlanetScale](https://planetscale.com) | 5GB       | MySQL only        |

---

## 📝 Summary

### Production Ready ✅

1. **Complete Infrastructure** - Next.js 16, Prisma 7, PostgreSQL
2. **Authentication System** - NextAuth v5 with JWT
3. **Role System** - Customer, Restaurant Owner, Courier, Admin
4. **Shopping Cart** - Multi-restaurant with Zustand
5. **Order System** - From creation to delivery
6. **Nightly Rescue** - Core feature
7. **Payments** - Stripe + Cash on Delivery
8. **Email** - Resend
9. **File Upload** - UploadThing
10. **UI/UX** - Modern responsive design

### Needs Completion Before Deployment ❌

1. **Testing** - Unit, Integration, E2E
2. **CI/CD Pipeline** - GitHub Actions
3. **Health Check** - For monitoring
4. **Firebase Notifications** - Actual sending
5. **Live Tracking** - WebSocket
6. **Security Headers** - CSP, HSTS

---

> **This document represents the complete state of the project and can be used as a reference for any developer to work on or complete the project.**
