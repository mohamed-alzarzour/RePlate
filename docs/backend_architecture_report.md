# RePlate Backend Architecture Report

## A Comprehensive Technical Analysis for Academic Documentation

**Platform:** RePlate - Food Delivery & Nightly Rescue  
**Stack:** Next.js 15 (App Router), Prisma 7, PostgreSQL, NextAuth.js v5  
**Date:** January 2026

---

## 1. System Architecture Overview

### 1.1 Technology Stack

RePlate is built on a modern, full-stack TypeScript architecture:

| Layer              | Technology                         | Purpose                               |
| ------------------ | ---------------------------------- | ------------------------------------- |
| **Frontend**       | Next.js 15 (App Router)            | React-based UI with Server Components |
| **API Layer**      | Server Actions + REST API Routes   | Hybrid data fetching strategy         |
| **ORM**            | Prisma 7 with `@prisma/adapter-pg` | Type-safe database access             |
| **Database**       | PostgreSQL (Neon)                  | Relational data storage               |
| **Authentication** | NextAuth.js v5 (Auth.js)           | JWT-based session management          |
| **Validation**     | Zod                                | Runtime type validation               |
| **Email**          | Resend API                         | Transactional emails                  |
| **File Upload**    | UploadThing                        | Media handling                        |

### 1.2 Server Actions vs REST API Routes

RePlate employs a **hybrid API strategy**:

**Server Actions** (Primary for mutations):

```typescript
// Located in: src/lib/actions/
'use server';
import 'server-only';

export async function registerAction(prevState, formData) {
  // Direct database access, no HTTP overhead
  const user = await prisma.user.create({...});
}
```

**REST API Routes** (For complex queries/external integrations):

```typescript
// Located in: src/app/api/
export async function GET(request: NextRequest) {
  // Traditional REST endpoints for search, filtering, etc.
}
```

**Rationale:**

- Server Actions reduce client-server round trips
- Direct database access without HTTP serialization
- Built-in CSRF protection via Next.js
- REST APIs remain for public endpoints and complex queries

### 1.3 The `server-only` Protection Pattern

```typescript
import "server-only"; // Enforces server-side execution
```

This import:

- **Build-time guard**: Throws error if accidentally imported in client bundle
- **Prevents credential exposure**: Database connections, API keys never reach client
- **Code splitting enforcement**: Ensures sensitive logic stays server-side

---

## 2. Database Schema & Relationships

### 2.1 Entity-Relationship Analysis

The schema contains **30+ models** organized into functional domains:

```
┌─────────────────────────────────────────────────────────────────┐
│                     CORE ENTITIES                               │
├─────────────────────────────────────────────────────────────────┤
│  User ──┬── Restaurant ──┬── MenuItem ──┬── Order              │
│         │                │              │                       │
│         ├── Address      ├── MenuCategory                       │
│         ├── Review       ├── Offer                              │
│         ├── Favorite     └── NightlyRescueItem                  │
│         └── SupportTicket                                       │
├─────────────────────────────────────────────────────────────────┤
│                  MARKETING & ADS                                │
├─────────────────────────────────────────────────────────────────┤
│  AdRequest ────────────> Ad (after approval)                    │
│  Coupon                  Offer                                  │
├─────────────────────────────────────────────────────────────────┤
│                  SUPPORT SYSTEM                                 │
├─────────────────────────────────────────────────────────────────┤
│  SupportTicket ────> TicketMessage                              │
│  SupportConversation (real-time chat)                           │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Key Relationships Deep Dive

#### **User ↔ Restaurant (Dual Relationship)**

```prisma
model User {
  // As OWNER (1:N) - Business relationship
  ownedRestaurants  Restaurant[]

  // As CUSTOMER (M:N via Favorite) - Consumer relationship
  favorites         Favorite[]
  orders            Order[] @relation("CustomerOrders")
}

