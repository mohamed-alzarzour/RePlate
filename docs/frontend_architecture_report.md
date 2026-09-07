# RePlate Frontend Architecture Report

## A Comprehensive Technical Analysis for Academic Documentation

**Platform:** RePlate - Food Delivery & Nightly Rescue  
**Stack:** Next.js 15 (App Router), React 19, Tailwind CSS, Zustand, Framer Motion  
**Date:** January 2026

---

## 1. Frontend Architecture & Tech Stack

### 1.1 Framework Core: Next.js 15 App Router

RePlate utilizes the **Next.js 15 App Router** architecture, representing the latest paradigm in React server-side rendering:

| Feature            | Implementation                        |
| ------------------ | ------------------------------------- |
| **Routing**        | File-based (`app/` directory)         |
| **Rendering**      | Hybrid RSC + Client Components        |
| **Data Fetching**  | Server Components, Server Actions     |
| **Layouts**        | Nested `layout.tsx` for persistent UI |
| **Loading States** | Built-in `loading.tsx` with Suspense  |
| **Error Handling** | `error.tsx` boundaries                |

**Directory Structure:**

```
src/app/
├── layout.tsx          # Root layout (Navbar, Providers)
├── page.tsx            # Homepage (Server Component)
├── loading.tsx         # Global loading skeleton
├── not-found.tsx       # 404 page
├── globals.css         # Tailwind design tokens
├── providers.tsx       # Client-side providers wrapper
├── [feature]/          # Feature routes (restaurants, rescue, admin, etc.)
└── api/                # API Route handlers
```

### 1.2 Rendering Strategy: RSC vs Client Components

RePlate employs a **strategic split** between Server and Client Components:

#### **Server Components (RSC)** — Data Fetching Layer

```typescript
// app/page.tsx (Homepage - Server Component)
export default async function Home() {
  // Direct database access, no client bundle overhead
  const { popularRestaurants, newRestaurants } = await getHomepageData();

  return (
    <main>
      <RestaurantGrid restaurants={popularRestaurants} />
    </main>
  );
}
```

**Used For:**

- Homepage data fetching
- Restaurant menu loading
- SEO-critical pages
- Static content rendering

#### **Client Components** — Interactivity Layer

```typescript
// 'use client' directive required
"use client";

import { useState } from "react";
import { motion } from "framer-motion";

export function RescueFeed() {
  const [data, setData] = useState(null);
  // Interactive features, animations, real-time updates
}
```

**Used For:**

- Cart interactions (`useCartStore`)
- Animations (Framer Motion)
- Form submissions
- Real-time countdown timers
- User menu dropdowns

### 1.3 Styling Engine: Tailwind CSS + Design System

**globals.css** defines a comprehensive design token system using CSS Custom Properties:

```css
@import "tailwindcss";

@theme {
  /* --- Primary Color: Forest Green --- */
  --color-primary: hsl(142 76% 36%);
  --color-primary-foreground: hsl(0 0% 98%);

  /* --- Secondary Color: Burnt Orange (Rescue) --- */
  --color-secondary: hsl(24 94% 50%);
  --color-secondary-foreground: hsl(0 0% 98%);

  /* --- Semantic Colors --- */
  --color-destructive: hsl(0 84.2% 60.2%);
  --color-success: hsl(142 71% 45%);
  --color-warning: hsl(38 92% 50%);

  /* --- Design Tokens --- */
  --radius-sm: 0.5rem;
  --radius-md: 0.75rem;
  --radius-lg: 1rem;
  --radius-xl: 1.5rem;
}
```

**Color Palette:**

| Token         | HSL Value       | Purpose             |
| ------------- | --------------- | ------------------- |
| `primary`     | `142 76% 36%`   | Brand green, CTAs   |
| `secondary`   | `24 94% 50%`    | Rescue mode, alerts |
| `destructive` | `0 84.2% 60.2%` | Errors, deletions   |
| `muted`       | `210 40% 96.1%` | Backgrounds         |

**Custom Utility Classes:**

