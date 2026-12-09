# RePlate Database Entity-Relationship Diagram

RePlate runs on **PostgreSQL 16** managed by **Prisma 7** (`prisma/schema.prisma`, baseline migration `20260831000000_baseline_v2`).

```mermaid
erDiagram
    User ||--o{ Restaurant : owns
    User ||--o| CourierProfile : has
    User ||--o{ Address : saves
    User ||--o{ Order : places
    User ||--o{ Order : delivers
    User ||--o{ OrderGroup : groups
    User ||--o{ Review : writes
    User ||--o{ Favorite : stars
    User ||--o{ NightlyRescueClaim : claims
    User ||--o{ Notification : receives
    User ||--o{ SupportTicket : opens
    User ||--o{ TicketMessage : sends
    User ||--o{ AuditLog : performs
    User ||--o{ CouponUsage : redeems

    Restaurant ||--o{ OperatingHours : schedules
    Restaurant ||--o{ MenuItem : serves
    Restaurant ||--o{ Order : fulfills
    Restaurant ||--o{ NightlyRescueItem : lists
    Restaurant ||--o{ Review : receives
    Restaurant ||--o{ Favorite : favored_by
    Restaurant ||--o{ Offer : promotes
    Restaurant ||--o{ RestaurantTask : tracks
    Restaurant ||--o{ ModificationRequest : submits

    MenuItem ||--o{ MenuItemOption : customizes
    MenuItemOption ||--o{ MenuItemOptionChoice : offers
    MenuItem ||--o{ OrderItem : ordered_in
    MenuItem ||--o{ NightlyRescueItem : discounted_as
    MenuItem ||--o{ Offer : featured_in

    OrderGroup ||--o{ Order : contains
    Order ||--o{ OrderItem : includes
    Order ||--o{ OrderStatusHistory : logs
    Order ||--o{ Payment : settles
    Order ||--o{ SupportTicket : referenced_by
    Coupon ||--o{ Order : discounts
    Coupon ||--o{ CouponUsage : tracks

    NightlyRescueItem ||--o{ NightlyRescueClaim : claimed_by
    NightlyRescueItem ||--o{ OrderItem : ordered_via
    Review ||--o| ReviewResponse : answered_by
    SupportTicket ||--o{ TicketMessage : threads
```

## Key Schema Highlights (v2)
- **Authentication & Security:** `User.tokenVersion` (instant JWT revocation on ban or password reset), `User.adminJurisdiction` (regional city isolation), `User.notificationPreferences`, and `VerificationToken` (SHA-256 hashed verification & reset tokens).
- **Courier Delivery Fulfillment:** `UserRole.COURIER`, `CourierProfile` (`vehicleType`, `isAvailable`, `currentLatitude`, `currentLongitude`, `totalDeliveries`), and `Order.courierId`.
- **Financial & Payment Integrity:** `TRY` currency defaults, `Restaurant.commissionRate` (default `0.15`), `Payment` immutable ledger, `WebhookEvent` unique Stripe event idempotency log, and `CouponUsage` enforcing per-user redemption limits.
- **Menu Customization:** `MenuItemOption` (`isRequired`, `minSelect`, `maxSelect`) + `MenuItemOptionChoice` (`priceAdd`), plus `Allergen[]`, `DietaryTag[]`, `calories`, `prepTime`, and `maxDailyQuantity`/`soldCount`.
- **Nightly Food Rescue:** `NightlyRescueItem` (`SCHEDULED`, `ACTIVE`, `SOLD_OUT`, `EXPIRED`, `CANCELLED`) + `NightlyRescueClaim` (`pickupCode` unique 6-char PIN, `estimatedCO2Saved`, `estimatedWasteSaved`).
- **Governance & Audit Trail:** `ModificationRequest` (`INFO_UPDATE`, `MENU_UPDATE`, `NEW_MENU_ITEM`) with `originalData` + `data` JSON snapshots for side-by-side diffs, and append-only `AuditLog` tracking 29 administrative actions.
