# RePlate API Documentation

This documentation outlines all API endpoints and Server Actions in RePlate.

---

## API Routes Overview

| Category   | Endpoints                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth       | `/api/auth/[...nextauth]`, `/api/auth/change-password`                                                                                      |
| User       | `/api/user/profile`, `/api/user/fcm-token`                                                                                                  |
| Orders     | `/api/orders`, `/api/orders/[orderId]`, `/api/checkout`                                                                                     |
| Restaurant | `/api/restaurant/[id]`, `/api/restaurant/orders`, `/api/restaurant/analytics`, `/api/restaurant/rescue-mode`, `/api/restaurant/ad-requests` |
| Search     | `/api/search`                                                                                                                               |
| Rescue     | `/api/rescue`                                                                                                                               |
| Reviews    | `/api/reviews`                                                                                                                              |
| Favorites  | `/api/favorites`                                                                                                                            |
| Coupons    | `/api/coupons`, `/api/coupons/validate`                                                                                                     |
| Ads        | `/api/ads`, `/api/ads/[id]`                                                                                                                 |
| Offers     | `/api/offers`                                                                                                                               |
| Support    | `/api/support`, `/api/support/tickets`, `/api/support/conversations`                                                                        |
| Admin      | `/api/admin/users`, `/api/admin/ads`, `/api/admin/coupons`, `/api/admin/support`, `/api/admin/search`, `/api/admin/logs`                    |
| Webhooks   | `/api/webhooks/stripe`                                                                                                                      |
| Uploads    | `/api/uploadthing`                                                                                                                          |

---

## Authentication

### `POST /api/auth/[...nextauth]`

NextAuth.js authentication handler for login, logout, session management.

### `PATCH /api/auth/change-password`

Changes the authenticated user's password.

- **Auth**: Required
- **Body**: `{ currentPassword, newPassword }`
- **Response**: `{ success: boolean, error?: string }`

---

## User Profile

### `GET /api/user/profile`

Fetches the authenticated user's profile.

- **Auth**: Required
- **Response**: User object with addresses

### `PATCH /api/user/profile`

Updates user profile information.

- **Auth**: Required
- **Body**: `{ name?, email?, phone?, image?, addresses? }`
- **Response**: Updated user object

### `DELETE /api/user/profile`

Deletes the authenticated user's account.

- **Auth**: Required
- **Response**: `{ success: boolean }`

### `POST /api/user/fcm-token`

Registers a Firebase Cloud Messaging token for push notifications.

- **Auth**: Required
- **Body**: `{ token: string }`

---

## Orders

### `GET /api/orders`

Fetches orders for the authenticated user.

- **Auth**: Required
- **Query**: `?status=PENDING|PREPARING|DELIVERED...`
- **Response**: Array of orders

### `GET /api/orders/[orderId]`

Fetches a specific order by ID.

- **Auth**: Required
- **Response**: Order object with items

### `PATCH /api/orders/[orderId]`

Updates order status (for restaurant owners/couriers).

- **Auth**: Required (Owner/Courier)
- **Body**: `{ status: OrderStatus, note?: string }`
- **Response**: Updated order

---

## Checkout

### `POST /api/checkout`

Creates new order(s) from cart items.

- **Auth**: Required
- **Body**:

```json
{
  "items": [{ "id": string, "restaurantId": string, "name", "price", "quantity" }],
  "deliveryAddress": string,
  "paymentMethod": "CREDIT_CARD" | "CASH"
}
```

- **Response**: `{ success: boolean, orders: Order[] }`

---

## Restaurant

### `GET /api/restaurant/[id]`

Fetches restaurant details with menu items.

- **Response**: Restaurant object with categories and items

### `GET /api/restaurant/orders`

Fetches orders for the owner's restaurant.

- **Auth**: Required (Restaurant Owner)
- **Query**: `?status=PENDING|PREPARING...`

### `PATCH /api/restaurant/orders`

Updates order status.

- **Auth**: Required (Restaurant Owner)
- **Body**: `{ orderId, status }`

### `GET /api/restaurant/analytics`

Fetches restaurant analytics data.

- **Auth**: Required (Restaurant Owner)
- **Response**: Revenue, order counts, popular items

### `POST /api/restaurant/rescue-mode`

Toggles Nightly Rescue mode for items.

- **Auth**: Required (Restaurant Owner)
- **Body**: `{ itemId, enabled, discount }`

### `POST /api/restaurant/ad-requests`

Submits an ad request for admin approval.

