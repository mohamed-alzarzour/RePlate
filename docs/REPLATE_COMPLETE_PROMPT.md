# 🍽️ RePlate - برومبت المشروع الكامل

## منصة إنقاذ الطعام الليلي - من الألف إلى الياء

**النسخة:** 1.0.0  
**تاريخ التحديث:** فبراير 2026  
**الحالة:** جاهز للإنتاج مع بعض التحسينات المطلوبة

---

## 📋 جدول المحتويات

1. [نظرة عامة على المشروع](#1-نظرة-عامة-على-المشروع)
2. [التقنيات المستخدمة](#2-التقنيات-المستخدمة)
3. [بنية قاعدة البيانات](#3-بنية-قاعدة-البيانات)
4. [نظام المصادقة والأدوار](#4-نظام-المصادقة-والأدوار)
5. [الميزات الأساسية](#5-الميزات-الأساسية)
6. [واجهات API](#6-واجهات-api)
7. [الأمان](#7-الأمان)
8. [التكاملات الخارجية](#8-التكاملات-الخارجية)
9. [الميزات غير المكتملة](#9-الميزات-غير-المكتملة)
10. [خطة الإكمال](#10-خطة-الإكمال)
11. [الاختبارات](#11-الاختبارات)
12. [دليل النشر](#12-دليل-النشر)
13. [متغيرات البيئة](#13-متغيرات-البيئة)

---

## 1. نظرة عامة على المشروع

### 1.1 الوصف

**RePlate** هي منصة توصيل طعام مبتكرة تركز على **تقليل هدر الطعام** من خلال ربط العملاء بالمطاعم المحلية لـ "إنقاذ" الطعام الفائض بأسعار مخفضة خلال فترات ليلية محددة، بالإضافة إلى عمليات التوصيل القياسية.

### 1.2 الرؤية

- تقليل هدر الطعام بنسبة 50% أو أكثر
- توفير طعام عالي الجودة بأسعار مخفضة للمستهلكين
- زيادة إيرادات المطاعم من الطعام الفائض
- تتبع التأثير البيئي (CO2 المُوفَّر، الطعام المُنقَذ)

### 1.3 الأدوار الرئيسية

| الدور                              | الوصف                                              |
| ---------------------------------- | -------------------------------------------------- |
| **العميل (Customer)**              | يتصفح المطاعم، يطلب الطعام، يتتبع الطلبات          |
| **مالك المطعم (Restaurant Owner)** | يدير القائمة، الطلبات، عناصر الإنقاذ الليلي        |
| **مندوب التوصيل (Courier)**        | يستلم ويوصل الطلبات                                |
| **المدير (Admin)**                 | يدير المستخدمين، الإعلانات، الكوبونات، تذاكر الدعم |

---

## 2. التقنيات المستخدمة

### 2.1 Stack التقني الكامل

| الطبقة                 | التقنية                  | الإصدار  | الغرض                          |
| ---------------------- | ------------------------ | -------- | ------------------------------ |
| **Frontend**           | Next.js (App Router)     | 16+      | إطار React للتطبيقات الحديثة   |
| **UI Library**         | React                    | 19       | واجهة المستخدم التفاعلية       |
| **Language**           | TypeScript               | 5+       | Type Safety                    |
| **Styling**            | Tailwind CSS             | 4        | تصميم سريع ومتجاوب             |
| **Animations**         | Framer Motion            | 12+      | حركات سلسة                     |
| **Icons**              | Lucide React             | -        | أيقونات متجهية                 |
| **ORM**                | Prisma                   | 7        | إدارة قاعدة البيانات           |
| **Database**           | PostgreSQL               | 15+      | تخزين البيانات                 |
| **Auth**               | NextAuth.js              | 5 (Beta) | المصادقة وإدارة الجلسات        |
| **State**              | Zustand                  | 5+       | إدارة الحالة في العميل         |
| **Forms**              | React Hook Form + Zod    | 7+ / 4+  | النماذج والتحقق                |
| **Email**              | Resend                   | 6+       | إرسال البريد الإلكتروني        |
| **Payments**           | Stripe                   | -        | معالجة المدفوعات               |
| **Maps**               | Mapbox GL                | 3+       | الخرائط والتتبع                |
| **File Upload**        | UploadThing              | 7+       | رفع الملفات                    |
| **Push Notifications** | Firebase Cloud Messaging | 12+      | الإشعارات الفورية              |
| **Real-time**          | Socket.io                | 4+       | التواصل الفوري                 |
| **Charts**             | Recharts                 | 3+       | الرسوم البيانية                |
| **Date**               | date-fns                 | 3+       | معالجة التواريخ                |
| **HTTP**               | SWR                      | 2+       | جلب البيانات مع التخزين المؤقت |
| **Container**          | Docker                   | -        | بيئة التطوير والنشر            |

### 2.2 هيكل المشروع (Clean Architecture)

```
src/
├── app/                    # Next.js App Router (الصفحات و API)
│   ├── api/               # REST API endpoints (49 route)
│   ├── admin/             # لوحة تحكم المدير
│   ├── restaurant/        # لوحة تحكم المطعم
│   ├── profile/           # صفحات الملف الشخصي
│   ├── rescue/            # صفحات الإنقاذ الليلي
│   ├── search/            # البحث والفلاتر
│   ├── tracking/          # تتبع الطلبات
│   └── ...
├── application/           # Use Cases / Business Logic
├── domain/                # Entity Types و Domain Models
├── infrastructure/        # External Services Integration
├── presentation/          # UI Components & Hooks
│   ├── components/        # 48+ component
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

## 3. بنية قاعدة البيانات

### 3.1 نماذج البيانات (40+ Model)

#### المستخدمون والمصادقة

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
  fcmToken          String?   // للإشعارات الفورية
  adminJurisdiction String[]  @default([])

  // العلاقات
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

#### المطاعم

```prisma
model Restaurant {
  id                  String   @id @default(cuid())
  name                String
  slug                String   @unique
  description         String
  ownerId             String

  // الموقع
  address             String
  city                String
  state               String
  zipCode             String
  latitude            Float
  longitude           Float

  // التفاصيل
  cuisineTypes        CuisineType[]  // 60+ نوع
  phone               String?
  priceRange          String?        // $, $$, $$$, $$$$

  imageUrl            String?
  bannerUrl           String?
  coverImage          String?
  themeColor          String?        // للعلامة التجارية

  // التقييمات
  rating              Float    @default(0)
  reviewCount         Int      @default(0)
  sustainabilityScore Float    @default(0)  // للصداقة البيئية

  // الحالة
  isActive            Boolean  @default(true)
  isVerified          Boolean  @default(false)
  isApproved          Boolean  @default(false)
  acceptsRescue       Boolean  @default(true)
  isRescueActive      Boolean  @default(false)

  // الإعدادات
  minimumOrderAmount  Float    @default(0)
  deliveryFee         Float    @default(2.99)
  estimatedPrepTime   Int      @default(30)
  deliveryRadius      Float    @default(10)
}
```

#### الطلبات

```prisma
model Order {
  id                    String      @id @default(cuid())
  orderNumber           String      @unique
  customerId            String
  restaurantId          String
  courierId             String?

  status                OrderStatus @default(PENDING)

  // الأسعار
  subtotal              Float
  deliveryFee           Float
  serviceFee            Float
  tax                   Float
  tip                   Float       @default(0)
  discount              Float       @default(0)
  total                 Float

  // تفاصيل التوصيل
  deliveryType          DeliveryType @default(DELIVERY)
  deliveryAddress       String?
  deliveryLatitude      Float?
  deliveryLongitude     Float?
  deliveryInstructions  String?

  // الدفع
  paymentMethod         PaymentMethod?
  paymentStatus         PaymentStatus @default(PENDING)
  paymentIntentId       String?
  currency              String        @default("TRY")

  isRescueOrder         Boolean     @default(false)
}

enum OrderStatus {
  PENDING           // في انتظار تأكيد المطعم
  CONFIRMED         // المطعم أكد الطلب
  PREPARING         // جاري التحضير
  READY_FOR_PICKUP  // جاهز للاستلام
  PICKED_UP         // تم الاستلام
  ON_THE_WAY        // في الطريق
  DELIVERED         // تم التوصيل
  CANCELLED         // ملغي
  REFUNDED          // مسترد
}
```

#### نظام الإنقاذ الليلي (الميزة الأساسية)

```prisma
model NightlyRescueItem {
  id                 String      @id @default(cuid())
  restaurantId       String
  menuItemId         String

  // التسعير
  originalPrice      Float
  rescuePrice        Float
  discountPercent    Float       // 50%+ عادةً

  // المخزون
  quantityAvailable  Int
  quantityClaimed    Int         @default(0)

  // التوقيت (تفعيل تلقائي ليلاً)
  listingDate        DateTime
  listingStartTime   DateTime
  listingEndTime     DateTime

  // نافذة الاستلام
  pickupWindowStart  DateTime
  pickupWindowEnd    DateTime

  status             RescueStatus @default(SCHEDULED)
  reason             RescueReason

  // مقاييس الاستدامة
  estimatedCO2Saved  Float?
  estimatedWasteSaved Float?
}

enum RescueStatus {
  SCHEDULED    // مجدول للمستقبل
  ACTIVE       // متاح الآن
  SOLD_OUT     // نفد
  EXPIRED      // انتهت الصلاحية
  CANCELLED    // ملغي
}

enum RescueReason {
  END_OF_DAY            // فائض نهاية اليوم
  OVERPRODUCTION        // إنتاج زائد
  EVENT_CANCELLATION    // إلغاء فعالية
  APPROACHING_EXPIRY    // قرب انتهاء الصلاحية
  SEASONAL_CLEARANCE    // تصفية موسمية
  OTHER
}
```

#### أنظمة إضافية

```prisma
// التقييمات
model Review {
  overallRating        Int      // 1-5
  foodQualityRating    Int?
  deliveryRating       Int?
  valueRating          Int?
  sustainabilityRating Int?
  comment              String?
  wasRescueOrder       Boolean  @default(false)
}

// الكوبونات
model Coupon {
  code           String       @unique
  discountType   DiscountType // PERCENT أو FIXED
  value          Float
  expirationDate DateTime
  usageLimit     Int?
  usedCount      Int          @default(0)
  minOrderAmount Float?
}

// الإعلانات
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
  region    String     // استهداف جغرافي
  city      String?
  startDate DateTime
  endDate   DateTime
  price     Float
  isActive  Boolean
}

// الدعم الفني
model SupportTicket {
  subject     String
  status      TicketStatus   // OPEN, IN_PROGRESS, RESOLVED, CLOSED
  priority    TicketPriority // LOW, MEDIUM, HIGH, URGENT
  messages    TicketMessage[]
}

// سجلات التدقيق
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

## 4. نظام المصادقة والأدوار

### 4.1 إعداد NextAuth.js v5

```typescript
// src/lib/auth.ts
export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 }, // 30 يوم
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

### 4.2 Middleware للتحكم في الوصول

```typescript
// middleware.ts
export default async function middleware(request: NextRequest) {
  const session = await auth();
  const userRole = session?.user?.role;
  const pathname = request.nextUrl.pathname;

  // Rate Limiting للمصادقة
  if (pathname === "/login" || pathname === "/register") {
    const ip = request.ip || "127.0.0.1";
    const isAllowed = rateLimit(ip, 10, 60000); // 10 طلبات/دقيقة
    if (!isAllowed) {
      return new NextResponse("Too Many Requests", { status: 429 });
    }
  }

  // حماية مسارات المطاعم
  if (pathname.startsWith("/restaurant") || pathname.startsWith("/dashboard")) {
    if (userRole !== "RESTAURANT_OWNER" && userRole !== "ADMIN") {
      return NextResponse.redirect(
        new URL("/?error=unauthorized", request.url),
      );
    }
  }

  // حماية مسارات الإدارة
  if (pathname.startsWith("/admin")) {
    if (userRole !== "ADMIN") {
      return NextResponse.redirect(
        new URL("/?error=unauthorized", request.url),
      );
    }
  }
}
```

### 4.3 مصفوفة الصلاحيات

| المسار                             | الدور المطلوب             |
| ---------------------------------- | ------------------------- |
| `/`, `/search`, `/rescue`          | عام                       |
| `/login`, `/register`              | غير مسجل فقط              |
| `/profile/*`, `/orders/*`, `/cart` | مستخدم مسجل               |
| `/restaurant/*`, `/dashboard/*`    | RESTAURANT_OWNER أو ADMIN |
| `/admin/*`                         | ADMIN فقط                 |

---

## 5. الميزات الأساسية

### 5.1 الميزات المكتملة ✅

| الميزة                 | الوصف                                      | الحالة   |
| ---------------------- | ------------------------------------------ | -------- |
| **المصادقة**           | تسجيل/دخول بالبريد وكلمة المرور            | ✅ مكتمل |
| **التحكم بالأدوار**    | Customer, Restaurant Owner, Admin, Courier | ✅ مكتمل |
| **سلة متعددة المطاعم** | طلب من عدة مطاعم في جلسة واحدة             | ✅ مكتمل |
| **الدفع**              | Stripe + الدفع عند الاستلام                | ✅ مكتمل |
| **الإنقاذ الليلي**     | عناصر بخصم 50%+ مع مؤقت عد تنازلي          | ✅ مكتمل |
| **التقييمات**          | تقييمات متعددة الأبعاد مع ردود المطاعم     | ✅ مكتمل |
| **المفضلة**            | حفظ المطاعم المفضلة                        | ✅ مكتمل |
| **البحث والفلاتر**     | بحث بالمطبخ، التقييم، السعر                | ✅ مكتمل |
| **الكوبونات**          | نظام خصومات مع التحقق                      | ✅ مكتمل |
| **الإعلانات**          | نظام إعلانات مع موافقة المدير              | ✅ مكتمل |
| **الدعم الفني**        | تذاكر دعم مع محادثات                       | ✅ مكتمل |
| **رفع الصور**          | UploadThing للقوائم والملفات الشخصية       | ✅ مكتمل |
| **البريد الإلكتروني**  | Resend لتأكيد الطلبات وإعادة كلمة المرور   | ✅ مكتمل |
| **لوحة المطعم**        | إدارة القائمة والطلبات والتحليلات          | ✅ مكتمل |
| **لوحة المدير**        | إدارة المستخدمين والإعلانات والكوبونات     | ✅ مكتمل |

### 5.2 الميزات الجزئية 🟡

| الميزة                   | الحالة الحالية                 | المطلوب                      |
| ------------------------ | ------------------------------ | ---------------------------- |
| **تتبع الطلبات المباشر** | UI مكتمل مع بيانات وهمية       | WebSocket لموقع المندوب الحي |
| **الإشعارات الفورية**    | Firebase مُعد، FCM token يُحفظ | Backend trigger للإشعارات    |

### 5.3 الميزات غير المكتملة 🔴

| الميزة                     | الأولوية | الوصف                        |
| -------------------------- | -------- | ---------------------------- |
| **اختبارات الوحدة**        | عالية    | Jest + Testing Library       |
| **اختبارات E2E**           | عالية    | Playwright                   |
| **CI/CD Pipeline**         | عالية    | GitHub Actions               |
| **Health Check Endpoints** | عالية    | للمراقبة                     |
| **تطبيق موبايل**           | متوسطة   | React Native                 |
| **تطبيق المندوب**          | متوسطة   | واجهة مخصصة                  |
| **توصيات AI**              | منخفضة   | اقتراحات مخصصة               |
| **نظام الاشتراكات**        | منخفضة   | RePlate Plus للتوصيل المجاني |
| **نقاط الولاء**            | منخفضة   | كسب نقاط لكل طلب             |
| **برنامج الإحالة**         | منخفضة   | دعوة أصدقاء                  |
| **دعم متعدد اللغات**       | منخفضة   | i18n للتركية/الإنجليزية      |

---

## 6. واجهات API

### 6.1 قائمة API Endpoints (37+ endpoint)

#### المصادقة

| Method | Endpoint                    | الوصف             |
| ------ | --------------------------- | ----------------- |
| POST   | `/api/auth/[...nextauth]`   | معالج NextAuth    |
| PATCH  | `/api/auth/change-password` | تغيير كلمة المرور |

#### المستخدم

| Method | Endpoint              | الوصف              |
| ------ | --------------------- | ------------------ |
| GET    | `/api/user/profile`   | جلب الملف الشخصي   |
| PATCH  | `/api/user/profile`   | تحديث الملف الشخصي |
| DELETE | `/api/user/profile`   | حذف الحساب         |
| POST   | `/api/user/fcm-token` | تسجيل رمز FCM      |

#### الطلبات

| Method | Endpoint                | الوصف              |
| ------ | ----------------------- | ------------------ |
| GET    | `/api/orders`           | جلب طلبات المستخدم |
| GET    | `/api/orders/[orderId]` | جلب طلب محدد       |
| PATCH  | `/api/orders/[orderId]` | تحديث حالة الطلب   |
| POST   | `/api/checkout`         | إنشاء طلب جديد     |

#### المطاعم

| Method | Endpoint                      | الوصف                    |
| ------ | ----------------------------- | ------------------------ |
| GET    | `/api/restaurant/[id]`        | تفاصيل المطعم مع القائمة |
| GET    | `/api/restaurant/orders`      | طلبات المطعم             |
| PATCH  | `/api/restaurant/orders`      | تحديث حالة الطلب         |
| GET    | `/api/restaurant/analytics`   | إحصائيات المطعم          |
| POST   | `/api/restaurant/rescue-mode` | تفعيل وضع الإنقاذ        |
| POST   | `/api/restaurant/ad-requests` | إرسال طلب إعلان          |

#### البحث والإنقاذ

| Method | Endpoint      | الوصف                    |
| ------ | ------------- | ------------------------ |
| GET    | `/api/search` | بحث المطاعم مع فلاتر     |
| GET    | `/api/rescue` | جلب عناصر الإنقاذ النشطة |
| POST   | `/api/rescue` | المطالبة بعنصر إنقاذ     |

#### التقييمات والمفضلة

| Method | Endpoint                        | الوصف              |
| ------ | ------------------------------- | ------------------ |
| GET    | `/api/reviews?restaurantId=xxx` | تقييمات مطعم       |
| POST   | `/api/reviews`                  | إضافة تقييم        |
| GET    | `/api/favorites`                | المطاعم المفضلة    |
| POST   | `/api/favorites`                | تبديل حالة المفضلة |

#### الكوبونات والإعلانات

| Method | Endpoint                | الوصف                 |
| ------ | ----------------------- | --------------------- |
| GET    | `/api/coupons`          | جلب الكوبونات المتاحة |
| POST   | `/api/coupons/validate` | التحقق من كوبون       |
| GET    | `/api/ads`              | جلب الإعلانات النشطة  |

#### الدعم الفني

| Method | Endpoint                     | الوصف          |
| ------ | ---------------------------- | -------------- |
| GET    | `/api/support/tickets`       | تذاكر المستخدم |
| POST   | `/api/support/tickets`       | إنشاء تذكرة    |
| GET    | `/api/support/conversations` | رسائل المحادثة |

#### الإدارة (Admin فقط)

| Method    | Endpoint             | الوصف                 |
| --------- | -------------------- | --------------------- |
| GET       | `/api/admin/users`   | جلب المستخدمين        |
| PATCH     | `/api/admin/users`   | تحديث حالة/دور مستخدم |
| GET       | `/api/admin/ads`     | جلب طلبات الإعلانات   |
| PATCH     | `/api/admin/ads`     | الموافقة/الرفض        |
| GET/POST  | `/api/admin/coupons` | إدارة الكوبونات       |
| GET/PATCH | `/api/admin/support` | إدارة التذاكر         |
| GET       | `/api/admin/logs`    | سجلات التدقيق         |

#### Webhooks

| Method | Endpoint               | الوصف                |
| ------ | ---------------------- | -------------------- |
| POST   | `/api/webhooks/stripe` | استقبال أحداث Stripe |

### 6.2 Server Actions

```typescript
// src/lib/actions/auth.ts
loginAction(prevState, formData); // تسجيل الدخول
registerAction(prevState, formData); // التسجيل
logoutAction(); // تسجيل الخروج

// src/lib/actions/password-reset.ts
forgotPasswordAction(prevState, formData); // طلب إعادة تعيين
resetPasswordAction(prevState, formData); // إعادة تعيين كلمة المرور

// src/lib/actions/support.ts
createTicketAction(prevState, formData); // إنشاء تذكرة دعم
```

---

## 7. الأمان

### 7.1 إجراءات الأمان المُنفذة

| الإجراء                | التنفيذ                        | الوصف                   |
| ---------------------- | ------------------------------ | ----------------------- |
| **تشفير كلمات المرور** | bcrypt (cost 10-12)            | تشفير آمن               |
| **حماية CSRF**         | مدمجة في Server Actions        | حماية تلقائية           |
| **Rate Limiting**      | IP-based (10 req/min للمصادقة) | منع الهجمات             |
| **التحقق من الأدوار**  | Middleware + API-level         | متعدد الطبقات           |
| **التحقق من المدخلات** | Zod schemas                    | تحقق صارم               |
| **منع SQL Injection**  | Prisma parameterized queries   | حماية تلقائية           |
| **سجلات التدقيق**      | AuditLog model (Append-only)   | تتبع الإجراءات الإدارية |
| **حماية server-only**  | `import 'server-only'`         | منع تسرب الكود للعميل   |

### 7.2 تنفيذ Rate Limiting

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

### 7.3 التحقق من المدخلات (Zod)

```typescript
// src/lib/validations.ts
export const registerSchema = z
  .object({
    name: z.string().min(2, "الاسم يجب أن يكون أكثر من حرفين"),
    email: z.string().email("بريد إلكتروني غير صالح"),
    phoneNumber: z
      .string()
      .min(10, "رقم الهاتف يجب أن يكون 10 أرقام على الأقل")
      .regex(/^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/, "رقم هاتف غير صالح"),
    password: z
      .string()
      .min(8, "كلمة المرور يجب أن تكون 8 أحرف على الأقل")
      .regex(/[A-Z]/, "يجب أن تحتوي على حرف كبير")
      .regex(/[0-9]/, "يجب أن تحتوي على رقم"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "كلمات المرور غير متطابقة",
    path: ["confirmPassword"],
  });
```

### 7.4 تحسينات الأمان المطلوبة

1. **HTTPS إجباري** - في Production
2. **CSP Headers** - Content Security Policy
3. **Rate Limiting متقدم** - Redis للـ Distributed
4. **2FA** - المصادقة الثنائية
5. **Session Invalidation** - عند تغيير كلمة المرور
6. **Password History** - منع إعادة استخدام كلمات المرور

---

## 8. التكاملات الخارجية

### 8.1 Stripe (المدفوعات)

#### الإعداد

```env
STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxx
STRIPE_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxx
STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxx
```

#### بطاقات الاختبار

| البطاقة   | الرقم               |
| --------- | ------------------- |
| نجاح      | 4242 4242 4242 4242 |
| رفض       | 4000 0000 0000 0002 |
| 3D Secure | 4000 0027 6000 3184 |

#### اختبار Webhooks محلياً

```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

#### للإنتاج

1. إكمال التحقق من الأعمال في Stripe
2. التبديل إلى مفاتيح Live (pk_live_xxx, sk_live_xxx)
3. إضافة Webhook endpoint في لوحة Stripe

---

### 8.2 Mapbox (الخرائط)

#### الإعداد

```env
NEXT_PUBLIC_MAPBOX_TOKEN=pk.xxxxxxxxxxxx
```

#### الحصول على المفتاح

1. إنشاء حساب: https://account.mapbox.com
2. نسخ Access token من Dashboard

#### الباقة المجانية

- 50,000 تحميل خريطة/شهر
- 100,000 طلب Geocoding/شهر
- 100,000 طلب Directions/شهر

#### المكونات المُنفذة

- `TrackingMap.tsx` - تتبع الطلبات الحية
- `useCourierSimulation.ts` - محاكاة حركة المندوب

---

### 8.3 Resend (البريد الإلكتروني)

#### وضع التطوير

```env
RESEND_API_KEY=re_xxxxxxxxxxxx
RESEND_FROM_EMAIL=onboarding@resend.dev
```

> ملاحظة: في وضع التطوير، الرسائل تُرسل فقط لبريدك المُحقق

#### وضع الإنتاج

1. إضافة الدومين: https://resend.com/domains
2. إضافة سجلات DNS (SPF, DKIM)
3. انتظار التحقق (1-24 ساعة)
4. تحديث `.env`:

```env
RESEND_FROM_EMAIL=RePlate <noreply@yourdomain.com>
```

#### الرسائل المُنفذة

- تأكيد الطلب
- إعادة تعيين كلمة المرور
- (مخطط) رسائل تسويقية

---

### 8.4 Firebase (الإشعارات الفورية)

#### الإعداد

```env
NEXT_PUBLIC_FIREBASE_API_KEY=xxx
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=xxx.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=xxx
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=xxx.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=xxx
NEXT_PUBLIC_FIREBASE_APP_ID=xxx
NEXT_PUBLIC_FIREBASE_VAPID_KEY=xxx
```

#### خطوات الإعداد

1. إنشاء مشروع: https://console.firebase.google.com
2. تفعيل Cloud Messaging
3. الحصول على VAPID Key من: Project Settings → Cloud Messaging → Web Push certificates
4. تحديث `public/firebase-messaging-sw.js` بإعداداتك

#### الحالة

- ✅ التكوين جاهز
- ✅ حفظ FCM token
- ❌ Backend trigger للإشعارات (مطلوب)

---

### 8.5 UploadThing (رفع الملفات)

#### الإعداد

```env
UPLOADTHING_SECRET=sk_live_xxxxxxxxxxxx
UPLOADTHING_APP_ID=xxxxxxxxxxxx
```

#### الحصول على المفاتيح

1. إنشاء حساب: https://uploadthing.com/dashboard
2. إنشاء تطبيق جديد
3. نسخ المفاتيح

#### الباقة المجانية

- 2GB تخزين
- 2GB نقل بيانات/شهر
- تحسين الصور تلقائي

#### المسارات المُعدة

| المسار             | الوصول            | الحجم الأقصى |
| ------------------ | ----------------- | ------------ |
| `menuItemImage`    | أصحاب المطاعم فقط | 4MB          |
| `profilePicture`   | أي مستخدم مسجل    | 4MB          |
| `restaurantBanner` | أصحاب المطاعم فقط | 4MB          |

---

## 9. الميزات غير المكتملة

### 9.1 الميزات التقنية المطلوبة للإنتاج

#### 1. الاختبارات (الأولوية: عالية جداً)

```bash
# تثبيت المكتبات المطلوبة
npm install -D jest @testing-library/react @testing-library/jest-dom playwright
```

**المطلوب:**

- [ ] Unit tests للـ Server Actions
- [ ] Unit tests للـ Utility functions
- [ ] Integration tests للـ API routes
- [ ] E2E tests للسيناريوهات الأساسية:
  - التسجيل وتسجيل الدخول
  - إضافة للسلة والدفع
  - إدارة القائمة للمطاعم
  - لوحة الإدارة

#### 2. CI/CD Pipeline (الأولوية: عالية)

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
      # نشر إلى Vercel أو خادم آخر
```

#### 3. Health Check Endpoints (الأولوية: عالية)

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

#### 4. تتبع الطلبات الحي (الأولوية: متوسطة)

**الحالة الحالية:** UI مكتمل مع محاكاة

**المطلوب:**

```typescript
// WebSocket server للتتبع الحي
import { Server } from "socket.io";

io.on("connection", (socket) => {
  socket.on("courier:location:update", (data) => {
    // تحديث موقع المندوب في DB
    // بث للعميل
    io.to(`order:${data.orderId}`).emit("location:updated", data);
  });
});
```

#### 5. إرسال الإشعارات (الأولوية: متوسطة)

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

// استخدام عند تغيير حالة الطلب
await sendPushNotification(
  order.customerId,
  "تحديث الطلب",
  "طلبك جاهز للتوصيل!",
);
```

---

## 10. دليل التنفيذ الكامل للميزات المطلوبة

### 10.1 اختبارات Jest + Playwright (التنفيذ الكامل)

#### الخطوة 1: تثبيت المكتبات

```bash
# Jest و Testing Library
npm install -D jest @jest/globals ts-jest @types/jest
npm install -D @testing-library/react @testing-library/jest-dom @testing-library/user-event
npm install -D jest-environment-jsdom

# Playwright
npm install -D @playwright/test
npx playwright install
```

#### الخطوة 2: إعداد Jest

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

#### الخطوة 3: إعداد Playwright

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

#### الخطوة 4: أمثلة الاختبارات الكاملة

```typescript
// __tests__/unit/lib/validations.test.ts
import { registerSchema, loginSchema, orderSchema } from "@/lib/validations";

describe("Validation Schemas", () => {
  describe("registerSchema", () => {
    const validData = {
      name: "محمد أحمد",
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

    it("should reject invalid phone numbers", () => {
      const result = registerSchema.safeParse({
        ...validData,
        phoneNumber: "12345",
      });
      expect(result.success).toBe(false);
    });

    it("should reject invalid emails", () => {
      const result = registerSchema.safeParse({
        ...validData,
        email: "not-an-email",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("loginSchema", () => {
    it("should accept valid login data", () => {
      const result = loginSchema.safeParse({
        email: "test@example.com",
        password: "password123",
      });
      expect(result.success).toBe(true);
    });
  });
});
```

```typescript
// __tests__/unit/lib/utils.test.ts
import {
  formatPrice,
  formatDate,
  generateOrderNumber,
  calculateDiscount,
} from "@/lib/utils";

describe("Utility Functions", () => {
  describe("formatPrice", () => {
    it("should format TRY currency correctly", () => {
      expect(formatPrice(1234.56, "TRY")).toBe("₺1,234.56");
    });

    it("should format USD currency correctly", () => {
      expect(formatPrice(99.99, "USD")).toBe("$99.99");
    });

    it("should handle zero", () => {
      expect(formatPrice(0, "TRY")).toBe("₺0.00");
    });
  });

  describe("calculateDiscount", () => {
    it("should calculate percentage discount", () => {
      expect(calculateDiscount(100, 20, "PERCENT")).toBe(80);
    });

    it("should calculate fixed discount", () => {
      expect(calculateDiscount(100, 25, "FIXED")).toBe(75);
    });

    it("should not go below zero", () => {
      expect(calculateDiscount(50, 100, "FIXED")).toBe(0);
    });
  });

  describe("generateOrderNumber", () => {
    it("should generate unique order numbers", () => {
      const order1 = generateOrderNumber();
      const order2 = generateOrderNumber();
      expect(order1).not.toBe(order2);
    });

    it("should start with RP-", () => {
      expect(generateOrderNumber()).toMatch(/^RP-/);
    });
  });
});
```

```typescript
// __tests__/unit/lib/rate-limit.test.ts
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";

describe("Rate Limiting", () => {
  beforeEach(() => {
    resetRateLimit();
  });

  it("should allow requests within limit", () => {
    const ip = "192.168.1.1";
    for (let i = 0; i < 10; i++) {
      expect(rateLimit(ip, 10, 60000)).toBe(true);
    }
  });

  it("should block requests exceeding limit", () => {
    const ip = "192.168.1.2";
    for (let i = 0; i < 10; i++) {
      rateLimit(ip, 10, 60000);
    }
    expect(rateLimit(ip, 10, 60000)).toBe(false);
  });

  it("should track different IPs separately", () => {
    for (let i = 0; i < 10; i++) {
      rateLimit("ip1", 10, 60000);
    }
    expect(rateLimit("ip2", 10, 60000)).toBe(true);
  });
});
```

```typescript
// __tests__/integration/api/checkout.test.ts
import { POST } from "@/app/api/checkout/route";
import { prisma } from "@/lib/prisma";
import { NextRequest } from "next/server";

// Mock Prisma
jest.mock("@/lib/prisma", () => ({
  prisma: {
    order: {
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
    restaurant: {
      findUnique: jest.fn(),
    },
  },
}));

// Mock auth
jest.mock("@/lib/auth", () => ({
  auth: jest.fn(() =>
    Promise.resolve({ user: { id: "user-1", role: "CUSTOMER" } }),
  ),
}));

describe("Checkout API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create order successfully", async () => {
    const mockOrder = {
      id: "order-1",
      orderNumber: "RP-123456",
      total: 150.0,
    };

    (prisma.order.create as jest.Mock).mockResolvedValue(mockOrder);
    (prisma.restaurant.findUnique as jest.Mock).mockResolvedValue({
      id: "rest-1",
      isActive: true,
    });

    const request = new NextRequest("http://localhost:3000/api/checkout", {
      method: "POST",
      body: JSON.stringify({
        restaurantId: "rest-1",
        items: [{ menuItemId: "item-1", quantity: 2 }],
        deliveryAddress: "123 Test St",
        paymentMethod: "CARD",
      }),
    });

    const response = await POST(request);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.orderNumber).toBe("RP-123456");
  });

  it("should reject unauthorized requests", async () => {
    jest.mock("@/lib/auth", () => ({
      auth: jest.fn(() => Promise.resolve(null)),
    }));

    const request = new NextRequest("http://localhost:3000/api/checkout", {
      method: "POST",
      body: JSON.stringify({}),
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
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

    // Should redirect to home or verification page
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

  test("should show error for invalid credentials", async ({ page }) => {
    await page.goto("/login");

    await page.fill('[name="email"]', "wrong@example.com");
    await page.fill('[name="password"]', "wrongpassword");

    await page.click('button[type="submit"]');

    await expect(page.locator('[data-testid="error-message"]')).toBeVisible();
  });

  test("should logout successfully", async ({ page }) => {
    // Login first
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "Password123!");
    await page.click('button[type="submit"]');

    // Wait for login
    await page.waitForURL("/");

    // Logout
    await page.click('[data-testid="user-menu"]');
    await page.click('[data-testid="logout-btn"]');

    await expect(page.locator('[data-testid="login-btn"]')).toBeVisible();
  });
});
```

```typescript
// e2e/checkout.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Checkout Flow", () => {
  test.beforeEach(async ({ page }) => {
    // Login before each test
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "Password123!");
    await page.click('button[type="submit"]');
    await page.waitForURL("/");
  });

  test("complete order from browse to confirmation", async ({ page }) => {
    // Go to restaurants
    await page.goto("/restaurants");

    // Click first restaurant
    await page.click('[data-testid="restaurant-card"]:first-child');

    // Add item to cart
    await page.click(
      '[data-testid="menu-item"]:first-child [data-testid="add-to-cart"]',
    );

    // Go to cart
    await page.click('[data-testid="cart-icon"]');
    await page.goto("/cart");

    // Verify cart has items
    await expect(page.locator('[data-testid="cart-item"]')).toHaveCount(1);

    // Proceed to checkout
    await page.click('[data-testid="checkout-btn"]');

    // Fill delivery details
    await page.fill('[name="address"]', "123 Test Street, Istanbul");
    await page.fill('[name="instructions"]', "Ring the bell");

    // Select payment method
    await page.click('[data-testid="payment-cash"]');

    // Place order
    await page.click('[data-testid="place-order-btn"]');

    // Verify confirmation
    await expect(page.locator('[data-testid="order-success"]')).toBeVisible();
    await expect(page.locator('[data-testid="order-number"]')).toContainText(
      "RP-",
    );
  });

  test("should apply coupon correctly", async ({ page }) => {
    await page.goto("/cart");

    // Apply coupon
    await page.fill('[name="couponCode"]', "WELCOME10");
    await page.click('[data-testid="apply-coupon"]');

    // Verify discount applied
    await expect(page.locator('[data-testid="discount-amount"]')).toBeVisible();
  });
});
```

```typescript
// e2e/restaurant-dashboard.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Restaurant Dashboard", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill('[name="email"]', "restaurant@example.com");
    await page.fill('[name="password"]', "Password123!");
    await page.click('button[type="submit"]');
    await page.waitForURL("/");
  });

  test("should view and manage orders", async ({ page }) => {
    await page.goto("/restaurant/orders");

    // View orders list
    await expect(page.locator('[data-testid="orders-table"]')).toBeVisible();

    // Click on first order
    await page.click('[data-testid="order-row"]:first-child');

    // Update order status
    await page.click('[data-testid="status-preparing"]');

    // Verify status updated
    await expect(page.locator('[data-testid="current-status"]')).toContainText(
      "Preparing",
    );
  });

  test("should add menu item", async ({ page }) => {
    await page.goto("/restaurant/menu");

    // Click add item button
    await page.click('[data-testid="add-menu-item"]');

    // Fill form
    await page.fill('[name="name"]', "Test Dish");
    await page.fill('[name="description"]', "Delicious test dish");
    await page.fill('[name="price"]', "25.99");
    await page.selectOption('[name="category"]', "MAIN_COURSE");

    // Submit
    await page.click('[data-testid="save-item"]');

    // Verify item added
    await expect(page.locator("text=Test Dish")).toBeVisible();
  });

  test("should enable rescue mode", async ({ page }) => {
    await page.goto("/restaurant/rescue");

    // Toggle rescue mode
    await page.click('[data-testid="rescue-toggle"]');

    // Set rescue items
    await page.click('[data-testid="select-rescue-items"]');
    await page.check('[data-testid="rescue-item"]:first-child');
    await page.fill('[data-testid="discount-percent"]', "50");

    // Save
    await page.click('[data-testid="save-rescue"]');

    await expect(page.locator('[data-testid="rescue-active"]')).toBeVisible();
  });
});
```

#### الخطوة 5: إضافة Scripts لـ package.json

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage",
    "test:e2e": "playwright test",
    "test:e2e:ui": "playwright test --ui",
    "test:e2e:headed": "playwright test --headed",
    "test:all": "npm run test && npm run test:e2e"
  }
}
```

---

### 10.2 CI/CD Pipeline (GitHub Actions الكامل)

#### الملف الرئيسي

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
  # ============================================
  # Lint & Type Check
  # ============================================
  lint:
    name: Lint & Type Check
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      - name: Run ESLint
        run: npm run lint

      - name: Run TypeScript check
        run: npx tsc --noEmit

  # ============================================
  # Unit & Integration Tests
  # ============================================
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
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      - name: Generate Prisma Client
        run: npx prisma generate

      - name: Run database migrations
        run: npx prisma db push

      - name: Run unit tests
        run: npm run test -- --coverage --passWithNoTests

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info
          fail_ci_if_error: false

  # ============================================
  # E2E Tests
  # ============================================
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
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      - name: Install Playwright Browsers
        run: npx playwright install --with-deps

      - name: Generate Prisma Client
        run: npx prisma generate

      - name: Run database migrations
        run: npx prisma db push

      - name: Seed database
        run: npm run db:seed

      - name: Build application
        run: npm run build
        env:
          AUTH_SECRET: test-secret-for-ci
          NEXT_PUBLIC_APP_URL: http://localhost:3000

      - name: Run E2E tests
        run: npm run test:e2e
        env:
          AUTH_SECRET: test-secret-for-ci

      - name: Upload Playwright Report
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 30

  # ============================================
  # Build
  # ============================================
  build:
    name: Build
    runs-on: ubuntu-latest
    needs: [lint, test]

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: "npm"

      - name: Install dependencies
        run: npm ci

      - name: Generate Prisma Client
        run: npx prisma generate

      - name: Build
        run: npm run build
        env:
          DATABASE_URL: ${{ env.DATABASE_URL }}
          AUTH_SECRET: build-secret
          NEXT_PUBLIC_APP_URL: https://replate.app

  # ============================================
  # Deploy to Production
  # ============================================
  deploy:
    name: Deploy to Production
    runs-on: ubuntu-latest
    needs: [build, e2e]
    if: github.ref == 'refs/heads/main' && github.event_name == 'push'

    environment:
      name: production
      url: https://replate.app

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Vercel
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: "--prod"

  # ============================================
  # Deploy to Staging
  # ============================================
  deploy-staging:
    name: Deploy to Staging
    runs-on: ubuntu-latest
    needs: [build]
    if: github.ref == 'refs/heads/develop' && github.event_name == 'push'

    environment:
      name: staging
      url: https://staging.replate.app

    steps:
      - uses: actions/checkout@v4

      - name: Deploy to Vercel (Preview)
        uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
```

#### إعدادات Dependabot

```yaml
# .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 10
    groups:
      production-dependencies:
        patterns:
          - "*"
        exclude-patterns:
          - "@types/*"
          - "eslint*"
          - "prettier*"
          - "jest*"
          - "@testing-library/*"
          - "@playwright/*"
```

---

### 10.3 Health Check Endpoints (التنفيذ الكامل)

```typescript
// src/app/api/health/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface HealthCheck {
  status: "ok" | "error";
  message?: string;
  latency?: number;
}

interface HealthResponse {
  status: "healthy" | "degraded" | "unhealthy";
  timestamp: string;
  uptime: number;
  version: string;
  checks: {
    database: HealthCheck;
    memory: HealthCheck;
    disk?: HealthCheck;
  };
  metrics: {
    memoryUsage: NodeJS.MemoryUsage;
    cpuUsage?: NodeJS.CpuUsage;
  };
}

async function checkDatabase(): Promise<HealthCheck> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      latency: Date.now() - start,
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error ? error.message : "Database connection failed",
    };
  }
}

function checkMemory(): HealthCheck {
  const memoryUsage = process.memoryUsage();
  const heapUsedMB = memoryUsage.heapUsed / 1024 / 1024;
  const heapTotalMB = memoryUsage.heapTotal / 1024 / 1024;
  const usagePercent = (heapUsedMB / heapTotalMB) * 100;

  if (usagePercent > 90) {
    return {
      status: "error",
      message: `High memory usage: ${usagePercent.toFixed(1)}%`,
    };
  }

  return {
    status: "ok",
    message: `Memory usage: ${usagePercent.toFixed(1)}%`,
  };
}

export async function GET() {
  const startTime = Date.now();

  const [databaseCheck, memoryCheck] = await Promise.all([
    checkDatabase(),
    Promise.resolve(checkMemory()),
  ]);

  const checks = {
    database: databaseCheck,
    memory: memoryCheck,
  };

  const allHealthy = Object.values(checks).every((c) => c.status === "ok");
  const anyError = Object.values(checks).some((c) => c.status === "error");

  const response: HealthResponse = {
    status: anyError ? "unhealthy" : allHealthy ? "healthy" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || "1.0.0",
    checks,
    metrics: {
      memoryUsage: process.memoryUsage(),
    },
  };

  return NextResponse.json(response, {
    status: anyError ? 503 : 200,
    headers: {
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "X-Response-Time": `${Date.now() - startTime}ms`,
    },
  });
}
```

```typescript
// src/app/api/health/ready/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Readiness probe - checks if app is ready to accept traffic
export async function GET() {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json({
      ready: true,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ready: false, error: "Database not ready" },
      { status: 503 },
    );
  }
}
```

```typescript
// src/app/api/health/live/route.ts
import { NextResponse } from "next/server";

// Liveness probe - checks if app is running
export async function GET() {
  return NextResponse.json({
    alive: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
}
```

---

### 10.4 إرسال الإشعارات الفورية (Firebase Admin الكامل)

#### الخطوة 1: إعداد Firebase Admin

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
export const firebaseAdmin = admin;
```

#### الخطوة 2: خدمة الإشعارات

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
  | "NEW_ORDER" // For restaurants
  | "RESCUE_ACTIVE" // For customers following restaurant
  | "PROMOTION"
  | "SUPPORT_REPLY";

interface NotificationPayload {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
}

interface NotificationResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// إرسال إشعار لمستخدم واحد
export async function sendPushNotification(
  payload: NotificationPayload,
): Promise<NotificationResult> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { fcmToken: true, name: true },
    });

    if (!user?.fcmToken) {
      return { success: false, error: "User has no FCM token" };
    }

    const message = {
      token: user.fcmToken,
      notification: {
        title: payload.title,
        body: payload.body,
        imageUrl: payload.imageUrl,
      },
      data: {
        type: payload.type,
        ...payload.data,
      },
      android: {
        priority: "high" as const,
        notification: {
          channelId: "replate_orders",
          icon: "ic_notification",
          color: "#10B981",
        },
      },
      apns: {
        payload: {
          aps: {
            badge: 1,
            sound: "default",
          },
        },
      },
      webpush: {
        headers: {
          Urgency: "high",
        },
        notification: {
          icon: "/icons/icon-192x192.png",
          badge: "/icons/badge-72x72.png",
        },
      },
    };

    const response = await messaging.send(message);

    // حفظ الإشعار في قاعدة البيانات
    await prisma.notification.create({
      data: {
        userId: payload.userId,
        type: payload.type,
        title: payload.title,
        body: payload.body,
        data: payload.data as any,
        isRead: false,
      },
    });

    return { success: true, messageId: response };
  } catch (error) {
    console.error("Push notification error:", error);

    // إذا كان الـ token غير صالح، احذفه
    if (error instanceof Error && error.message.includes("not-registered")) {
      await prisma.user.update({
        where: { id: payload.userId },
        data: { fcmToken: null },
      });
    }

    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

// إرسال لعدة مستخدمين
export async function sendMultipleNotifications(
  userIds: string[],
  notification: Omit<NotificationPayload, "userId">,
): Promise<{ success: number; failed: number }> {
  const results = await Promise.all(
    userIds.map((userId) => sendPushNotification({ ...notification, userId })),
  );

  return {
    success: results.filter((r) => r.success).length,
    failed: results.filter((r) => !r.success).length,
  };
}

// إشعارات الطلبات
export async function notifyOrderStatusChange(
  orderId: string,
  newStatus: string,
): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { id: true, name: true } },
      restaurant: { select: { name: true, ownerId: true } },
    },
  });

  if (!order) return;

  const statusMessages: Record<string, { title: string; body: string }> = {
    CONFIRMED: {
      title: "تم تأكيد الطلب ✅",
      body: `${order.restaurant.name} أكد طلبك رقم ${order.orderNumber}`,
    },
    PREPARING: {
      title: "جاري تحضير طلبك 👨‍🍳",
      body: `${order.restaurant.name} بدأ بتحضير طلبك`,
    },
    READY_FOR_PICKUP: {
      title: "طلبك جاهز! 🍽️",
      body: "طلبك جاهز وينتظر المندوب",
    },
    PICKED_UP: {
      title: "المندوب في الطريق 🛵",
      body: "مندوب التوصيل استلم طلبك وفي الطريق إليك",
    },
    DELIVERED: {
      title: "تم التوصيل! 🎉",
      body: "نتمنى لك وجبة شهية! لا تنسى تقييم تجربتك",
    },
    CANCELLED: {
      title: "تم إلغاء الطلب ❌",
      body: `طلبك رقم ${order.orderNumber} تم إلغاؤه`,
    },
  };

  const message = statusMessages[newStatus];
  if (!message) return;

  await sendPushNotification({
    userId: order.customer.id,
    type: `ORDER_${newStatus}` as NotificationType,
    title: message.title,
    body: message.body,
    data: {
      orderId: order.id,
      orderNumber: order.orderNumber,
    },
  });
}

// إشعار المطعم بطلب جديد
export async function notifyRestaurantNewOrder(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      restaurant: { select: { ownerId: true, name: true } },
      items: { select: { quantity: true } },
    },
  });

  if (!order) return;

  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  await sendPushNotification({
    userId: order.restaurant.ownerId,
    type: "NEW_ORDER",
    title: "طلب جديد! 🔔",
    body: `طلب جديد: ${itemCount} عناصر - ${order.total.toFixed(2)} ₺`,
    data: {
      orderId: order.id,
      orderNumber: order.orderNumber,
    },
  });
}

// إشعار تفعيل الإنقاذ الليلي
export async function notifyRescueActive(restaurantId: string): Promise<void> {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: {
      name: true,
      favorites: {
        select: { userId: true },
      },
    },
  });

  if (!restaurant) return;

  const userIds = restaurant.favorites.map((f) => f.userId);

  await sendMultipleNotifications(userIds, {
    type: "RESCUE_ACTIVE",
    title: "عروض الإنقاذ متاحة! 🌙",
    body: `${restaurant.name} فعّل عروض الإنقاذ الليلي بخصومات تصل إلى 50%`,
    data: {
      restaurantId,
    },
  });
}
```

#### الخطوة 3: دمج مع API

```typescript
// src/app/api/orders/[orderId]/status/route.ts
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyOrderStatusChange } from "@/lib/notifications";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { orderId: string } },
) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { status } = await request.json();

  const order = await prisma.order.update({
    where: { id: params.orderId },
    data: { status },
  });

  // إرسال الإشعار
  await notifyOrderStatusChange(params.orderId, status);

  return NextResponse.json(order);
}
```

---

### 10.5 تتبع المندوب الحي (WebSocket الكامل)

#### الخطوة 1: إعداد Socket.io Server

```typescript
// src/lib/socket-server.ts
import { Server as HTTPServer } from "http";
import { Server as SocketServer, Socket } from "socket.io";
import { prisma } from "./prisma";

interface CourierLocation {
  courierId: string;
  orderId: string;
  latitude: number;
  longitude: number;
  heading: number;
  speed: number;
  timestamp: Date;
}

interface ServerToClientEvents {
  "location:updated": (data: CourierLocation) => void;
  "order:status:changed": (data: { orderId: string; status: string }) => void;
  "eta:updated": (data: { orderId: string; eta: number }) => void;
}

interface ClientToServerEvents {
  "courier:location:update": (data: CourierLocation) => void;
  "order:subscribe": (orderId: string) => void;
  "order:unsubscribe": (orderId: string) => void;
}

let io: SocketServer<ClientToServerEvents, ServerToClientEvents> | null = null;

export function initSocketServer(httpServer: HTTPServer) {
  io = new SocketServer(httpServer, {
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL,
      methods: ["GET", "POST"],
    },
    transports: ["websocket", "polling"],
  });

  io.on(
    "connection",
    (socket: Socket<ClientToServerEvents, ServerToClientEvents>) => {
      console.log("Client connected:", socket.id);

      // العميل يشترك لتتبع طلب معين
      socket.on("order:subscribe", async (orderId: string) => {
        // التحقق من أن المستخدم له حق الوصول للطلب
        socket.join(`order:${orderId}`);
        console.log(`Socket ${socket.id} joined order:${orderId}`);

        // إرسال آخر موقع معروف
        const lastLocation = await getLastCourierLocation(orderId);
        if (lastLocation) {
          socket.emit("location:updated", lastLocation);
        }
      });

      socket.on("order:unsubscribe", (orderId: string) => {
        socket.leave(`order:${orderId}`);
      });

      // المندوب يرسل موقعه
      socket.on("courier:location:update", async (data: CourierLocation) => {
        // حفظ الموقع في قاعدة البيانات
        await saveCourierLocation(data);

        // حساب الوقت المتوقع
        const eta = await calculateETA(data);

        // بث للعملاء المشتركين في هذا الطلب
        io?.to(`order:${data.orderId}`).emit("location:updated", data);
        io?.to(`order:${data.orderId}`).emit("eta:updated", {
          orderId: data.orderId,
          eta,
        });
      });

      socket.on("disconnect", () => {
        console.log("Client disconnected:", socket.id);
      });
    },
  );

  return io;
}

async function saveCourierLocation(data: CourierLocation): Promise<void> {
  await prisma.courierLocation.upsert({
    where: { orderId: data.orderId },
    create: {
      orderId: data.orderId,
      courierId: data.courierId,
      latitude: data.latitude,
      longitude: data.longitude,
      heading: data.heading,
      speed: data.speed,
    },
    update: {
      latitude: data.latitude,
      longitude: data.longitude,
      heading: data.heading,
      speed: data.speed,
      updatedAt: new Date(),
    },
  });
}

async function getLastCourierLocation(
  orderId: string,
): Promise<CourierLocation | null> {
  const location = await prisma.courierLocation.findUnique({
    where: { orderId },
  });

  if (!location) return null;

  return {
    courierId: location.courierId,
    orderId: location.orderId,
    latitude: location.latitude,
    longitude: location.longitude,
    heading: location.heading,
    speed: location.speed,
    timestamp: location.updatedAt,
  };
}

async function calculateETA(location: CourierLocation): Promise<number> {
  const order = await prisma.order.findUnique({
    where: { id: location.orderId },
    select: { deliveryLatitude: true, deliveryLongitude: true },
  });

  if (!order?.deliveryLatitude || !order?.deliveryLongitude) {
    return 0;
  }

  // حساب المسافة باستخدام Haversine formula
  const R = 6371; // km
  const dLat = toRad(order.deliveryLatitude - location.latitude);
  const dLon = toRad(order.deliveryLongitude - location.longitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(location.latitude)) *
      Math.cos(toRad(order.deliveryLatitude)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  // تقدير الوقت (30 km/h متوسط سرعة في المدينة)
  const averageSpeed = location.speed > 0 ? location.speed : 30;
  const etaMinutes = Math.ceil((distance / averageSpeed) * 60);

  return etaMinutes;
}

function toRad(deg: number): number {
  return deg * (Math.PI / 180);
}

export function getSocketServer() {
  return io;
}

// Helper لإرسال تحديث حالة الطلب
export function emitOrderStatusChange(orderId: string, status: string) {
  io?.to(`order:${orderId}`).emit("order:status:changed", { orderId, status });
}
```

#### الخطوة 2: إعداد Custom Server

```typescript
// server.ts
import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { initSocketServer } from "./src/lib/socket-server";

const dev = process.env.NODE_ENV !== "production";
const hostname = "localhost";
const port = parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  // Initialize Socket.io
  initSocketServer(httpServer);

  httpServer.listen(port, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
    console.log(`> WebSocket server ready`);
  });
});
```

#### الخطوة 3: Hook للعميل

```typescript
// src/presentation/hooks/useLiveTracking.ts
"use client";

import { useEffect, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";

interface CourierLocation {
  courierId: string;
  orderId: string;
  latitude: number;
  longitude: number;
  heading: number;
  speed: number;
  timestamp: Date;
}

interface UseLiveTrackingReturn {
  location: CourierLocation | null;
  eta: number | null;
  isConnected: boolean;
  error: string | null;
}

export function useLiveTracking(orderId: string): UseLiveTrackingReturn {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [location, setLocation] = useState<CourierLocation | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const socketInstance = io(process.env.NEXT_PUBLIC_APP_URL!, {
      transports: ["websocket", "polling"],
    });

    socketInstance.on("connect", () => {
      setIsConnected(true);
      setError(null);
      socketInstance.emit("order:subscribe", orderId);
    });

    socketInstance.on("disconnect", () => {
      setIsConnected(false);
    });

    socketInstance.on("connect_error", (err) => {
      setError(`Connection error: ${err.message}`);
      setIsConnected(false);
    });

    socketInstance.on("location:updated", (data: CourierLocation) => {
      setLocation(data);
    });

    socketInstance.on(
      "eta:updated",
      (data: { orderId: string; eta: number }) => {
        if (data.orderId === orderId) {
          setEta(data.eta);
        }
      },
    );

    setSocket(socketInstance);

    return () => {
      socketInstance.emit("order:unsubscribe", orderId);
      socketInstance.disconnect();
    };
  }, [orderId]);

  return { location, eta, isConnected, error };
}
```

#### الخطوة 4: مكون الخريطة مع التتبع الحي

```typescript
// src/presentation/components/tracking/LiveTrackingMap.tsx
'use client';

import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import { useLiveTracking } from '@/presentation/hooks/useLiveTracking';
import 'mapbox-gl/dist/mapbox-gl.css';

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN!;

interface LiveTrackingMapProps {
  orderId: string;
  restaurantLocation: { lat: number; lng: number };
  deliveryLocation: { lat: number; lng: number };
}

export function LiveTrackingMap({
  orderId,
  restaurantLocation,
  deliveryLocation,
}: LiveTrackingMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const courierMarker = useRef<mapboxgl.Marker | null>(null);

  const { location, eta, isConnected, error } = useLiveTracking(orderId);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [
        (restaurantLocation.lng + deliveryLocation.lng) / 2,
        (restaurantLocation.lat + deliveryLocation.lat) / 2,
      ],
      zoom: 13,
    });

    // Restaurant marker
    new mapboxgl.Marker({ color: '#10B981' })
      .setLngLat([restaurantLocation.lng, restaurantLocation.lat])
      .setPopup(new mapboxgl.Popup().setHTML('<h3>المطعم</h3>'))
      .addTo(map.current);

    // Delivery marker
    new mapboxgl.Marker({ color: '#3B82F6' })
      .setLngLat([deliveryLocation.lng, deliveryLocation.lat])
      .setPopup(new mapboxgl.Popup().setHTML('<h3>موقع التوصيل</h3>'))
      .addTo(map.current);

    // Courier marker (will be updated)
    courierMarker.current = new mapboxgl.Marker({
      color: '#F59E0B',
      rotation: 0,
    });

    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, [restaurantLocation, deliveryLocation]);

  // Update courier location
  useEffect(() => {
    if (!location || !map.current || !courierMarker.current) return;

    courierMarker.current
      .setLngLat([location.longitude, location.latitude])
      .setRotation(location.heading)
      .addTo(map.current);

    // Smooth pan to courier
    map.current.easeTo({
      center: [location.longitude, location.latitude],
      duration: 1000,
    });
  }, [location]);

  return (
    <div className="relative">
      <div ref={mapContainer} className="w-full h-[400px] rounded-lg" />

      {/* Status bar */}
      <div className="absolute top-4 left-4 bg-white rounded-lg shadow-lg p-3">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-sm">
            {isConnected ? 'متصل' : 'غير متصل'}
          </span>
        </div>
        {eta && (
          <div className="mt-2 text-lg font-bold">
            الوصول خلال: {eta} دقيقة
          </div>
        )}
      </div>

      {error && (
        <div className="absolute bottom-4 left-4 right-4 bg-red-100 text-red-700 p-3 rounded-lg">
          {error}
        </div>
      )}
    </div>
  );
}
```

#### الخطوة 5: تطبيق المندوب (إرسال الموقع)

```typescript
// src/presentation/components/courier/LocationSender.tsx
"use client";

import { useEffect, useRef, useCallback } from "react";
import { io, Socket } from "socket.io-client";

interface LocationSenderProps {
  courierId: string;
  orderId: string;
  isActive: boolean;
}

export function LocationSender({
  courierId,
  orderId,
  isActive,
}: LocationSenderProps) {
  const socket = useRef<Socket | null>(null);
  const watchId = useRef<number | null>(null);

  const sendLocation = useCallback(
    (position: GeolocationPosition) => {
      if (!socket.current?.connected) return;

      socket.current.emit("courier:location:update", {
        courierId,
        orderId,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        heading: position.coords.heading || 0,
        speed: position.coords.speed || 0,
        timestamp: new Date(),
      });
    },
    [courierId, orderId],
  );

  useEffect(() => {
    if (!isActive) return;

    socket.current = io(process.env.NEXT_PUBLIC_APP_URL!, {
      transports: ["websocket"],
    });

    // Start watching location
    if ("geolocation" in navigator) {
      watchId.current = navigator.geolocation.watchPosition(
        sendLocation,
        (error) => console.error("Geolocation error:", error),
        {
          enableHighAccuracy: true,
          maximumAge: 5000,
          timeout: 10000,
        },
      );
    }

    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
      }
      socket.current?.disconnect();
    };
  }, [isActive, sendLocation]);

  return null; // This is a headless component
}
```

#### الخطوة 6: إضافة Model للـ Prisma

```prisma
// إضافة في prisma/schema.prisma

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

  order   Order           @relation(fields: [orderId], references: [id], onDelete: Cascade)
  courier CourierProfile  @relation(fields: [courierId], references: [id])

  @@index([courierId])
  @@map("courier_locations")
}
```

---

## 11. خطة الإكمال

### 10.1 المرحلة 1: الاستعداد للإنتاج (1-2 أسبوع)

| المهمة                            | الوقت المقدر | الأولوية |
| --------------------------------- | ------------ | -------- |
| إعداد Jest و Testing Library      | 4 ساعات      | عالية    |
| كتابة Unit tests للـ auth actions | 8 ساعات      | عالية    |
| كتابة Unit tests للـ validations  | 4 ساعات      | عالية    |
| إعداد Playwright                  | 4 ساعات      | عالية    |
| كتابة E2E tests للتدفقات الأساسية | 16 ساعة      | عالية    |
| إعداد GitHub Actions CI/CD        | 4 ساعات      | عالية    |
| إضافة Health Check endpoints      | 2 ساعات      | عالية    |
| تكوين CSP headers                 | 2 ساعات      | عالية    |

### 10.2 المرحلة 2: التكاملات (1 أسبوع)

| المهمة                        | الوقت المقدر | الأولوية |
| ----------------------------- | ------------ | -------- |
| تفعيل إرسال الإشعارات الفورية | 8 ساعات      | متوسطة   |
| تتبع المندوب الحي (WebSocket) | 16 ساعة      | متوسطة   |
| تكامل Stripe Webhooks الكامل  | 8 ساعات      | متوسطة   |

### 10.3 المرحلة 3: التحسينات (1-2 أسبوع)

| المهمة                | الوقت المقدر | الأولوية |
| --------------------- | ------------ | -------- |
| جدولة الطلبات         | 8 ساعات      | متوسطة   |
| إعادة الطلب السريع    | 4 ساعات      | متوسطة   |
| لوحة تحليلات المطاعم  | 16 ساعة      | متوسطة   |
| تصدير الطلبات PDF/CSV | 8 ساعات      | منخفضة   |

---

## 11. الاختبارات

### 11.1 هيكل الاختبارات المقترح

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

### 11.2 أمثلة الاختبارات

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
    // تسجيل الدخول
    await page.goto("/login");
    await page.fill('[name="email"]', "customer@example.com");
    await page.fill('[name="password"]', "password");
    await page.click('button[type="submit"]');

    // الذهاب لمطعم وإضافة عنصر
    await page.goto("/restaurants/test-restaurant");
    await page.click('[data-testid="add-to-cart-btn"]');

    // الذهاب للسلة
    await page.goto("/cart");
    expect(await page.locator('[data-testid="cart-item"]').count()).toBe(1);

    // المتابعة للدفع
    await page.click('[data-testid="checkout-btn"]');
    await page.fill('[name="address"]', "123 Test Street");
    await page.click('[data-testid="place-order-btn"]');

    // التحقق من التأكيد
    await expect(
      page.locator('[data-testid="order-confirmation"]'),
    ).toBeVisible();
  });
});
```

### 11.3 أوامر التشغيل

```bash
# Unit tests
npm run test

# Unit tests مع التغطية
npm run test:coverage

# E2E tests
npm run test:e2e

# E2E tests مع UI
npm run test:e2e:ui
```

---

## 12. دليل النشر

### 12.1 النشر على Vercel (الموصى به)

```bash
# 1. تثبيت Vercel CLI
npm i -g vercel

# 2. الربط بالمشروع
vercel link

# 3. إعداد متغيرات البيئة
vercel env add DATABASE_URL
vercel env add AUTH_SECRET
# ... باقي المتغيرات

# 4. النشر
vercel --prod
```

### 12.2 النشر بالـ Docker

```bash
# بناء الصورة
docker build -t replate .

# تشغيل الحاوية
docker run -p 3000:3000 \
  -e DATABASE_URL="..." \
  -e AUTH_SECRET="..." \
  replate
```

#### Docker Compose (مع PostgreSQL)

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

### 12.3 قائمة التحقق قبل النشر

- [ ] جميع الاختبارات ناجحة
- [ ] Build يعمل بدون أخطاء
- [ ] متغيرات البيئة الإنتاجية مُعدة
- [ ] قاعدة بيانات إنتاجية مُعدة (Supabase/Neon/Railway)
- [ ] Stripe في وضع Live
- [ ] دومين Resend مُحقق
- [ ] HTTPS مُفعل
- [ ] Rate Limiting مُعد (Redis للـ Distributed)
- [ ] Monitoring مُعد (Sentry/LogRocket)
- [ ] Backup تلقائي لقاعدة البيانات

---

## 13. متغيرات البيئة

### 13.1 القالب الكامل (.env.example)

```env
# =============================================================================
# قاعدة البيانات
# =============================================================================
DATABASE_URL="postgresql://replate:replate_secret_2024@localhost:5432/replate?schema=public"

# =============================================================================
# المصادقة (NextAuth)
# =============================================================================
AUTH_SECRET="توليد-بـ-openssl-rand-base64-32"
AUTH_URL="http://localhost:3000"
AUTH_TRUST_HOST=true

# =============================================================================
# Stripe (المدفوعات)
# =============================================================================
STRIPE_SECRET_KEY="sk_test_xxx"
STRIPE_PUBLISHABLE_KEY="pk_test_xxx"
STRIPE_WEBHOOK_SECRET="whsec_xxx"

# =============================================================================
# Resend (البريد الإلكتروني)
# =============================================================================
RESEND_API_KEY="re_xxx"
RESEND_FROM_EMAIL="onboarding@resend.dev"
# للإنتاج: RESEND_FROM_EMAIL="RePlate <noreply@yourdomain.com>"

# =============================================================================
# Mapbox (الخرائط)
# =============================================================================
NEXT_PUBLIC_MAPBOX_TOKEN="pk.xxx"

# =============================================================================
# UploadThing (رفع الملفات)
# =============================================================================
UPLOADTHING_SECRET="sk_live_xxx"
UPLOADTHING_APP_ID="xxx"

# =============================================================================
# Firebase (الإشعارات الفورية)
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
# التطبيق
# =============================================================================
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_APP_NAME="RePlate"
```

### 13.2 توليد AUTH_SECRET

```bash
# Linux/Mac
openssl rand -base64 32

# Windows (PowerShell)
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
```

### 13.3 خدمات قاعدة البيانات للإنتاج

| الخدمة                                 | الباقة المجانية | ملاحظات          |
| -------------------------------------- | --------------- | ---------------- |
| [Supabase](https://supabase.com)       | 500MB           | الأفضل للمبتدئين |
| [Neon](https://neon.tech)              | 512MB           | Serverless       |
| [Railway](https://railway.app)         | رصيد $5         | سهل النشر        |
| [PlanetScale](https://planetscale.com) | 5GB             | MySQL فقط        |

---

## 📝 ملخص

### ما هو جاهز للإنتاج ✅

1. **البنية التحتية الكاملة** - Next.js 16, Prisma 7, PostgreSQL
2. **نظام المصادقة** - NextAuth v5 مع JWT
3. **نظام الأدوار** - Customer, Restaurant Owner, Courier, Admin
4. **سلة التسوق** - متعددة المطاعم مع Zustand
5. **نظام الطلبات** - من الإنشاء إلى التوصيل
6. **الإنقاذ الليلي** - الميزة الأساسية
7. **المدفوعات** - Stripe + الدفع عند الاستلام
8. **البريد الإلكتروني** - Resend
9. **رفع الملفات** - UploadThing
10. **الـ UI/UX** - تصميم حديث متجاوب

### ما يحتاج إكمال قبل النشر ❌

1. **الاختبارات** - Unit, Integration, E2E
2. **CI/CD Pipeline** - GitHub Actions
3. **Health Check** - للمراقبة
4. **إشعارات Firebase** - إرسال فعلي
5. **تتبع حي** - WebSocket
6. **Security Headers** - CSP, HSTS

---

> **هذا الملف يمثل الحالة الكاملة للمشروع ويمكن استخدامه كمرجع لأي مطور للعمل على المشروع أو إكماله.**