```css
@utility glass {
  background-color: rgb(255 255 255 / 0.7);
  backdrop-filter: blur(16px);
  border: 1px solid rgb(255 255 255 / 0.2);
}
```

---

## 2. Component Design System

### 2.1 Base Components (`components/ui`)

| Component       | File              | Features                                                   |
| --------------- | ----------------- | ---------------------------------------------------------- |
| **Button**      | `button.tsx`      | Variants (primary/secondary/outline), sizes, loading state |
| **Card**        | `card.tsx`        | Header/Content/Footer composition                          |
| **Input**       | `input.tsx`       | Label, error states, icon slots                            |
| **StarRating**  | `StarRating.tsx`  | Interactive/display modes, half-stars                      |
| **ShareButton** | `ShareButton.tsx` | Web Share API, fallback clipboard                          |
| **Skeletons**   | `skeletons.tsx`   | Reusable loading placeholders                              |

**Accessibility Considerations:**

- All interactive elements use `focus-visible` states
- Buttons include `disabled` attribute handling
- Form inputs connected via `htmlFor` labels
- ARIA labels on icon-only buttons

### 2.2 Complex Feature Components

#### **RescueFeed** — Real-time Countdown System

```
components/features/rescue/RescueFeed.tsx (281 lines)
```

**Key Features:**

1. **Countdown Timer Hook:**

```typescript
const windowCountdown = useCountdown(data?.rescueWindowStart || new Date());
// Returns: { hours, minutes, seconds, formatted: "02:45:30" }
```

2. **Status Banners (State-driven):**

```tsx
{
  /* Pre-Rescue: Countdown Banner */
}
{
  !data.isRescueHours && (
    <div className="bg-gradient-to-r from-indigo-500 to-pink-500">
      <span className="text-3xl font-mono">{windowCountdown.formatted}</span>
    </div>
  );
}

{
  /* Active Rescue: Live Banner */
}
{
  data.isRescueHours && (
    <div className="bg-gradient-to-r from-green-500 to-emerald-600">
      🔥 RESCUE MODE ACTIVE • {items.length} items available
    </div>
  );
}
```

3. **Auto-refresh (30-second polling):**

```typescript
useEffect(() => {
  fetchRescueItems();
  const interval = setInterval(fetchRescueItems, 30000);
  return () => clearInterval(interval);
}, []);
```

#### **RestaurantCard** — Dynamic Props Rendering

```
components/features/search/RestaurantCard.tsx (263 lines)
```

**Interface:**

```typescript
interface Restaurant {
  rating: number; // Star rating display
  deliveryTimeMin: number; // "30-45 min"
  deliveryTimeMax: number;
  hasRescueDeals: boolean; // Green "Rescue" badge
  isRescueActive: boolean; // Pulsing indicator
  isOpen: boolean; // Overlay for closed
  priceLevel: number; // "$$$" display
}
```

**Variant Rendering:**

```typescript
// Grid view (default) vs List view
variant?: 'grid' | 'list';

// Conditional badges
{restaurant.hasRescueDeals && (
  <div className="absolute top-2 left-2 px-2 py-1 bg-green-500 text-white text-xs rounded-full">
    <Leaf className="w-3 h-3" /> Rescue
  </div>
)}

{!restaurant.isOpen && (
  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
    <span className="text-white">Closed</span>
  </div>
)}
```

#### **CartSummary** — Multi-Restaurant Grouping

The cart visually groups items by restaurant:

```typescript
// cartStore.ts
getRestaurantGroups: () => {
  const groups: Record<string, RestaurantGroup> = {};
  items.forEach((item) => {
    if (!groups[item.restaurantId]) {
      groups[item.restaurantId] = {
        restaurantId: item.restaurantId,
        restaurantName: item.restaurantName,
        items: [],
        subtotal: 0,
      };
    }
    groups[item.restaurantId].items.push(item);
    groups[item.restaurantId].subtotal += item.price * item.quantity;
  });
  return Object.values(groups);
};
```

**UI Rendering:**