model Restaurant {
  ownerId String
  owner   User @relation(fields: [ownerId], references: [id])
}
```

This dual relationship enables:

- Restaurant owners managing multiple establishments
- Customers favoriting restaurants for quick access
- Clear separation of business vs consumer roles

#### **Order → Restaurant + User (Multi-party Transaction)**

```prisma
model Order {
  customerId   String
  restaurantId String
  courierId    String?

  customer     User       @relation("CustomerOrders", ...)
  restaurant   Restaurant @relation(...)
  courier      User?      @relation("CourierDeliveries", ...)

  items        OrderItem[]
  statusHistory OrderStatusHistory[]
}
```

The Order model acts as a **transaction hub** connecting:

- Customer (who places the order)
- Restaurant (who fulfills the order)
- Courier (who delivers - optional for pickup orders)

#### **AdRequest → Ad (Approval Workflow)**

```prisma
model AdRequest {
  id              String @id
  restaurantId    String
  title           String
  content         String
  requestedRegion String
  status          AdRequestStatus @default(PENDING) // PENDING|APPROVED|REJECTED
  adminComment    String?
}

model Ad {
  id        String @id
  title     String
  imageUrl  String
  region    String      // Final targeting
  city      String?     // City-level targeting
  startDate DateTime
  endDate   DateTime
  price     Float       // Admin-set pricing
  isActive  Boolean
}
```

**Workflow:**

1. Restaurant submits `AdRequest` with desired region
2. Admin reviews in `/admin/ads`
3. On approval: Admin sets price, dates, and creates `Ad` record
4. `Ad` appears on homepage based on location targeting

#### **SupportConversation Structure**

```prisma
model SupportConversation {
  userId    String
  adminId   String?
  issueType SupportConversationIssueType // ACCOUNT|ORDER|PAYMENT|COUPON|OTHER
  status    SupportConversationStatus    // OPEN|CLOSED

  user   User  @relation("UserConversations", ...)
  admin  User? @relation("AdminConversations", ...)
}
```

Supports bi-directional chat between users and admins with categorized issue types.

### 2.3 Complete Enum Reference

| Category       | Enum              | Values                                                                                                                   |
| -------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Users**      | `UserRole`        | `CUSTOMER`, `RESTAURANT_OWNER`, `COURIER`, `ADMIN`                                                                       |
| **Users**      | `VehicleType`     | `BICYCLE`, `MOTORCYCLE`, `CAR`, `WALKING`                                                                                |
| **Restaurant** | `DayOfWeek`       | `SUNDAY` through `SATURDAY`                                                                                              |
| **Restaurant** | `CuisineType`     | 25 types including `AMERICAN`, `ITALIAN`, `JAPANESE`, `VEGETARIAN`, etc.                                                 |
| **Menu**       | `Allergen`        | 15 allergens: `MILK`, `EGGS`, `GLUTEN`, etc.                                                                             |
| **Menu**       | `DietaryTag`      | 14 tags: `VEGETARIAN`, `VEGAN`, `HALAL`, `KETO`, etc.                                                                    |
| **Orders**     | `OrderStatus`     | `PENDING`, `CONFIRMED`, `PREPARING`, `READY_FOR_PICKUP`, `PICKED_UP`, `ON_THE_WAY`, `DELIVERED`, `CANCELLED`, `REFUNDED` |
| **Orders**     | `DeliveryType`    | `DELIVERY`, `PICKUP`                                                                                                     |
| **Orders**     | `PaymentMethod`   | `CREDIT_CARD`, `DEBIT_CARD`, `APPLE_PAY`, `GOOGLE_PAY`, `PAYPAL`, `CASH`                                                 |
| **Orders**     | `PaymentStatus`   | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `REFUNDED`                                                               |
| **Rescue**     | `RescueStatus`    | `SCHEDULED`, `ACTIVE`, `SOLD_OUT`, `EXPIRED`, `CANCELLED`                                                                |
| **Rescue**     | `RescueReason`    | `END_OF_DAY`, `OVERPRODUCTION`, `EVENT_CANCELLATION`, `APPROACHING_EXPIRY`, `SEASONAL_CLEARANCE`, `OTHER`                |
| **Support**    | `TicketStatus`    | `OPEN`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `RESOLVED`, `CLOSED`                                                          |
| **Support**    | `TicketPriority`  | `LOW`, `MEDIUM`, `HIGH`, `URGENT`                                                                                        |
| **Coupons**    | `DiscountType`    | `PERCENT`, `FIXED`                                                                                                       |
| **Ads**        | `AdRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`                                                                                        |

---

## 3. Core Business Logic

### 3.1 Authentication & RBAC

**NextAuth.js v5 Configuration:**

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
      session.user.role = token.role; // Role injected into session
      return session;
    },
  },
});
```