- **Auth**: Required (Restaurant Owner)
- **Body**: `{ title, imageUrl, enabled }`

---

## Search

### `GET /api/search`

Searches restaurants with filters.

- **Query**: `?q=query&cuisine=Italian&rating=4&sort=rating`
- **Response**: Array of restaurants with pagination

---

## Rescue

### `GET /api/rescue`

Fetches active Nightly Rescue items.

- **Response**: Array of discounted rescue items

### `POST /api/rescue`

Claims a rescue item (adds to cart).

- **Auth**: Required
- **Body**: `{ itemId: string }`

---

## Reviews

### `GET /api/reviews?restaurantId=xxx`

Fetches reviews for a restaurant.

- **Response**: Array of reviews with user info

### `POST /api/reviews`

Submits a new review.

- **Auth**: Required
- **Body**: `{ restaurantId, rating (1-5), comment }`
- **Response**: Created review

---

## Favorites

### `GET /api/favorites`

Fetches user's favorite restaurants.

- **Auth**: Required
- **Response**: Array of restaurant IDs

### `POST /api/favorites`

Toggles favorite status for a restaurant.

- **Auth**: Required
- **Body**: `{ restaurantId: string }`

---

## Coupons

### `GET /api/coupons`

Fetches all available coupons.

- **Response**: Array of coupon objects

### `POST /api/coupons/validate`

Validates and applies a coupon code.

- **Auth**: Required
- **Body**: `{ code: string, orderTotal: number }`
- **Response**: `{ valid: boolean, discount: number, coupon?: Coupon }`

---

## Ads

### `GET /api/ads`

Fetches active advertisement banners.

- **Response**: Array of approved ads

---

## Support

### `GET /api/support/tickets`

Fetches user's support tickets.

- **Auth**: Required

### `POST /api/support/tickets`

Creates a new support ticket.

- **Auth**: Required
- **Body**: `{ subject, message, orderId? }`

### `GET /api/support/conversations`

Fetches ticket conversation messages.

- **Auth**: Required
- **Query**: `?ticketId=xxx`

---

## Admin Endpoints

### `GET /api/admin/users`

Fetches all users with filters.

- **Auth**: Required (Admin)
- **Query**: `?role=CUSTOMER&search=email`

### `PATCH /api/admin/users`

Updates user status/role.

- **Auth**: Required (Admin)
- **Body**: `{ userId, role?, status? }`

### `GET /api/admin/ads`

Fetches all ad requests.

- **Auth**: Required (Admin)

### `PATCH /api/admin/ads`

Approves/rejects ad requests.

- **Auth**: Required (Admin)
- **Body**: `{ adId, status: "APPROVED" | "REJECTED" }`

### `GET /api/admin/support`

Fetches all support tickets.

- **Auth**: Required (Admin)

### `PATCH /api/admin/support`

Updates ticket status/assignment.

- **Auth**: Required (Admin)
- **Body**: `{ ticketId, status, assignedTo? }`

### `GET /api/admin/coupons`

Fetches all coupons for management.

- **Auth**: Required (Admin)

### `POST /api/admin/coupons`

Creates a new coupon.

- **Auth**: Required (Admin)
- **Body**: `{ code, discountType, discountValue, minOrder?, maxUses? }`

---

## Server Actions

### Authentication (`src/lib/actions/auth.ts`)

#### `loginAction(prevState, formData)`

Authenticates user with email/password.

- **Input**: FormData with `email`, `password`
- **Output**: `{ success: boolean, error?: string }`

#### `registerAction(prevState, formData)`

Creates new user account.

- **Input**: FormData with `name`, `email`, `password`, `confirmPassword`, `role`
- **Output**: `{ success: boolean, error?: string, errors?: Record<string, string[]> }`

#### `logoutAction()`

Signs out the current user and redirects to `/`.

### Password Reset (`src/lib/actions/password-reset.ts`)

#### `forgotPasswordAction(prevState, formData)`

Sends password reset email with token.

- **Input**: FormData with `email`
- **Output**: `{ success: boolean, message?: string }`

#### `resetPasswordAction(prevState, formData)`

Resets password using valid token.

- **Input**: FormData with `token`, `password`, `confirmPassword`
- **Output**: `{ success: boolean, message?: string }`

### Support (`src/lib/actions/support.ts`)

#### `createTicketAction(prevState, formData)`

Creates new support ticket.

- **Input**: FormData with `subject`, `message`, `orderId?`
- **Output**: `{ success: boolean, error?: string }`

---

_Last updated: January 2026_
