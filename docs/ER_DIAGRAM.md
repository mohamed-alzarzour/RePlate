# Entity-Relationship Diagram

This document shows the complete database schema for RePlate with 30+ models.

## Core Relationships

```mermaid
erDiagram
    User ||--o{ Restaurant : "owns"
    User ||--o{ Order : "places"
    User ||--o{ Order : "delivers (courier)"
    User ||--o{ Address : "has"
    User ||--o{ Review : "writes"
    User ||--o{ Notification : "receives"
    User ||--o{ NightlyRescueClaim : "claims"
    User ||--o{ Favorite : "favorites"
    User ||--o{ SupportTicket : "opens"
    User ||--o| CourierProfile : "has (if courier)"

    CourierProfile ||--|| User : "belongs to"

    Restaurant ||--|| User : "owned by"
    Restaurant ||--o{ MenuCategory : "has"
    Restaurant ||--o{ MenuItem : "serves"
    Restaurant ||--o{ Order : "fulfills"
    Restaurant ||--o{ NightlyRescueItem : "lists"
    Restaurant ||--o{ Review : "receives"
    Restaurant ||--o{ OperatingHours : "has"
    Restaurant ||--o{ Favorite : "favorited by"
    Restaurant ||--o{ Offer : "has"
    Restaurant ||--o{ AdRequest : "requests"

    MenuCategory ||--o{ MenuItem : "contains"
    MenuItem ||--o{ OrderItem : "in"
    MenuItem ||--o{ NightlyRescueItem : "promoted to"
    MenuItem ||--o{ MenuItemOption : "has options"
    MenuItemOption ||--o{ MenuItemOptionChoice : "has choices"

    Order ||--|| User : "customer"
    Order ||--|| User : "courier"
    Order ||--|| Restaurant : "from"
    Order ||--o{ OrderItem : "contains"
    Order ||--o{ OrderStatusHistory : "has history"
    Order ||--o{ Payment : "paid by"
    Order ||--o{ SupportTicket : "related to"

    NightlyRescueItem ||--|| Restaurant : "from"
    NightlyRescueItem ||--|| MenuItem : "based on"
    NightlyRescueItem ||--o{ NightlyRescueClaim : "claimed via"
    NightlyRescueItem ||--o{ OrderItem : "ordered as"

    NightlyRescueClaim ||--|| NightlyRescueItem : "for"
    NightlyRescueClaim ||--|| User : "by"

    Review ||--|| User : "author"
    Review ||--|| Restaurant : "subject"
    Review ||--o| ReviewResponse : "has response"

    SupportTicket ||--|| User : "opened by"
    SupportTicket ||--o| Order : "references"
    SupportTicket ||--o{ TicketMessage : "contains"

    Coupon ||--o{ CouponUsage : "used in"
    CouponUsage ||--|| User : "by"
    CouponUsage ||--|| Order : "applied to"

    AdRequest ||--|| Restaurant : "from"
```

## Model Summary

| Category           | Models                                                             | Description                                |
| ------------------ | ------------------------------------------------------------------ | ------------------------------------------ |
| **Users & Auth**   | User, CourierProfile, VerificationToken, Address                   | User management, authentication, addresses |
| **Restaurants**    | Restaurant, MenuCategory, MenuItem, MenuItemOption, OperatingHours | Restaurant and menu management             |
| **Orders**         | Order, OrderItem, OrderStatusHistory, Payment                      | Order lifecycle and payments               |
| **Nightly Rescue** | NightlyRescueItem, NightlyRescueClaim                              | Food rescue system                         |
| **Reviews**        | Review, ReviewResponse                                             | Rating and review system                   |
| **Support**        | SupportTicket, TicketMessage, SupportConversation                  | Customer support                           |
| **Marketing**      | Coupon, CouponUsage, Offer, AdRequest                              | Promotions and ads                         |
| **Engagement**     | Notification, Favorite, AuditLog                                   | User engagement and logging                |

## Key Enums

| Enum              | Values                                                                                                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **UserRole**      | CUSTOMER, RESTAURANT_OWNER, COURIER, ADMIN                                                                                                                                                                                         |
| **OrderStatus**   | PENDING, CONFIRMED, PREPARING, READY_FOR_PICKUP, PICKED_UP, ON_THE_WAY, DELIVERED, CANCELLED, REFUNDED                                                                                                                             |
| **PaymentStatus** | PENDING, PROCESSING, COMPLETED, FAILED, REFUNDED                                                                                                                                                                                   |
| **PaymentMethod** | CREDIT_CARD, DEBIT_CARD, APPLE_PAY, GOOGLE_PAY, PAYPAL, CASH                                                                                                                                                                       |
| **RescueStatus**  | SCHEDULED, ACTIVE, SOLD_OUT, EXPIRED, CANCELLED                                                                                                                                                                                    |
| **CuisineType**   | AMERICAN, CHINESE, INDIAN, ITALIAN, JAPANESE, KOREAN, MEXICAN, THAI, VIETNAMESE, MEDITERRANEAN, GREEK, FRENCH, MIDDLE_EASTERN, VEGETARIAN, VEGAN, FAST_FOOD, PIZZA, SUSHI, BURGERS, HEALTHY, DESSERTS, BAKERY, SEAFOOD, BBQ, OTHER |
| **DietaryTag**    | VEGETARIAN, VEGAN, GLUTEN_FREE, DAIRY_FREE, NUT_FREE, HALAL, KOSHER, ORGANIC, LOW_CARB, KETO, PALEO, LOW_SODIUM, SUGAR_FREE, HIGH_PROTEIN                                                                                          |

---

_Last updated: January 2026_