**Middleware RBAC Enforcement:**

```typescript
// middleware.ts
export default async function middleware(request: NextRequest) {
  const session = await auth();
  const userRole = session?.user?.role;

  // Route protection by role
  const isAdminRoute = pathname.startsWith("/admin");
  if (isAdminRoute && userRole !== "ADMIN") {
    return NextResponse.redirect(new URL("/?error=unauthorized", request.url));
  }

  const isRestaurantRoute = pathname.startsWith("/restaurant");
  if (
    isRestaurantRoute &&
    userRole !== "RESTAURANT_OWNER" &&
    userRole !== "ADMIN"
  ) {
    return NextResponse.redirect(new URL("/?error=unauthorized", request.url));
  }
}
```

**Access Matrix:**

| Route Pattern                   | Required Role                 |
| ------------------------------- | ----------------------------- |
| `/profile`, `/orders`           | Any authenticated             |
| `/restaurant/*`, `/dashboard/*` | `RESTAURANT_OWNER` or `ADMIN` |
| `/admin/*`                      | `ADMIN` only                  |

### 3.2 Multi-Restaurant Cart Logic

RePlate supports carts containing items from **multiple restaurants**, creating separate orders per restaurant:

```typescript
// src/app/api/checkout/route.ts
export async function POST(request: NextRequest) {
  const { items, deliveryAddress } = await request.json();

  // Step 1: Group items by restaurant
  const groupedByRestaurant: Record<string, CartItem[]> = {};
  items.forEach(item => {
    if (!groupedByRestaurant[item.restaurantId]) {
      groupedByRestaurant[item.restaurantId] = [];
    }
    groupedByRestaurant[item.restaurantId].push(item);
  });

  // Step 2: Atomic transaction for all orders
  const result = await prisma.$transaction(async (tx) => {
    const createdOrders = [];

    for (const restaurantId of Object.keys(groupedByRestaurant)) {
      const restaurantItems = groupedByRestaurant[restaurantId];

      // Calculate per-restaurant totals
      const subtotal = restaurantItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const deliveryFee = 10;  // Per restaurant
      const serviceFee = subtotal * 0.05;
      const tax = subtotal * 0.08;
      const total = subtotal + deliveryFee + serviceFee + tax;

      // Create order with nested items
      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerId: session.user.id,
          restaurantId,
          subtotal, deliveryFee, serviceFee, tax, total,
          items: { create: restaurantItems.map(i => ({...})) },
          statusHistory: { create: { status: 'PENDING' } }
        }
      });
      createdOrders.push(order);
    }
    return createdOrders;
  });
}
```

**Key Design Decisions:**

- **One order per restaurant**: Each restaurant receives its own order for independent fulfillment
- **Atomic transaction**: `prisma.$transaction` ensures all orders succeed or all fail
- **Per-order fees**: Delivery/service fees calculated per restaurant order

### 3.3 Nightly Rescue System

The rescue system filters items based on **time windows** and **status**:

```typescript
// Query logic for active rescue items
const now = new Date();

const rescueItems = await prisma.nightlyRescueItem.findMany({
  where: {
    status: "ACTIVE",
    listingStartTime: { lte: now }, // Has started
    listingEndTime: { gte: now }, // Not expired
    quantityAvailable: { gt: 0 }, // Still in stock
  },
  include: {
    restaurant: true,
    menuItem: true,
  },
  orderBy: { discountPercent: "desc" },
});
```