```tsx
{
  restaurantGroups.map((group) => (
    <div key={group.restaurantId} className="border-b pb-4 mb-4">
      <h3 className="font-bold">{group.restaurantName}</h3>
      {group.items.map((item) => (
        <CartItem key={item.id} {...item} />
      ))}
      <div className="text-right">Subtotal: ₺{group.subtotal.toFixed(2)}</div>
    </div>
  ));
}
```

#### **AdBannerCarousel** — Dynamic Advertisement Rendering

```
components/features/home/AdBannerCarousel.tsx
```

**Features:**

- Auto-rotation every 5 seconds
- Location-based ad filtering (city/region)
- Click-through to `/ads/[id]` detail page
- Dot indicators and arrow navigation

```typescript
// Auto-advance
useEffect(() => {
  if (ads.length <= 1) return;
  const interval = setInterval(() => {
    setCurrentIndex((prev) => (prev + 1) % ads.length);
  }, 5000);
  return () => clearInterval(interval);
}, [ads.length]);
```

---

## 3. State Management & Data Flow

### 3.1 Global Client State: Zustand

RePlate uses **Zustand** for client-side state with three stores:

| Store                   | File                    | Purpose                        |
| ----------------------- | ----------------------- | ------------------------------ |
| `useCartStore`          | `cartStore.ts`          | Shopping cart with persistence |
| `useAuthStore`          | `authStore.ts`          | Client-side auth state         |
| `useOrderTrackingStore` | `orderTrackingStore.ts` | Real-time order tracking       |

#### **Cart Store Deep Dive:**

```typescript
// cartStore.ts (185 lines)
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      userId: null,

      // Computed functions
      totalItems: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
      subtotal: () => get().items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      getRestaurantGroups: () => { /* grouping logic */ },
      getRestaurantCount: () => new Set(get().items.map(i => i.restaurantId)).size,

      // Actions
      addItem: (newItem) => set(state => { /* logic */ }),
      removeItem: (menuItemId) => set(state => ({ ... })),
      updateQuantity: (menuItemId, quantity) => set(state => { /* logic */ }),
      clearCart: () => set({ items: [] }),
      clearRestaurant: (restaurantId) => set(state => ({ ... })),

      // User isolation
      setUserId: (userId) => { /* switch cart by user */ },
    }),
    {
      name: 'replate-cart-guest',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
```

**Key Design Patterns:**

1. **Multi-Restaurant Support:**
   - Items store `restaurantId` + `restaurantName`
   - Grouped on checkout into separate orders

2. **User Isolation:**
   - Cart key changes based on user: `replate-cart-${userId}`
   - Guest carts use `replate-cart-guest`
   - Switching users loads their persisted cart

3. **Persistence:**
   - `zustand/middleware/persist` with localStorage
   - Survives page refreshes

### 3.2 Server Data Integration

**Server Actions Pattern:**

```typescript
// Form submission with useFormState
'use client';
import { useFormState, useFormStatus } from 'react-dom';
import { registerAction } from '@/lib/actions/auth';

function RegisterForm() {
  const [state, action] = useFormState(registerAction, { success: false });

  return (
    <form action={action}>
      {state.error && <Alert>{state.error}</Alert>}
      <input name="email" />
      <SubmitButton />
    </form>
  );
}

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? 'Loading...' : 'Register'}</button>;
}
```

**Direct Event Handler Invocation:**

```typescript
async function handleCheckout() {
  const response = await fetch("/api/checkout", {
    method: "POST",
    body: JSON.stringify({ items, deliveryAddress }),
  });
  // Handle response
}
```

### 3.3 Real-time Feedback (Toast Notifications)

The app uses feedback patterns like:

```typescript
// Success feedback after action
if (response.ok) {
  toast.success('Order placed successfully!');
  clearCart();
  router.push('/orders');
}

// Error feedback
} catch (error) {
  toast.error('Something went wrong. Please try again.');
}
```

---

## 4. Routing & Navigation Strategy

### 4.1 File Structure Analysis

