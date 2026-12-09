# RePlate REST & SSE API Reference

All mutation endpoints validate input with **Zod**, enforce role-based access control (`CUSTOMER`, `RESTAURANT_OWNER`, `COURIER`, `ADMIN`), and standardize prices in **`TRY` (`₺`)**.

---

## 1. Public & Discovery Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Health check (`SELECT 1` DB latency, uptime, version; `200 ok` / `503 degraded`) |
| `GET` | `/api/homepage` | Cached homepage payload (featured stores, categories, active offers, rescue spotlight) |
| `GET` | `/api/search` | Geo-aware Haversine restaurant search (cuisine, dietary, rating, delivery time/fee, radius, sort, pagination) |
| `GET` | `/api/restaurants` | Public approved restaurants directory |
| `GET` | `/api/restaurant/[id]` | Public restaurant detail by slug or ID |
| `GET` | `/api/offers` | Active promotional offers |
| `GET` | `/api/rescue` | Active & scheduled Nightly Food Rescue deals (`Europe/Istanbul` window) |
| `GET` | `/api/rescue/impact` | Platform sustainability stats (meals rescued, food waste prevented kg, CO₂ saved kg) |
| `GET` | `/api/payments/config` | Public Stripe publishable key availability flag |

## 2. Authentication & Account Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET/POST` | `/api/auth/[...nextauth]` | Auth.js v5 session & credentials handlers |
| `POST` | `/api/auth/change-password` | Change password + increment `tokenVersion` |
| `GET` | `/api/auth/verify-email` | Verify SHA-256 email verification token |
| `POST` | `/api/auth/resend-verification` | Resend verification email (rate-limited) |
| `GET/PATCH` | `/api/user/profile` | Profile details, eco rescue impact & persisted `notificationPreferences` |
| `GET/POST/PATCH/DELETE` | `/api/user/addresses` | Saved delivery addresses with coordinates & default switching |
| `GET` | `/api/user/orders` | Customer order history |
| `POST/DELETE` | `/api/user/fcm-token` | Register or clear Web Push FCM token |
| `GET/POST/DELETE` | `/api/favorites` | Consolidated customer favorites CRUD |
| `GET/PATCH/DELETE` | `/api/notifications` | In-app notifications list, mark-read & dismiss |

## 3. Checkout, Payments, Orders & Real-Time SSE

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/coupons/validate` | Server coupon validation (expiry, min order, global + per-user usage caps) |
| `POST` | `/api/checkout` | Atomic multi-restaurant transactional checkout (Stripe `PaymentIntent` or Cash on Delivery) |
| `POST` | `/api/webhooks/stripe` | Verified HMAC Stripe webhook (`WebhookEvent` idempotency, payment confirmation, stock release, refunds) |
| `GET/PATCH` | `/api/orders/[orderId]` | Authenticated order details (customer, owner, assigned courier, or admin) |
| `GET` | `/api/orders/[orderId]/stream` | **SSE** real-time order status & live courier GPS stream |
| `POST` | `/api/orders/[orderId]/cancel` | Customer self-cancel (`PENDING`/`CONFIRMED`) with stock restore & Stripe refund |
| `POST` | `/api/orders/[orderId]/reorder` | Hydrate cart items from a past order with current live prices & availability |
| `GET/POST` | `/api/reviews` | Restaurant reviews & delivered-order multi-aspect review submission with photos |

## 4. Courier Portal Endpoints (`COURIER` / `ADMIN`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/courier/available-orders` | Courier profile, active assigned deliveries, nearby available delivery queue |
| `POST` | `/api/courier/orders/[id]/accept` | Atomic race-safe `updateMany` courier order claim (`409` on conflict) |
| `PATCH` | `/api/courier/orders/[id]/status` | Advance delivery (`PICKED_UP → ON_THE_WAY → DELIVERED`) + SSE push |
| `POST` | `/api/courier/location` | Validate & persist courier GPS (`-90..90`, `-180..180`) + broadcast SSE `courier_location` |