**Schema Fields Supporting This:**

```prisma
model NightlyRescueItem {
  status            RescueStatus  // SCHEDULED → ACTIVE → SOLD_OUT/EXPIRED
  listingStartTime  DateTime      // Auto-activation time
  listingEndTime    DateTime      // Expiration time
  quantityAvailable Int           // Decremented on claim
  quantityClaimed   Int           // Incremented on claim
}
```

### 3.4 Ads System Lifecycle

**Data Flow:**

```
┌────────────────┐      ┌─────────────────┐      ┌────────────────┐
│  Restaurant    │─────>│   AdRequest     │─────>│     Ad         │
│  Dashboard     │      │  (PENDING)      │      │  (Published)   │
└────────────────┘      └─────────────────┘      └────────────────┘
       │                       │                       │
  1. Submit Form         2. Admin Review         3. Homepage Display
  - Title                - Approve/Reject        - Location Targeting
  - Content              - Set Price             - Date Range
  - Requested Region     - Set Dates             - Click Tracking
```

**Homepage Ad Filtering (Location Targeting):**

```typescript
// src/app/api/ads/route.ts
const where = {
  isActive: true,
  startDate: { lte: now },
  endDate: { gte: now },
};

if (city || region) {
  where.OR = [
    { city: { equals: city, mode: "insensitive" } }, // City match
    { region: { equals: region }, city: null }, // Region-only
    { region: "General", city: null }, // General ads
  ];
} else {
  where.OR = [{ region: "General" }, { region: null }]; // Only general
}
```

### 3.5 Coupon Validation Logic

```typescript
// src/app/api/coupons/validate/route.ts
export async function POST(request: NextRequest) {
  const { code, subtotal } = await request.json();

  const coupon = await prisma.coupon.findUnique({
    where: { code: code.toUpperCase() },
  });

  // Validation checks
  if (!coupon.isActive) throw new Error("Coupon inactive");
  if (new Date() > coupon.expirationDate) throw new Error("Coupon expired");
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw new Error("Usage limit reached");
  }
  if (coupon.minOrderAmount && subtotal < coupon.minOrderAmount) {
    throw new Error(`Minimum order ₺${coupon.minOrderAmount} required`);
  }

  // Calculate discount
  const discount =
    coupon.discountType === "PERCENT"
      ? subtotal * (coupon.value / 100)
      : Math.min(coupon.value, subtotal); // Fixed, capped at subtotal

  return { discount, newTotal: subtotal - discount };
}
```

---

## 4. API & Server Actions Structure

### 4.1 Server Actions by Domain

| File                | Domain         | Key Functions                                   |
| ------------------- | -------------- | ----------------------------------------------- |
| `auth.ts`           | Authentication | `loginAction`, `registerAction`, `logoutAction` |
| `password-reset.ts` | Password       | `forgotPasswordAction`, `resetPasswordAction`   |
| `order.ts`          | Orders         | (Pending implementation)                        |

### 4.2 REST API Categories

```
src/app/api/
├── auth/                    # NextAuth handlers
│   ├── [...nextauth]/       # OAuth callbacks
│   └── change-password/     # Password change
├── admin/                   # Admin-only endpoints
│   ├── ads/                 # Ad approval flow
│   ├── coupons/             # Coupon CRUD
│   ├── users/[id]/          # User details
│   └── support/             # Support ticket management
├── restaurant/              # Restaurant owner endpoints
│   ├── menu/                # Menu CRUD
│   ├── orders/              # Order management
│   ├── ad-requests/         # Submit ad requests
│   └── analytics/           # Dashboard stats
├── checkout/                # Order creation
├── coupons/validate/        # Coupon validation
├── offers/                  # Active offers
├── ads/                     # Public ads
├── search/                  # Restaurant search
└── support/                 # Support system
    ├── conversations/       # Chat threads
    └── tickets/[id]/messages/
```

### 4.3 Zod Validation Patterns