```
src/app/
├── (public)/                    # Public routes
│   ├── page.tsx                 # /
│   ├── search/page.tsx          # /search
│   ├── restaurants/[slug]/      # /restaurants/:slug
│   ├── rescue/page.tsx          # /rescue
│   └── ads/[id]/page.tsx        # /ads/:id
│
├── (auth)/                      # Authentication
│   ├── login/page.tsx           # /login
│   ├── register/page.tsx        # /register
│   ├── forgot-password/         # /forgot-password
│   └── reset-password/[token]/  # /reset-password/:token
│
├── (protected)/                 # Authenticated users
│   ├── profile/                 # /profile/**
│   │   ├── page.tsx             # Profile overview
│   │   ├── settings/            # Account settings
│   │   ├── security/            # Change password
│   │   └── orders/              # Order history
│   ├── cart/page.tsx            # /cart
│   └── tracking/[id]/           # /tracking/:orderId
│
├── restaurant/                  # Restaurant Owner Dashboard
│   ├── layout.tsx               # Sidebar layout
│   ├── dashboard/               # Analytics
│   ├── menu/                    # Menu management
│   └── orders/                  # Order management
│
└── admin/                       # Admin Panel
    ├── layout.tsx               # Admin sidebar
    ├── page.tsx                 # Dashboard
    ├── marketing/               # Coupons management
    ├── ads/                     # Ad approval
    └── support/                 # Support tickets
```

### 4.2 Layout Hierarchy

```
app/layout.tsx (Root)
├── Providers (SessionProvider, etc.)
├── Navbar (persistent across all pages)
└── {children}
    └── SupportButtonWrapper (floating chat button)

app/admin/layout.tsx
├── AdminSidebar (left navigation)
└── {children} (admin content)

app/restaurant/layout.tsx
├── RestaurantSidebar
└── {children} (dashboard content)
```

**Root Layout Implementation:**

```typescript
// app/layout.tsx
export default async function RootLayout({ children }) {
  const session = await auth(); // Server-side auth check

  return (
    <html>
      <body>
        <Providers>
          <Navbar user={session?.user || null} />
          {children}
          <SupportButtonWrapper /> {/* Floating chat */}
        </Providers>
      </body>
    </html>
  );
}
```

---

## 5. Advanced Interactive Features

### 5.1 Checkout Flow

```
┌─────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Cart      │───>│ Address Selection │───>│ Order Summary   │
│   /cart     │    │  (saved or new)   │    │ + Payment       │
└─────────────┘    └──────────────────┘    └─────────────────┘
                                                    │
                                           ┌───────▼───────┐
                                           │ Confirmation  │
                                           │ Email Sent    │
                                           └───────────────┘
```

**Cart Page Features:**

- Items grouped by restaurant
- Quantity +/- controls
- Special instructions per item
- Per-restaurant subtotals
- Multi-order warning banner

### 5.2 Admin/Restaurant Dashboards

**Data Visualization:**

- Chart components for analytics
- Order count metrics
- Revenue summaries

**Tab Navigation Pattern:**

```tsx
const [activeTab, setActiveTab] = useState<"pending" | "approved" | "active">(
  "pending",
);

<div className="flex gap-2">
  {["pending", "approved", "active"].map((tab) => (
    <button
      key={tab}
      onClick={() => setActiveTab(tab)}
      className={activeTab === tab ? "bg-green-600 text-white" : "bg-white"}
    >
      {tab}
    </button>
  ))}
</div>;
```

**Modal CRUD Pattern:**

```tsx
<AnimatePresence>
  {showModal && (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 z-50"
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        className="bg-white rounded-2xl p-6"
      >
        <form onSubmit={handleSubmit}>{/* Form fields */}</form>
      </motion.div>
    </motion.div>
  )}
</AnimatePresence>
```

### 5.3 Chat Interface (Support)

**Message Bubble Pattern:**

```tsx
{
  messages.map((msg) => (
    <div className={msg.isFromAdmin ? "justify-start" : "justify-end"}>
      <div
        className={`max-w-[80%] p-3 rounded-2xl ${
          msg.isFromAdmin
            ? "bg-gray-100 rounded-tl-sm"
            : "bg-green-600 text-white rounded-tr-sm"
        }`}
      >
        {msg.content}
      </div>
    </div>
  ));
}
```