## 5. Partner Portal Endpoints (`RESTAURANT_OWNER` / `ADMIN`)

All partner endpoints support `?restaurantId=` multi-branch scoping verified against `ownerId`.

| Method | Endpoint | Description |
|---|---|---|
| `GET/POST/PATCH` | `/api/restaurant` | Fetch owned branches, 4-step onboarding creation, direct operational updates & `INFO_UPDATE` approval queue |
| `GET` | `/api/restaurant/analytics` | Financial analytics (365-day DoS cap, Gross Sales, Commission, True Net Payout, peak hours, top items & Overview KPIs) |
| `GET` | `/api/restaurant/orders` | Restaurant live & historical orders |
| `GET` | `/api/restaurant/orders/stream` | **SSE** real-time incoming-order push stream |
| `PATCH` | `/api/restaurant/orders/[id]` | Enforced state-machine status updates + stock release on cancel |
| `POST` | `/api/restaurant/menu` | Create menu item with `itemOptions` modifiers, allergens, dietary tags & `NEW_MENU_ITEM` request |
| `PUT/DELETE` | `/api/restaurant/menu/[itemId]` | Instant availability toggle; routes content/price edits on approved dishes to `MENU_UPDATE` approval |
| `GET/POST/PATCH/DELETE` | `/api/restaurant/offers` | Partner promotional offers CRUD |
| `PATCH` | `/api/restaurant/rescue-mode` | Toggle active Nightly Rescue mode |
| `GET/POST` | `/api/restaurant/rescue-bulk` | Preload & bulk-configure Nightly Rescue discounts, quantities, reasons & pickup window |
| `GET/POST` | `/api/restaurant/rescue/verify-pickup` | Verify 6-char `RP-XXXXXX` Pickup PIN & complete linked rescue pickup order |
| `GET` | `/api/restaurant/reviews` | List reviews for owned restaurant |
| `POST` | `/api/restaurant/reviews/[reviewId]/reply` | Post/update partner `ReviewResponse` & notify customer |
| `GET/POST` / `PUT/DELETE` | `/api/restaurant/tasks` & `/[taskId]` | Kitchen operations task board CRUD |

## 6. Admin Command Center & Cron Endpoints (`ADMIN` / `CRON_SECRET`)

| Method | Endpoint | Description |
|---|---|---|
| `GET/POST` | `/api/admin` | Jurisdiction-scoped `stats` (14-day trend + regional breakdown), `restaurants`, `orders`, paginated `users`, approvals, suspend/reinstate, cancel & real Stripe refunds |
| `GET` | `/api/admin/search` | Jurisdiction-scoped global search across users, restaurants & orders |
| `GET` | `/api/admin/orders/[orderId]` | Detailed order breakdown, payment records & status history |
| `GET/PATCH` | `/api/admin/users/[id]` | User profile inspection, Ban/Unban (`tokenVersion++`), Role updates |
| `GET` / `PATCH` | `/api/admin/modification-requests` & `/[id]` | Claim, Approve (whitelisted transactional updates), Request Changes, Reject |
| `GET/POST/PATCH/DELETE` | `/api/admin/coupons` | Platform coupon codes CRUD |
| `GET/POST/PATCH/DELETE` | `/api/admin/offers` | Promotional offers moderation & CRUD (jurisdiction-enforced) |
| `GET/POST/PATCH/DELETE` | `/api/admin/manage-admins` | Regional & Global admin creation (zero `passwordHash` leak), scope edit, deactivate & revoke |
| `GET/POST` / `GET/POST/PATCH` | `/api/admin/support` & `/[id]` | Support ticket queue, replies (with `sender` included), status & priority updates |
| `GET` | `/api/admin/logs` | Read-only paginated audit logs with action, entity, search & date-range filters |
| `GET/POST` | `/api/cron/rescue-lifecycle` | Constant-time `CRON_SECRET` protected job: `SCHEDULED→ACTIVE`, expiry, favorite alerts & 04:00 TRT daily stock reset |