```typescript
// src/lib/validations.ts
export const registerSchema = z
  .object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
    phoneNumber: z
      .string()
      .min(10, "Phone number must be at least 10 digits")
      .regex(/^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/, "Invalid phone"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Must contain uppercase")
      .regex(/[0-9]/, "Must contain number"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });
```

**Usage in Server Actions:**

```typescript
const validated = registerSchema.safeParse(userData);
if (!validated.success) {
  return { error: validated.error.flatten().fieldErrors };
}
```

---

## 5. Security & Performance Strategy

### 5.1 Security Measures

| Measure               | Implementation                                |
| --------------------- | --------------------------------------------- |
| **Password Hashing**  | bcrypt with cost factor 10-12                 |
| **CSRF Protection**   | Built into Server Actions via Next.js         |
| **Rate Limiting**     | IP-based sliding window (10 req/min for auth) |
| **Role Verification** | Middleware + API-level checks                 |
| **Input Validation**  | Zod schemas on all inputs                     |
| **SQL Injection**     | Prevented by Prisma parameterized queries     |

**Rate Limiting Implementation:**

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

### 5.2 Database Indexes for Performance

```prisma
// High-frequency queries optimized
model Restaurant {
  @@index([slug])                        // URL lookups
  @@index([latitude, longitude])         // Geo queries
  @@index([isActive, acceptsRescue])     // Rescue filtering
}

model Order {
  @@index([customerId])      // User order history
  @@index([restaurantId])    // Restaurant order list
  @@index([status])          // Status filtering
  @@index([createdAt])       // Date range queries
}

model NightlyRescueItem {
  @@index([status])                          // Active rescue items
  @@index([listingStartTime, listingEndTime]) // Time-based queries
}
```

### 5.3 Transaction Integrity

```typescript
// Atomic multi-table operations
const result = await prisma.$transaction(async (tx) => {
  // All operations succeed or all fail
  const order = await tx.order.create({...});
  const statusHistory = await tx.orderStatusHistory.create({...});
  await tx.coupon.update({ usedCount: { increment: 1 } });
  return order;
});
```

---

## 6. Code Quality & Folder Structure

### 6.1 `/lib` Folder Organization

| File             | Purpose                                    |
| ---------------- | ------------------------------------------ |
| `auth.ts`        | NextAuth configuration, session management |
| `validations.ts` | Zod schemas for all entity types           |
| `email.ts`       | Resend transactional email helpers         |
| `payment.ts`     | Stripe/PayPal integration                  |
| `rate-limit.ts`  | IP-based rate limiting utility             |
| `utils.ts`       | General utilities (formatting, helpers)    |
| `constants.ts`   | Application constants                      |
| `firebase.ts`    | Push notification setup                    |

### 6.2 Environment Variables

```env
# Database
DATABASE_URL="postgresql://..."

# Authentication
AUTH_SECRET="..."
AUTH_URL="http://localhost:3000"

# External Services
RESEND_API_KEY="..."
STRIPE_SECRET_KEY="..."
UPLOADTHING_SECRET="..."

# Firebase (Push Notifications)
FIREBASE_PROJECT_ID="..."
FIREBASE_PRIVATE_KEY="..."
```

**Access Pattern:**

```typescript
// Server-side only
const dbUrl = process.env.DATABASE_URL; // Available

// Client-side (Next.js convention)
const apiUrl = process.env.NEXT_PUBLIC_API_URL; // Available on client
```

---

## Conclusion

RePlate demonstrates a **production-grade architecture** combining:

1. **Type Safety**: End-to-end TypeScript with Prisma and Zod
2. **Performance**: Strategic database indexing and caching
3. **Security**: Multi-layer protection (middleware, validation, hashing)
4. **Scalability**: Clean separation of concerns enabling horizontal scaling
5. **Maintainability**: Modular folder structure and domain-driven design

The hybrid Server Actions + REST API approach provides flexibility while maintaining optimal performance characteristics for a modern food delivery platform.

---

_This report was generated for academic documentation purposes._
_RePlate © 2026_