**Auto-scroll on new messages:**

```typescript
const messagesEndRef = useRef<HTMLDivElement>(null);

useEffect(() => {
  messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
}, [messages]);
```

**Polling for real-time:**

```typescript
useEffect(() => {
  const interval = setInterval(fetchMessages, 5000); // 5s polling
  return () => clearInterval(interval);
}, [ticketId]);
```

---

## 6. Performance & UX Optimization

### 6.1 Image Optimization

**next/image Usage:**

```tsx
import Image from "next/image";

<Image
  src={restaurant.imageUrl}
  alt={restaurant.name}
  fill // Fill container
  className="object-cover"
  priority // LCP optimization for above-fold
/>;
```

**Benefits:**

- Automatic WebP/AVIF conversion
- Lazy loading by default
- Responsive `srcset` generation
- Blur placeholder support

### 6.2 Loading States & Suspense

**Global Loading Skeleton (`loading.tsx`):**

```tsx
export default function Loading() {
  return (
    <main className="min-h-screen bg-gray-50">
      {/* Hero Skeleton */}
      <div className="h-[400px] bg-gradient-to-br from-gray-900 to-gray-800 animate-pulse" />

      {/* Categories Skeleton */}
      <div className="flex gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-12 w-32 bg-gray-200 rounded-full animate-pulse"
          />
        ))}
      </div>

      {/* Restaurant Grid Skeleton */}
      <SkeletonList count={8} />
    </main>
  );
}
```

**Component-level Skeletons:**

```tsx
// In RescueFeed
{
  isLoading && (
    <div className="grid grid-cols-4 gap-6">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="bg-white rounded-2xl overflow-hidden">
          <div className="h-48 bg-gray-200 animate-pulse" />
          <div className="p-4 space-y-3">
            <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
            <div className="h-6 bg-gray-200 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
```

### 6.3 Mobile-First Responsive Design

**Breakpoint Strategy (Tailwind):**

| Prefix | Breakpoint | Target           |
| ------ | ---------- | ---------------- |
| (none) | `< 640px`  | Mobile (default) |
| `sm:`  | `≥ 640px`  | Large phones     |
| `md:`  | `≥ 768px`  | Tablets          |
| `lg:`  | `≥ 1024px` | Laptops          |
| `xl:`  | `≥ 1280px` | Desktops         |

**Example Pattern:**

```tsx
<div
  className="
  grid 
  grid-cols-1        /* Mobile: 1 column */
  md:grid-cols-2     /* Tablet: 2 columns */
  lg:grid-cols-3     /* Laptop: 3 columns */
  xl:grid-cols-4     /* Desktop: 4 columns */
  gap-6
"
>
  {items.map((item) => (
    <Card key={item.id} />
  ))}
</div>
```

**Mobile Navigation:**

```tsx
{
  /* Hamburger menu for mobile */
}
<button className="md:hidden" onClick={() => setMobileMenuOpen(true)}>
  <Menu className="w-6 h-6" />
</button>;

{
  /* Full menu on desktop */
}
<nav className="hidden md:flex gap-6">
  {NAV_LINKS.map((link) => (
    <Link key={link.href} href={link.href} />
  ))}
</nav>;
```

---

## Conclusion

RePlate's frontend architecture demonstrates **modern React best practices**:

1. **Hybrid Rendering**: Strategic use of RSC for data, Client Components for interactivity
2. **Design System**: Comprehensive Tailwind tokens with dark mode support
3. **Component Architecture**: Atomic design with feature-based organization
4. **State Management**: Zustand with persistence and user isolation
5. **Performance**: Image optimization, skeleton loading, mobile-first design
6. **Accessibility**: Focus states, ARIA labels, semantic HTML

The architecture balances **developer experience** with **user experience**, providing fast initial loads through server rendering while maintaining rich interactivity on the client.

---

_This report was generated for academic documentation purposes._
_RePlate © 2026_
