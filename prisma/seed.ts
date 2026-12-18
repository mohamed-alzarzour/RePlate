import 'dotenv/config';
import {
  Allergen,
  CuisineType,
  DayOfWeek,
  DietaryTag,
  PrismaClient,
  type Restaurant,
  type User,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { hash } from 'bcryptjs';

if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('❌ Refusing to run destructive seed script in production!');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// Hosted food & restaurant photography (UploadThing CDN — stored in DB, not repo files)
const SEED_MEDIA = {
  restaurants: {
    TURKISH: 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mq3NRGROAxpO4JBilPg8bZS5hm1WeTtI0djNq',
    MEDITERRANEAN: 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mP6VrP2H83NiphoKXsgCzyOlJ1Lvc0BHYaTWS',
    BBQ: 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mP6VrP2H83NiphoKXsgCzyOlJ1Lvc0BHYaTWS',
    BAKERY: 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mLjOL7whRQ0oOL1DmUK5xiy7G8tf269HJYhZu',
    SEAFOOD: 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mcWuh8q2gExBHw7RiQqJ503WMzet2pG9DKubf',
  } as Partial<Record<CuisineType, string>>,
  meals: {
    'Signature Main Course': 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mRhbeeyC4kmsuv7VD4Z2GXfeATnaBjicCE38h',
    'House Mezze Platter': 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mWplQ6FDUqtuwQd1x3DMhsYObzApkC0Z9NFSG',
    'Fresh Garden Salad': 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4m9FSO6hI25zTnKU9vmbquWrRo7X0GdZpt1eBx',
    'Traditional Ayran': 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4mlz77JFA8Pn3JAK7kbcz09dUW1p26vaTr4NGt',
    'Pistachio Baklava (3 pcs)': 'https://qm903f81dj.ufs.sh/f/SYh2kPbeID4max3upFq9ehvHEdlK2OUZ4pW6VqLNbsnPim98',
  } as Record<string, string>,
};

interface SeedRestaurantDef {
  name: string;
  slug: string;
  cuisine: CuisineType;
  priceRange: string;
  deliveryFee: number;
  minimumOrderAmount: number;
  desc: string;
  rating: number;
  reviewCount: number;
  /** '24_7' = open 00:00-23:59 for anytime testing (including 06:30 AM); 'DAYTIME' = 09:00-22:00; 'MANUAL' = autoOpenEnabled:false */
  scheduleMode: '24_7' | 'DAYTIME' | 'MANUAL';
  country?: string;
  timezone?: string;
  paymentMethods?: string[];
}

const REGIONS: Record<
  'Karabük' | 'Kastamonu' | 'Bolu' | 'Tunis',
  {
    country: string;
    timezone: string;
    restaurants: SeedRestaurantDef[];
    coords: { lat: number; lng: number };
    zip: string;
  }
> = {
  Karabük: {
    country: 'Turkey',
    timezone: 'Europe/Istanbul',
    restaurants: [
      {
        name: 'Safranbolu Sofrası',
        slug: 'safranbolu-sofrasi',
        cuisine: 'TURKISH',
        priceRange: '₺₺',
        deliveryFee: 15,
        minimumOrderAmount: 100,
        desc: 'Authentic Safranbolu cuisine with traditional recipes — open 24/7 for testing.',
        rating: 4.8,
        reviewCount: 42,
        scheduleMode: '24_7',
      },
      {
        name: 'Karabük Kebap Evi',
        slug: 'karabuk-kebap',
        cuisine: 'MEDITERRANEAN',
        priceRange: '₺₺',
        deliveryFee: 12,
        minimumOrderAmount: 90,
        desc: 'Premium charcoal-grilled kebabs prepared fresh — open 24/7 for testing.',
        rating: 4.6,
        reviewCount: 31,
        scheduleMode: '24_7',
      },
      {
        name: 'Yeşil Vadi Cafe',
        slug: 'yesil-vadi',
        cuisine: 'BAKERY',
        priceRange: '₺',
        deliveryFee: 0,
        minimumOrderAmount: 60,
        desc: 'Artisan pastries, sourdough breads, and Turkish coffee (daytime schedule 09:00–22:00).',
        rating: 4.7,
        reviewCount: 28,
        scheduleMode: 'DAYTIME',
      },
    ],
    coords: { lat: 41.2061, lng: 32.6204 },
    zip: '78000',
  },
  Kastamonu: {
    country: 'Turkey',
    timezone: 'Europe/Istanbul',
    restaurants: [
      {
        name: 'Kastamonu Mantı House',
        slug: 'kastamonu-manti',
        cuisine: 'TURKISH',
        priceRange: '₺₺',
        deliveryFee: 15,
        minimumOrderAmount: 85,
        desc: 'Handmade Kastamonu mantı, etli ekmek, and Black Sea classics — open 24/7.',
        rating: 4.9,
        reviewCount: 54,
        scheduleMode: '24_7',
      },
      {
        name: 'İnebolu Balık',
        slug: 'inebolu-balik',
        cuisine: 'SEAFOOD',
        priceRange: '₺₺₺',
        deliveryFee: 20,
        minimumOrderAmount: 150,
        desc: 'Fresh Black Sea fish delivered daily from İnebolu harbor — open 24/7.',
        rating: 4.5,
        reviewCount: 19,
        scheduleMode: '24_7',
      },
      {
        name: 'Ilgaz Mountain Grill',
        slug: 'ilgaz-grill',
        cuisine: 'BBQ',
        priceRange: '₺₺',
        deliveryFee: 18,
        minimumOrderAmount: 120,
        desc: 'Wood-fired meats configured in Manual Daily Open mode (owner opens manually each day).',
        rating: 4.4,
        reviewCount: 23,
        scheduleMode: 'MANUAL',
      },
    ],
    coords: { lat: 41.3887, lng: 33.7827 },
    zip: '37000',
  },
  Bolu: {
    country: 'Turkey',
    timezone: 'Europe/Istanbul',
    restaurants: [
      {
        name: 'Abant Gölü Restaurant',
        slug: 'abant-golu',
        cuisine: 'TURKISH',
        priceRange: '₺₺₺',
        deliveryFee: 20,
        minimumOrderAmount: 130,
        desc: "Lakeside dining showcasing Bolu's culinary heritage — open 24/7 for testing.",
        rating: 4.7,
        reviewCount: 37,
        scheduleMode: '24_7',
      },
    ],
    coords: { lat: 40.7356, lng: 31.6061 },
    zip: '14000',
  },
  Tunis: {
    country: 'Tunisia',
    timezone: 'Africa/Tunis',
    restaurants: [
      {
        name: 'Carthage Bistro',
        slug: 'carthage-bistro',
        cuisine: 'MEDITERRANEAN',
        priceRange: '$$',
        deliveryFee: 4,
        minimumOrderAmount: 15,
        desc: 'Tunisian coastal grill & couscous (multi-region TND cash-on-delivery demo — open 24/7).',
        rating: 4.8,
        reviewCount: 26,
        scheduleMode: '24_7',
        paymentMethods: ['CASH'],
      },
    ],
    coords: { lat: 36.8065, lng: 10.1815 },
    zip: '1000',
  },
};

const ALL_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

interface SeedMenuDef {
  name: string;
  desc: string;
  price: number;
  category: string;
  calories: number;
  prepTime: number;
  isPopular: boolean;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
  withOptions?: boolean;
}

const MENU_ITEMS: SeedMenuDef[] = [
  {
    name: 'Signature Main Course',
    desc: "Our chef's finest slow-cooked house special served with warm flatbread.",
    price: 180,
    category: 'Main Course',
    calories: 680,
    prepTime: 25,
    isPopular: true,
    allergens: ['GLUTEN'],
    dietaryTags: ['HALAL', 'HIGH_PROTEIN'],
    withOptions: true,
  },
  {
    name: 'House Mezze Platter',
    desc: 'Assorted traditional starters with olive oil, yogurt dips, and roasted peppers.',
    price: 85,
    category: 'Starters',
    calories: 320,
    prepTime: 10,
    isPopular: true,
    allergens: ['MILK', 'SESAME'],
    dietaryTags: ['VEGETARIAN', 'HALAL'],
  },
  {
    name: 'Fresh Garden Salad',
    desc: 'Crisp seasonal greens, cherry tomatoes, pomegranate dressing, and toasted walnuts.',
    price: 65,
    category: 'Salads',
    calories: 210,
    prepTime: 8,
    isPopular: false,
    allergens: ['TREE_NUTS'],
    dietaryTags: ['VEGAN', 'VEGETARIAN', 'GLUTEN_FREE'],
  },
  {
    name: 'Traditional Ayran',
    desc: 'Chilled, frothy house-made yogurt drink.',
    price: 35,
    category: 'Drinks',
    calories: 95,
    prepTime: 2,
    isPopular: false,
    allergens: ['MILK'],
    dietaryTags: ['VEGETARIAN', 'GLUTEN_FREE', 'HALAL'],
  },
  {
    name: 'Pistachio Baklava (3 pcs)',
    desc: 'Hand-rolled flaky pastry filled with Gaziantep pistachios and light syrup.',
    price: 95,
    category: 'Desserts',
    calories: 440,
    prepTime: 5,
    isPopular: true,
    allergens: ['GLUTEN', 'TREE_NUTS', 'MILK'],
    dietaryTags: ['VEGETARIAN', 'HALAL'],
  },
];

async function clearDatabase() {
  // Delete in strict reverse-dependency order so FK RESTRICT constraints never fail
  await prisma.portalActivityLog.deleteMany();
  await prisma.courierRequest.deleteMany();
  await prisma.courierApplicationMessage.deleteMany();
  await prisma.courierApplication.deleteMany();
  await prisma.deliveryPricingRule.deleteMany();
  await prisma.systemSetting.deleteMany();
  await prisma.webhookEvent.deleteMany();
  await prisma.couponUsage.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.ticketMessage.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.modificationRequest.deleteMany();
  await prisma.reviewResponse.deleteMany();
  await prisma.review.deleteMany();
  await prisma.favorite.deleteMany();
  await prisma.offer.deleteMany();
  await prisma.nightlyRescueClaim.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.orderStatusHistory.deleteMany();
  await prisma.order.deleteMany();
  await prisma.orderGroup.deleteMany();
  await prisma.coupon.deleteMany();
  await prisma.nightlyRescueItem.deleteMany();
  await prisma.menuItemOptionChoice.deleteMany();
  await prisma.menuItemOption.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.restaurantTask.deleteMany();
  await prisma.operatingHours.deleteMany();
  await prisma.address.deleteMany();
  await prisma.courierProfile.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.restaurant.deleteMany();
  await prisma.user.deleteMany();
}

async function main() {
  console.log('🗑️  Clearing database...');
  await clearDatabase();
  console.log('  ✓ Database cleared\n');

  const passwordHash = await hash('password123', 12);
  const now = new Date();

  // =====================================================
  // 1. ADMINS (FULL 3-TIER GLOBAL -> REGION -> CITY PYRAMID)
  // =====================================================
  console.log('👑 Creating 3-tier admin pyramid...');

  const globalAdmin = await prisma.user.create({
    data: {
      name: 'Mohamed Alzarzour',
      surname: 'Alzarzour',
      email: 'admin@replate.com',
      phone: '+90 555 000 0001',
      employeeNumber: 'ADM-2026-001',
      department: 'Global Executive',
      jobTitle: 'Super Administrator',
      adminTier: 'GLOBAL',
      adminScopeRegion: null,
      adminNotes: 'Global platform owner with worldwide governance oversight.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: [],
    },
  });

  await prisma.user.create({
    data: {
      name: 'Selim Demir',
      surname: 'Demir',
      email: 'superadmin2@replate.com',
      phone: '+90 555 210 3405',
      employeeNumber: 'ADM-2026-005',
      department: 'Executive Governance',
      jobTitle: 'Super Administrator (Trust & Policy)',
      adminTier: 'GLOBAL',
      adminScopeRegion: null,
      supervisorId: null,
      adminNotes: 'Second Global Super Admin for direct admin escalation selection.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: [],
    },
  });

  const regionalTurkey = await prisma.user.create({
    data: {
      name: 'Kemal Demir',
      surname: 'Demir',
      email: 'admin.karabuk@replate.com',
      phone: '+90 555 210 3401',
      employeeNumber: 'ADM-2026-002',
      department: 'Regional Operations',
      jobTitle: 'Regional Operations Admin',
      adminTier: 'REGION',
      adminScopeRegion: 'Turkey',
      supervisorId: globalAdmin.id,
      adminNotes: 'Turkey regional director — supervises Karabük, Kastamonu & Bolu city admins.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: ['Karabük', 'Bolu', 'Kastamonu'],
    },
  });

  const regionalTunisia = await prisma.user.create({
    data: {
      name: 'Youssef Ben Ali',
      surname: 'Ben Ali',
      email: 'admin.tunisia@replate.com',
      phone: '+216 55 123 456',
      employeeNumber: 'ADM-2026-006',
      department: 'North Africa Operations',
      jobTitle: 'Regional Operations Admin (Tunisia)',
      adminTier: 'REGION',
      adminScopeRegion: 'Tunisia',
      supervisorId: globalAdmin.id,
      adminNotes: 'Tunisia regional operations — TND cash-only multi-region testing.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: ['Tunis'],
    },
  });

  const cityKarabuk = await prisma.user.create({
    data: {
      name: 'Elif Aydın',
      surname: 'Aydın',
      email: 'admin.elif@replate.com',
      phone: '+90 555 210 3402',
      employeeNumber: 'ADM-2026-003',
      department: 'Partner Onboarding',
      jobTitle: 'City Partner Specialist',
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: regionalTurkey.id,
      adminNotes: 'Handles Karabük restaurants, orders, couriers & modification requests.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: ['Karabük'],
    },
  });

  const cityKastamonu = await prisma.user.create({
    data: {
      name: 'Mehmet Arslan',
      surname: 'Arslan',
      email: 'admin.kastamonu@replate.com',
      phone: '+90 555 210 3403',
      employeeNumber: 'ADM-2026-004',
      department: 'Customer Trust & Safety',
      jobTitle: 'City Operations Admin',
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: regionalTurkey.id,
      adminNotes: 'Assigned to Kastamonu city operations, couriers & disputes.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: ['Kastamonu'],
    },
  });

  await prisma.user.create({
    data: {
      name: 'Caner Kaya',
      surname: 'Kaya',
      email: 'admin.bolu@replate.com',
      phone: '+90 555 210 3407',
      employeeNumber: 'ADM-2026-007',
      department: 'City Operations',
      jobTitle: 'City Operations Admin (Bolu)',
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: regionalTurkey.id,
      adminNotes: 'Assigned to Bolu city operations.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      phoneVerified: true,
      adminJurisdiction: ['Bolu'],
    },
  });

  // Global Platform System Settings
  await prisma.systemSetting.create({
    data: {
      key: 'platform_config',
      value: {
        maintenanceMode: false,
        maintenanceMessage: '',
        globalRegistrationEnabled: true,
        supportEmail: 'support@replate.com',
        supportPhone: '+90 555 000 0001',
        defaultCommissionRate: 0.15,
      },
      updatedByAdminId: globalAdmin.id,
    },
  });

  // Regional & City Distance-Based Delivery Pricing Rules
  await prisma.deliveryPricingRule.createMany({
    data: [
      {
        region: 'Turkey',
        city: '',
        currencyCode: 'TRY',
        currencySymbol: '₺',
        timezone: 'Europe/Istanbul',
        serviceFeeRate: 0.05,
        taxRate: 0.08,
        minOrderFloor: 50,
        tiers: [
          { maxKm: 3, fee: 20, label: 'Zone 1 (Nearest)' },
          { maxKm: 7, fee: 40, label: 'Zone 2 (Mid-Range)' },
          { maxKm: 15, fee: 60, label: 'Zone 3 (Extended)' },
        ],
        maxDistanceKm: 20,
        outOfRangePolicy: 'SURCHARGE',
        overflowFee: 80,
        isActive: true,
        updatedByAdminId: regionalTurkey.id,
      },
      {
        region: 'Turkey',
        city: 'Karabük',
        currencyCode: 'TRY',
        currencySymbol: '₺',
        timezone: 'Europe/Istanbul',
        serviceFeeRate: 0.05,
        taxRate: 0.08,
        minOrderFloor: 50,
        tiers: [
          { maxKm: 4, fee: 15, label: 'City Center' },
          { maxKm: 9, fee: 35, label: 'Safranbolu & Campus' },
          { maxKm: 16, fee: 55, label: 'Outer Districts' },
        ],
        maxDistanceKm: 20,
        outOfRangePolicy: 'SURCHARGE',
        overflowFee: 75,
        isActive: true,
        updatedByAdminId: regionalTurkey.id,
      },
      {
        region: 'Tunisia',
        city: '',
        currencyCode: 'TND',
        currencySymbol: 'TND',
        timezone: 'Africa/Tunis',
        serviceFeeRate: 0.04,
        taxRate: 0.07,
        minOrderFloor: 10,
        tiers: [
          { maxKm: 5, fee: 4, label: 'Inner Zone' },
          { maxKm: 12, fee: 7, label: 'Greater Tunis' },
        ],
        maxDistanceKm: 15,
        outOfRangePolicy: 'BLOCK',
        overflowFee: 12,
        isActive: true,
        updatedByAdminId: regionalTunisia.id,
      },
    ],
  });

  console.log('  ✓ Created 7 admins across GLOBAL / REGION / CITY + pricing rules + system settings\n');

  // =====================================================
  // 2. COURIERS (ACTIVE, SUSPENDED, PENDING APPLICANTS)
  // =====================================================
  console.log('🛵 Creating couriers, suspended courier, and applicants...');

  const courier1 = await prisma.user.create({
    data: {
      name: 'Burak Yıldız (Courier)',
      email: 'courier1@replate.com',
      phone: '+905551112233',
      passwordHash,
      role: 'COURIER',
      emailVerified: true,
      phoneVerified: true,
      courierProfile: {
        create: {
          city: 'Karabük',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 REP 01',
          isAvailable: true,
          currentLatitude: 41.2075,
          currentLongitude: 32.622,
          lastLocationAt: now,
          totalDeliveries: 124,
          rating: 4.9,
        },
      },
      courierApplications: {
        create: {
          city: 'Karabük',
          phone: '+905551112233',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 REP 01',
          licenseNumber: 'TR-DRV-78012',
          status: 'APPROVED',
          reviewedByAdminId: cityKarabuk.id,
          reviewedAt: new Date(now.getTime() - 20 * 86400000),
          reviewNote: 'Verified license and motorcycle registration.',
        },
      },
    },
  });

  const courier2 = await prisma.user.create({
    data: {
      name: 'Deniz Şahin (Courier)',
      email: 'courier2@replate.com',
      phone: '+905554445566',
      passwordHash,
      role: 'COURIER',
      emailVerified: true,
      phoneVerified: true,
      courierProfile: {
        create: {
          city: 'Kastamonu',
          vehicleType: 'BICYCLE',
          isAvailable: true,
          currentLatitude: 41.3895,
          currentLongitude: 33.784,
          lastLocationAt: now,
          totalDeliveries: 68,
          rating: 4.8,
        },
      },
      courierApplications: {
        create: {
          city: 'Kastamonu',
          phone: '+905554445566',
          vehicleType: 'BICYCLE',
          status: 'APPROVED',
          reviewedByAdminId: cityKastamonu.id,
          reviewedAt: new Date(now.getTime() - 15 * 86400000),
          reviewNote: 'Approved for Kastamonu central bicycle deliveries.',
        },
      },
    },
  });

  const courier3 = await prisma.user.create({
    data: {
      name: 'Kerem Aydın (Courier)',
      email: 'courier3@replate.com',
      phone: '+905557778899',
      passwordHash,
      role: 'COURIER',
      emailVerified: true,
      phoneVerified: true,
      courierProfile: {
        create: {
          city: 'Bolu',
          vehicleType: 'CAR',
          licensePlate: '14 BOL 09',
          isAvailable: true,
          currentLatitude: 40.7365,
          currentLongitude: 31.608,
          lastLocationAt: now,
          totalDeliveries: 45,
          rating: 4.7,
        },
      },
    },
  });

  // Suspended Courier (reverted to CUSTOMER role, visible in Admin -> Couriers -> Suspended Couriers tab)
  const suspendedCourier = await prisma.user.create({
    data: {
      name: 'Tarık Öz (Suspended Courier)',
      email: 'suspended.courier@replate.com',
      phone: '+905559001122',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
      courierProfile: {
        create: {
          city: 'Karabük',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 SUS 99',
          isAvailable: false,
          totalDeliveries: 31,
          rating: 4.1,
        },
      },
    },
  });

  await prisma.courierApplication.create({
    data: {
      userId: suspendedCourier.id,
      city: 'Karabük',
      phone: '+905559001122',
      vehicleType: 'MOTORCYCLE',
      licensePlate: '78 SUS 99',
      licenseNumber: 'TR-DRV-78999',
      status: 'SUSPENDED',
      reviewNote: 'Multiple unannounced order delays and expired vehicle inspection.',
      reviewedByAdminId: cityKarabuk.id,
      reviewedAt: new Date(now.getTime() - 2 * 86400000),
      messages: {
        create: [
          {
            senderId: cityKarabuk.id,
            isFromAdmin: true,
            content:
              'Courier access suspended: Multiple unannounced order delays and expired vehicle inspection.',
          },
          {
            senderId: suspendedCourier.id,
            isFromAdmin: false,
            content:
              'Hello Admin, I have renewed my vehicle inspection today. Could you please review and reinstate my courier account?',
          },
        ],
      },
    },
  });

  // Pending & More-Info-Requested Courier Applications
  const applicant1 = await prisma.user.create({
    data: {
      name: 'Mert Aksoy (Applicant)',
      email: 'applicant1@customer.com',
      phone: '+905553334455',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
      courierApplications: {
        create: {
          city: 'Karabük',
          phone: '+905553334455',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 NEW 42',
          licenseNumber: 'TR-DRV-78442',
          nationalIdNumber: '12345678901',
          notes: 'Available every evening and weekends across Karabük & Safranbolu.',
          status: 'PENDING',
        },
      },
    },
  });

  const applicant2 = await prisma.user.create({
    data: {
      name: 'Seda Güneş (Info Requested)',
      email: 'applicant2@customer.com',
      phone: '+905556667788',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
    },
  });

  await prisma.courierApplication.create({
    data: {
      userId: applicant2.id,
      city: 'Kastamonu',
      phone: '+905556667788',
      vehicleType: 'CAR',
      licensePlate: '37 KST 21',
      status: 'MORE_INFO_REQUESTED',
      reviewNote: 'Please upload a clearer photo of your driver license.',
      reviewedByAdminId: cityKastamonu.id,
      reviewedAt: new Date(now.getTime() - 86400000),
      messages: {
        create: {
          senderId: cityKastamonu.id,
          isFromAdmin: true,
          content: 'Please upload a clearer photo of both sides of your driver license.',
        },
      },
    },
  });

  // Pending Courier Governance Requests (Area Transfer + Quit Request)
  await prisma.courierRequest.createMany({
    data: [
      {
        courierId: courier1.id,
        type: 'CITY_CHANGE',
        currentCity: 'Karabük',
        requestedCity: 'Bolu',
        reason: 'Relocating to Bolu next week and want to keep delivering in Bolu city center.',
        status: 'PENDING',
      },
      {
        courierId: courier2.id,
        type: 'QUIT_COURIER',
        currentCity: 'Kastamonu',
        requestedCity: null,
        reason: 'Starting a full-time university internship next month; requesting clean exit from courier role.',
        status: 'PENDING',
      },
    ],
  });

  console.log(
    `  ✓ Created 3 active couriers, 1 suspended courier, 2 applicants (${applicant1.email}, ${applicant2.email}) & 2 pending area/quit requests\n`
  );

  // =====================================================
  // 3. CUSTOMERS (NORMAL + TIMED BANNED + UNVERIFIED + TUNIS)
  // =====================================================
  console.log('👤 Creating customers across cities...');
  const customers: Record<'Karabük' | 'Kastamonu' | 'Bolu' | 'Tunis', User[]> = {
    Karabük: [],
    Kastamonu: [],
    Bolu: [],
    Tunis: [],
  };

  for (const c of [
    { name: 'Ali Yılmaz', email: 'ali@customer.com', phone: '+905551000001' },
    { name: 'Fatma Demir', email: 'fatma@customer.com', phone: '+905551000002' },
    { name: 'Hasan Kaya', email: 'hasan@customer.com', phone: '+905551000003' },
  ]) {
    const user = await prisma.user.create({
      data: {
        name: c.name,
        email: c.email,
        phone: c.phone,
        passwordHash,
        role: 'CUSTOMER',
        emailVerified: true,
      phoneVerified: true,
      },
    });
    await prisma.address.create({
      data: {
        userId: user.id,
        label: 'Home',
        street: 'Cumhuriyet Cad. No:12',
        apartment: 'Floor 3, Apt 6',
        city: 'Karabük',
        state: 'Karabük',
        zipCode: '78000',
        country: 'Turkey',
        latitude: 41.2061,
        longitude: 32.6204,
        isDefault: true,
      },
    });
    customers.Karabük.push(user);
  }

  for (const c of [
    { name: 'Zeynep Çelik', email: 'zeynep@customer.com', phone: '+905552000001' },
    { name: 'Emre Arslan', email: 'emre@customer.com', phone: '+905552000002' },
    { name: 'Selin Koç', email: 'selin@customer.com', phone: '+905552000003' },
  ]) {
    const user = await prisma.user.create({
      data: {
        name: c.name,
        email: c.email,
        phone: c.phone,
        passwordHash,
        role: 'CUSTOMER',
        emailVerified: true,
      phoneVerified: true,
      },
    });
    await prisma.address.create({
      data: {
        userId: user.id,
        label: 'Home',
        street: 'İstiklal Cad. No:8',
        apartment: 'Floor 2, Apt 4',
        city: 'Kastamonu',
        state: 'Kastamonu',
        zipCode: '37000',
        country: 'Turkey',
        latitude: 41.3887,
        longitude: 33.7827,
        isDefault: true,
      },
    });
    customers.Kastamonu.push(user);
  }

  const boluCustomer = await prisma.user.create({
    data: {
      name: 'Murat Özkan',
      email: 'murat@customer.com',
      phone: '+905553000001',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
    },
  });
  await prisma.address.create({
    data: {
      userId: boluCustomer.id,
      label: 'Home',
      street: 'Abant Yolu No:3',
      city: 'Bolu',
      state: 'Bolu',
      zipCode: '14000',
      country: 'Turkey',
      latitude: 40.7356,
      longitude: 31.6061,
      isDefault: true,
    },
  });
  customers.Bolu.push(boluCustomer);

  const tunisCustomer = await prisma.user.create({
    data: {
      name: 'Amira Mansour',
      email: 'amira@customer.com',
      phone: '+21655100200',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
    },
  });
  await prisma.address.create({
    data: {
      userId: tunisCustomer.id,
      label: 'Home',
      street: 'Avenue Habib Bourguiba 45',
      city: 'Tunis',
      state: 'Tunis',
      zipCode: '1000',
      country: 'Tunisia',
      latitude: 36.8015,
      longitude: 10.1815,
      isDefault: true,
    },
  });
  customers.Tunis.push(tunisCustomer);

  // Timed-Banned Customer (7 days) — lets you inspect the Account Ban Record card & login banner immediately
  const bannedCustomer = await prisma.user.create({
    data: {
      name: 'Eren Yasaklı (Banned 7d)',
      email: 'banned@customer.com',
      phone: '+905559990001',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
      phoneVerified: true,
      isActive: false,
      bannedAt: new Date(now.getTime() - 12 * 3600000),
      banExpiresAt: new Date(now.getTime() + 7 * 86400000),
      banReason: 'Repeatedly placed fake cash-on-delivery orders and refused couriers at door.',
      bannedByAdminId: cityKarabuk.id,
    },
  });
  await prisma.address.create({
    data: {
      userId: bannedCustomer.id,
      label: 'Home',
      street: '100. Yıl Mah. No:5',
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78050',
      country: 'Turkey',
      latitude: 41.215,
      longitude: 32.652,
      isDefault: true,
    },
  });

  // Unverified Customer (tests Email Verification UX + Admin Verify Email button)
  const unverifiedCustomer = await prisma.user.create({
    data: {
      name: 'Can Doğrulanmamış (Unverified)',
      email: 'unverified@customer.com',
      phone: '+905559990002',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: false,
    },
  });
  await prisma.address.create({
    data: {
      userId: unverifiedCustomer.id,
      label: 'Campus',
      street: 'Demir Çelik Kampüsü No:1',
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78050',
      country: 'Turkey',
      latitude: 41.209,
      longitude: 32.653,
      isDefault: true,
    },
  });

  console.log('  ✓ Created 10 customers (including timed-banned, unverified & Tunis customer)\n');

  // =====================================================
  // 4. PARTNERS, RESTAURANTS (24/7 OPEN + DAYTIME + MANUAL MODE), MENUS & RESCUE
  // =====================================================
  console.log('🍽️  Creating partners, 24/7 test restaurants, menus & live rescue items...');
  const allRestaurants: Record<'Karabük' | 'Kastamonu' | 'Bolu' | 'Tunis', Restaurant[]> = {
    Karabük: [],
    Kastamonu: [],
    Bolu: [],
    Tunis: [],
  };
  const partnerUsers: User[] = [];
  let partnerIndex = 1;
  const rescueStart = new Date(now.getTime() - 30 * 60 * 1000); // Active right now (any hour!)
  const rescueEnd = new Date(now.getTime() + 6 * 60 * 60 * 1000); // Active for next 6 hours

  for (const [cityName, regionData] of Object.entries(REGIONS) as Array<
    ['Karabük' | 'Kastamonu' | 'Bolu' | 'Tunis', (typeof REGIONS)['Karabük']]
  >) {
    for (let i = 0; i < regionData.restaurants.length; i++) {
      const rData = regionData.restaurants[i];

      const partner = await prisma.user.create({
        data: {
          name: `Partner ${partnerIndex} (${cityName})`,
          email: `partner${partnerIndex}@replate.com`,
          phone: `+90555800000${partnerIndex}`,
          passwordHash,
          role: 'RESTAURANT_OWNER',
          emailVerified: true,
      phoneVerified: true,
        },
      });
      partnerUsers.push(partner);

      const is247 = rData.scheduleMode === '24_7';
      const isManual = rData.scheduleMode === 'MANUAL';

      const restaurantImage =
        SEED_MEDIA.restaurants[rData.cuisine] ?? SEED_MEDIA.restaurants.TURKISH!;

      const restaurant = await prisma.restaurant.create({
        data: {
          ownerId: partner.id,
          name: rData.name,
          slug: rData.slug,
          description: rData.desc,
          imageUrl: restaurantImage,
          coverImage: restaurantImage,
          cuisineTypes: [rData.cuisine],
          enabledCategories: ['Main Course', 'Starters', 'Salads', 'Drinks', 'Desserts'],
          priceRange: rData.priceRange,
          paymentMethods: rData.paymentMethods ?? ['CREDIT_CARD', 'CASH'],
          amenities: ['WIFI', 'PARKING'],
          deliveryFee: rData.deliveryFee,
          minimumOrderAmount: rData.minimumOrderAmount,
          commissionRate: 0.15,
          city: cityName,
          state: cityName,
          zipCode: regionData.zip,
          country: regionData.country,
          timezone: regionData.timezone,
          address: `${100 + i} Ana Cadde`,
          latitude: regionData.coords.lat + i * 0.004,
          longitude: regionData.coords.lng + i * 0.004,
          isActive: true,
          isApproved: true,
          isVerified: true,
          acceptsRescue: true,
          isRescueActive: is247,
          autoOpenEnabled: !isManual,
          manualOpenDate: null,
          rating: rData.rating,
          reviewCount: rData.reviewCount,
          sustainabilityScore: 4.6,
          operatingHours: {
            create: ALL_DAYS.map((day) => ({
              dayOfWeek: day,
              openTime: is247 ? '00:00' : '09:00',
              closeTime: is247 ? '23:59' : '22:00',
              isClosed: false,
              rescueStartTime: is247 ? '00:00' : '21:00',
              rescueEndTime: is247 ? '23:59' : '02:00',
            })),
          },
        },
      });

      const priceScale = regionData.country === 'Tunisia' ? 0.12 : 1;

      for (const item of MENU_ITEMS) {
        const scaledPrice = Math.max(
          2,
          Math.round((item.price + partnerIndex * 5) * priceScale * 100) / 100
        );
        const createdItem = await prisma.menuItem.create({
          data: {
            restaurantId: restaurant.id,
            name: item.name,
            description: item.desc,
            imageUrl: SEED_MEDIA.meals[item.name] ?? null,
            price: scaledPrice,
            category: item.category,
            calories: item.calories,
            prepTime: item.prepTime,
            isPopular: item.isPopular,
            allergens: item.allergens,
            dietaryTags: item.dietaryTags,
            maxDailyQuantity: 40,
            isVisible: true,
            isAvailable: true,
            approvalStatus: 'APPROVED',
            ...(item.withOptions
              ? {
                  itemOptions: {
                    create: [
                      {
                        name: 'Portion Size',
                        isRequired: true,
                        minSelect: 1,
                        maxSelect: 1,
                        choices: {
                          create: [
                            { name: 'Regular', priceAdd: 0 },
                            { name: 'Large (+35%)', priceAdd: Math.round(45 * priceScale) },
                          ],
                        },
                      },
                      {
                        name: 'Extras',
                        isRequired: false,
                        minSelect: 0,
                        maxSelect: 3,
                        choices: {
                          create: [
                            { name: 'Extra Garlic Sauce', priceAdd: Math.round(12 * priceScale) },
                            { name: 'Grilled Peppers', priceAdd: Math.round(15 * priceScale) },
                            { name: 'Extra Warm Lavash', priceAdd: Math.round(10 * priceScale) },
                          ],
                        },
                      },
                    ],
                  },
                }
              : {}),
          },
        });

        // Seed ACTIVE Nightly Rescue deals on all 24/7 open restaurants (active right now!)
        if (is247 && (item.category === 'Main Course' || item.category === 'Desserts')) {
          const originalPrice = createdItem.price;
          const discountPercent = 50;
          const rescuePrice = Math.round(originalPrice * (1 - discountPercent / 100) * 100) / 100;

          await prisma.nightlyRescueItem.create({
            data: {
              restaurantId: restaurant.id,
              menuItemId: createdItem.id,
              originalPrice,
              rescuePrice,
              discountPercent,
              quantityAvailable: 8,
              quantityClaimed: 1,
              listingDate: now,
              listingStartTime: rescueStart,
              listingEndTime: rescueEnd,
              pickupWindowStart: rescueStart,
              pickupWindowEnd: rescueEnd,
              status: 'ACTIVE',
              reason: 'END_OF_DAY',
              conditionNotes: 'Freshly prepared surplus portions packed warm and ready now.',
              estimatedCO2Saved: 1.4,
              estimatedWasteSaved: 0.55,
            },
          });
        }
      }

      allRestaurants[cityName].push(restaurant);
      partnerIndex++;
    }
  }

  // Pending restaurant awaiting admin approval
  const pendingPartner = await prisma.user.create({
    data: {
      name: 'Pending Partner',
      email: 'pending@replate.com',
      phone: '+905558000099',
      passwordHash,
      role: 'RESTAURANT_OWNER',
      emailVerified: true,
      phoneVerified: true,
    },
  });
  await prisma.restaurant.create({
    data: {
      ownerId: pendingPartner.id,
      name: 'Yeni Lezzet (Pending)',
      slug: 'yeni-lezzet-pending',
      description: 'A new Karabük neighborhood kitchen awaiting admin approval.',
      cuisineTypes: ['TURKISH'],
      enabledCategories: ['Main Course', 'Starters'],
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78000',
      country: 'Turkey',
      timezone: 'Europe/Istanbul',
      address: '200 Yeni Cadde',
      latitude: 41.21,
      longitude: 32.625,
      isActive: true,
      isApproved: false,
      isVerified: false,
    },
  });

  // Partner kitchen checklist tasks for Safranbolu Sofrası
  await prisma.restaurantTask.createMany({
    data: [
      {
        restaurantId: allRestaurants.Karabük[0].id,
        content: 'Verify surplus meal inventory and eco-containers before rescue window',
        priority: 'HIGH',
        isCompleted: false,
      },
      {
        restaurantId: allRestaurants.Karabük[0].id,
        content: 'Morning kitchen prep & food safety check',
        priority: 'MEDIUM',
        isCompleted: true,
      },
    ],
  });

  console.log(
    '  ✓ Created 6 open-24/7 restaurants + 1 daytime-only (09:00–22:00) + 1 manual-open mode + 1 pending approval\n'
  );

  // =====================================================
  // 5. COUPONS, OFFERS & FAVORITES
  // =====================================================
  console.log('🎟️  Creating coupons, offers & favorites...');
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  await prisma.coupon.createMany({
    data: [
      {
        code: 'WELCOME20',
        discountType: 'PERCENT',
        value: 20,
        expirationDate: nextMonth,
        usageLimit: 500,
        maxUsesPerUser: 2,
        minOrderAmount: 80,
        region: 'Turkey',
        currency: 'TRY',
        isActive: true,
      },
      {
        code: 'RESCUE50',
        discountType: 'FIXED',
        value: 50,
        expirationDate: nextMonth,
        usageLimit: 200,
        maxUsesPerUser: 2,
        minOrderAmount: 120,
        region: 'Turkey',
        currency: 'TRY',
        isActive: true,
      },
      {
        code: 'KARABUK25',
        discountType: 'FIXED',
        value: 25,
        expirationDate: nextMonth,
        usageLimit: 1000,
        maxUsesPerUser: 3,
        minOrderAmount: 60,
        region: 'Karabük',
        currency: 'TRY',
        isActive: true,
      },
      {
        code: 'TUNIS10',
        discountType: 'PERCENT',
        value: 10,
        expirationDate: nextMonth,
        usageLimit: 300,
        maxUsesPerUser: 2,
        minOrderAmount: 10,
        region: 'Tunisia',
        currency: 'TND',
        isActive: true,
      },
    ],
  });

  await prisma.offer.createMany({
    data: [
      {
        restaurantId: allRestaurants.Karabük[0].id,
        title: '20% Off Safranbolu Classics',
        description: 'Enjoy 20% off all traditional main courses this week.',
        discountPercentage: 20,
        startDate: new Date(now.getTime() - 86400000),
        endDate: nextMonth,
        isActive: true,
      },
      {
        restaurantId: allRestaurants.Karabük[1].id,
        title: 'Evening Grill Feast -15%',
        description: 'Special discount on charcoal kebabs & appetizers.',
        discountPercentage: 15,
        startDate: new Date(now.getTime() - 86400000),
        endDate: nextMonth,
        isActive: true,
      },
      {
        restaurantId: allRestaurants.Kastamonu[0].id,
        title: 'Handmade Mantı Week',
        description: 'Freshly folded Kastamonu mantı at 25% off.',
        discountPercentage: 25,
        startDate: new Date(now.getTime() - 86400000),
        endDate: nextMonth,
        isActive: true,
      },
    ],
  });

  await prisma.favorite.createMany({
    data: [
      { userId: customers.Karabük[0].id, restaurantId: allRestaurants.Karabük[0].id },
      { userId: customers.Karabük[0].id, restaurantId: allRestaurants.Karabük[1].id },
      { userId: customers.Karabük[1].id, restaurantId: allRestaurants.Karabük[0].id },
    ],
  });

  // =====================================================
  // 6. ORDERS ACROSS EVERY STATUS (INCLUDING RESCUE PIN DELIVERY & PICKUP)
  // =====================================================
  console.log('📦 Creating full-lifecycle orders, Rescue PIN orders & verified reviews...');

  const kMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Karabük[0].id },
  });
  const kRescue1 = await prisma.nightlyRescueItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Karabük[0].id },
  });
  const kMenu2 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Karabük[1].id },
  });

  // Order 1: ON_THE_WAY (live tracking + assigned to courier1)
  const order1 = await prisma.order.create({
    data: {
      customerId: customers.Karabük[0].id,
      restaurantId: allRestaurants.Karabük[0].id,
      status: 'ON_THE_WAY',
      courierId: courier1.id,
      courierAssignedAt: new Date(now.getTime() - 12 * 60000),
      actualPickupTime: new Date(now.getTime() - 5 * 60000),
      subtotal: kMenu1.price,
      deliveryFee: 15,
      serviceFee: Number((kMenu1.price * 0.05).toFixed(2)),
      tax: Number((kMenu1.price * 0.08).toFixed(2)),
      total: Number((kMenu1.price * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
      deliveryCity: 'Karabük',
      deliveryLatitude: 41.2061,
      deliveryLongitude: 32.6204,
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: {
        create: [
          {
            menuItemId: kMenu1.id,
            quantity: 1,
            unitPrice: kMenu1.price,
            totalPrice: kMenu1.price,
            name: kMenu1.name,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers.Karabük[0].id, createdAt: new Date(now.getTime() - 25 * 60000) },
          { status: 'CONFIRMED', changedBy: partnerUsers[0].id, createdAt: new Date(now.getTime() - 20 * 60000) },
          { status: 'PREPARING', changedBy: partnerUsers[0].id, createdAt: new Date(now.getTime() - 15 * 60000) },
          { status: 'READY_FOR_PICKUP', changedBy: partnerUsers[0].id, createdAt: new Date(now.getTime() - 8 * 60000) },
          { status: 'ON_THE_WAY', changedBy: courier1.id, createdAt: new Date(now.getTime() - 4 * 60000) },
        ],
      },
    },
  });

  // Order 2: Nightly Rescue DELIVERY assigned to courier1 — PIN: RP-123456 (ready to test courier PIN verification!)
  const rescueDeliveryOrder = await prisma.order.create({
    data: {
      customerId: customers.Karabük[0].id,
      restaurantId: allRestaurants.Karabük[0].id,
      courierId: courier1.id,
      courierAssignedAt: new Date(now.getTime() - 10 * 60000),
      actualPickupTime: new Date(now.getTime() - 3 * 60000),
      status: 'ON_THE_WAY',
      deliveryType: 'DELIVERY',
      isRescueOrder: true,
      handoffPin: 'RP-123456',
      subtotal: kRescue1.rescuePrice,
      deliveryFee: 15,
      serviceFee: Number((kRescue1.rescuePrice * 0.05).toFixed(2)),
      tax: Number((kRescue1.rescuePrice * 0.08).toFixed(2)),
      total: Number((kRescue1.rescuePrice * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
      deliveryCity: 'Karabük',
      deliveryLatitude: 41.2061,
      deliveryLongitude: 32.6204,
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      items: {
        create: [
          {
            menuItemId: kRescue1.menuItemId,
            nightlyRescueItemId: kRescue1.id,
            quantity: 1,
            unitPrice: kRescue1.rescuePrice,
            totalPrice: kRescue1.rescuePrice,
            name: `${kMenu1.name} (Rescue)`,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'CONFIRMED', note: 'Nightly Rescue delivery order placed', changedBy: customers.Karabük[0].id },
          { status: 'ON_THE_WAY', note: 'Courier picked up rescue meal — requires customer PIN RP-123456', changedBy: courier1.id },
        ],
      },
    },
  });

  await prisma.nightlyRescueClaim.create({
    data: {
      rescueItemId: kRescue1.id,
      userId: customers.Karabük[0].id,
      orderId: rescueDeliveryOrder.id,
      pickupCode: 'RP-123456',
      quantity: 1,
      totalPrice: kRescue1.rescuePrice,
      status: 'CONFIRMED',
    },
  });

  // Order 3: Nightly Rescue SELF-PICKUP — PIN: RP-654321 (ready to test partner counter PIN verification!)
  const rescuePickupOrder = await prisma.order.create({
    data: {
      customerId: customers.Karabük[1].id,
      restaurantId: allRestaurants.Karabük[0].id,
      status: 'READY_FOR_PICKUP',
      deliveryType: 'PICKUP',
      isRescueOrder: true,
      handoffPin: 'RP-654321',
      subtotal: kRescue1.rescuePrice,
      deliveryFee: 0,
      serviceFee: Number((kRescue1.rescuePrice * 0.05).toFixed(2)),
      tax: Number((kRescue1.rescuePrice * 0.08).toFixed(2)),
      total: Number((kRescue1.rescuePrice * 1.13).toFixed(2)),
      deliveryCity: 'Karabük',
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      items: {
        create: [
          {
            menuItemId: kRescue1.menuItemId,
            nightlyRescueItemId: kRescue1.id,
            quantity: 1,
            unitPrice: kRescue1.rescuePrice,
            totalPrice: kRescue1.rescuePrice,
            name: `${kMenu1.name} (Rescue Pickup)`,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'CONFIRMED', note: 'Rescue pickup claimed', changedBy: customers.Karabük[1].id },
          { status: 'READY_FOR_PICKUP', note: 'Packed warm at counter (PIN: RP-654321)', changedBy: partnerUsers[0].id },
        ],
      },
    },
  });

  await prisma.nightlyRescueClaim.create({
    data: {
      rescueItemId: kRescue1.id,
      userId: customers.Karabük[1].id,
      orderId: rescuePickupOrder.id,
      pickupCode: 'RP-654321',
      quantity: 1,
      totalPrice: kRescue1.rescuePrice,
      status: 'CONFIRMED',
    },
  });

  // Order 4: Unassigned READY_FOR_PICKUP in Karabük (immediately claimable by courier1!)
  await prisma.order.create({
    data: {
      customerId: customers.Karabük[2].id,
      restaurantId: allRestaurants.Karabük[1].id,
      status: 'READY_FOR_PICKUP',
      subtotal: kMenu2.price,
      deliveryFee: 15,
      serviceFee: Number((kMenu2.price * 0.05).toFixed(2)),
      tax: Number((kMenu2.price * 0.08).toFixed(2)),
      total: Number((kMenu2.price * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'Atatürk Blv. No:22, Karabük',
      deliveryCity: 'Karabük',
      deliveryLatitude: 41.2095,
      deliveryLongitude: 32.6255,
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: {
        create: [
          {
            menuItemId: kMenu2.id,
            quantity: 2,
            unitPrice: kMenu2.price,
            totalPrice: kMenu2.price * 2,
            name: kMenu2.name,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers.Karabük[2].id, createdAt: new Date(now.getTime() - 20 * 60000) },
          { status: 'READY_FOR_PICKUP', changedBy: partnerUsers[1].id, createdAt: new Date(now.getTime() - 5 * 60000) },
        ],
      },
    },
  });

  // Order 5: Fresh PENDING incoming order for Safranbolu Sofrası kitchen
  await prisma.order.create({
    data: {
      customerId: customers.Karabük[2].id,
      restaurantId: allRestaurants.Karabük[0].id,
      status: 'PENDING',
      subtotal: kMenu1.price,
      deliveryFee: 15,
      serviceFee: Number((kMenu1.price * 0.05).toFixed(2)),
      tax: Number((kMenu1.price * 0.08).toFixed(2)),
      total: Number((kMenu1.price * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'Bayır Mah. No:14, Karabük',
      deliveryCity: 'Karabük',
      deliveryLatitude: 41.204,
      deliveryLongitude: 32.619,
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      items: {
        create: [
          {
            menuItemId: kMenu1.id,
            quantity: 1,
            unitPrice: kMenu1.price,
            totalPrice: kMenu1.price,
            name: kMenu1.name,
          },
        ],
      },
      statusHistory: {
        create: [{ status: 'PENDING', note: 'New order placed', changedBy: customers.Karabük[2].id }],
      },
    },
  });

  // Order 6: DELIVERED with Verified Review & Partner Reply
  const deliveredOrder = await prisma.order.create({
    data: {
      customerId: customers.Karabük[1].id,
      restaurantId: allRestaurants.Karabük[1].id,
      courierId: courier1.id,
      status: 'DELIVERED',
      subtotal: kMenu2.price,
      deliveryFee: 12,
      serviceFee: Number((kMenu2.price * 0.05).toFixed(2)),
      tax: Number((kMenu2.price * 0.08).toFixed(2)),
      total: Number((kMenu2.price * 1.13 + 12).toFixed(2)),
      deliveryAddress: 'Atatürk Blv. No:5, Karabük',
      deliveryCity: 'Karabük',
      deliveryLatitude: 41.209,
      deliveryLongitude: 32.624,
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      actualDeliveryTime: new Date(now.getTime() - 86400000),
      items: {
        create: [
          {
            menuItemId: kMenu2.id,
            quantity: 1,
            unitPrice: kMenu2.price,
            totalPrice: kMenu2.price,
            name: kMenu2.name,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers.Karabük[1].id, createdAt: new Date(now.getTime() - 90000000) },
          { status: 'CONFIRMED', changedBy: partnerUsers[1].id, createdAt: new Date(now.getTime() - 88000000) },
          { status: 'DELIVERED', changedBy: courier1.id, createdAt: new Date(now.getTime() - 86400000) },
        ],
      },
    },
  });

  await prisma.review.create({
    data: {
      userId: customers.Karabük[1].id,
      restaurantId: allRestaurants.Karabük[1].id,
      orderId: deliveredOrder.id,
      overallRating: 5,
      foodQualityRating: 5,
      deliveryRating: 5,
      valueRating: 4,
      sustainabilityRating: 5,
      title: 'Piping hot and delicious!',
      comment: 'Arrived in 20 minutes with eco-friendly packaging. Definitely ordering again.',
      isVerifiedPurchase: true,
      response: {
        create: {
          message: 'Thank you so much Fatma! We are delighted you enjoyed your meal.',
        },
      },
    },
  });

  // Order 7: Post-pickup Delivery Dispute (PENDING_REVIEW) in Karabük
  await prisma.order.create({
    data: {
      customerId: customers.Karabük[0].id,
      restaurantId: allRestaurants.Karabük[1].id,
      courierId: suspendedCourier.id,
      status: 'CANCELLED',
      disputeStatus: 'PENDING_REVIEW',
      cancellationReason: 'Customer phone unreachable at gate after 15 minutes waiting.',
      cancelledAt: new Date(now.getTime() - 3 * 3600000),
      cancelledBy: suspendedCourier.id,
      subtotal: kMenu2.price,
      deliveryFee: 15,
      serviceFee: Number((kMenu2.price * 0.05).toFixed(2)),
      tax: Number((kMenu2.price * 0.08).toFixed(2)),
      total: Number((kMenu2.price * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
      deliveryCity: 'Karabük',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: {
        create: [
          {
            menuItemId: kMenu2.id,
            quantity: 1,
            unitPrice: kMenu2.price,
            totalPrice: kMenu2.price,
            name: kMenu2.name,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'PICKED_UP', changedBy: suspendedCourier.id, createdAt: new Date(now.getTime() - 4 * 3600000) },
          {
            status: 'CANCELLED',
            note: 'Post-pickup delivery failure reported — pending City Admin dispute review',
            changedBy: suspendedCourier.id,
            createdAt: new Date(now.getTime() - 3 * 3600000),
          },
        ],
      },
    },
  });

  // Order 8: Kastamonu READY_FOR_PICKUP (claimable by courier2)
  const kaMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Kastamonu[0].id },
  });
  await prisma.order.create({
    data: {
      customerId: customers.Kastamonu[0].id,
      restaurantId: allRestaurants.Kastamonu[0].id,
      status: 'READY_FOR_PICKUP',
      subtotal: kaMenu1.price,
      deliveryFee: 15,
      serviceFee: Number((kaMenu1.price * 0.05).toFixed(2)),
      tax: Number((kaMenu1.price * 0.08).toFixed(2)),
      total: Number((kaMenu1.price * 1.13 + 15).toFixed(2)),
      deliveryAddress: 'İstiklal Cad. No:8, Kastamonu',
      deliveryCity: 'Kastamonu',
      deliveryLatitude: 41.3887,
      deliveryLongitude: 33.7827,
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: {
        create: [
          {
            menuItemId: kaMenu1.id,
            quantity: 1,
            unitPrice: kaMenu1.price,
            totalPrice: kaMenu1.price,
            name: kaMenu1.name,
          },
        ],
      },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers.Kastamonu[0].id, createdAt: new Date(now.getTime() - 3600000) },
          { status: 'READY_FOR_PICKUP', changedBy: 'system', createdAt: new Date(now.getTime() - 600000) },
        ],
      },
    },
  });

  // Order 9: Bolu Cancelled paid order (refund or reactivate test candidate)
  const bMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Bolu[0].id },
  });
  await prisma.order.create({
    data: {
      customerId: customers.Bolu[0].id,
      restaurantId: allRestaurants.Bolu[0].id,
      courierId: courier3.id,
      status: 'CANCELLED',
      cancellationReason: 'Customer cancelled by accident — asked support to reactivate.',
      cancelledAt: new Date(now.getTime() - 3600000),
      cancelledBy: customers.Bolu[0].id,
      subtotal: bMenu1.price,
      deliveryFee: 20,
      serviceFee: Number((bMenu1.price * 0.05).toFixed(2)),
      tax: Number((bMenu1.price * 0.08).toFixed(2)),
      total: Number((bMenu1.price * 1.13 + 20).toFixed(2)),
      deliveryAddress: 'Abant Yolu No:3, Bolu',
      deliveryCity: 'Bolu',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: {
        create: [
          {
            menuItemId: bMenu1.id,
            quantity: 1,
            unitPrice: bMenu1.price,
            totalPrice: bMenu1.price,
            name: bMenu1.name,
          },
        ],
      },
    },
  });

  // Order 10: Tunis multi-currency (TND) Cash order
  const tunisMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Tunis[0].id },
  });
  await prisma.order.create({
    data: {
      customerId: customers.Tunis[0].id,
      restaurantId: allRestaurants.Tunis[0].id,
      status: 'CONFIRMED',
      currency: 'TND',
      subtotal: tunisMenu1.price,
      deliveryFee: 4,
      serviceFee: Number((tunisMenu1.price * 0.04).toFixed(2)),
      tax: Number((tunisMenu1.price * 0.07).toFixed(2)),
      total: Number((tunisMenu1.price * 1.11 + 4).toFixed(2)),
      deliveryAddress: 'Avenue Habib Bourguiba 45, Tunis',
      deliveryCity: 'Tunis',
      deliveryLatitude: 36.8015,
      deliveryLongitude: 10.1815,
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      items: {
        create: [
          {
            menuItemId: tunisMenu1.id,
            quantity: 1,
            unitPrice: tunisMenu1.price,
            totalPrice: tunisMenu1.price,
            name: tunisMenu1.name,
          },
        ],
      },
    },
  });

  console.log('  ✓ Created 10 realistic orders covering every status, Rescue PINs (RP-123456 & RP-654321), disputes & TND\n');

  // =====================================================
  // 7. MODIFICATION REQUESTS (PENDING, APPROVED-REVERTABLE, CHANGES_REQUESTED)
  // =====================================================
  await prisma.modificationRequest.createMany({
    data: [
      {
        restaurantId: allRestaurants.Karabük[0].id,
        type: 'INFO_UPDATE',
        status: 'PENDING',
        targetCity: 'Karabük',
        originalData: { phone: '' },
        data: { phone: '+905551234567' },
      },
      {
        restaurantId: allRestaurants.Kastamonu[1].id,
        type: 'INFO_UPDATE',
        status: 'PENDING',
        targetCity: 'Kastamonu',
        originalData: { name: 'İnebolu Balık' },
        data: { name: 'İnebolu Balık & Deniz Ürünleri' },
      },
      {
        restaurantId: allRestaurants.Karabük[1].id,
        type: 'INFO_UPDATE',
        status: 'APPROVED',
        targetCity: 'Karabük',
        assignedAdminId: cityKarabuk.id,
        adminNote: 'Approved updated restaurant tagline.',
        originalData: {
          description: 'Original traditional charcoal kebab house in downtown Karabük.',
        },
        data: {
          description: 'Premium charcoal-grilled kebabs prepared fresh — open 24/7 for testing.',
        },
      },
      {
        restaurantId: allRestaurants.Karabük[2].id,
        type: 'INFO_UPDATE',
        status: 'CHANGES_REQUESTED',
        targetCity: 'Karabük',
        assignedAdminId: cityKarabuk.id,
        adminNote: 'Please confirm your official bakery phone number before we publish.',
        originalData: { phone: '' },
        data: { phone: '+905559876543' },
      },
    ],
  });

  // =====================================================
  // 8. BIDIRECTIONAL SUPPORT TICKETS (CUSTOMER + UPWARD + DOWNWARD PYRAMID)
  // =====================================================
  await prisma.supportTicket.create({
    data: {
      userId: customers.Karabük[0].id,
      channel: 'CUSTOMER_SUPPORT',
      subject: 'Where is my order?',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Karabük',
      orderId: order1.id,
      messages: {
        create: {
          senderId: customers.Karabük[0].id,
          content: 'I placed an order 20 minutes ago — can you share an ETA?',
          isFromAdmin: false,
        },
      },
    },
  });

  await prisma.supportTicket.create({
    data: {
      userId: customers.Kastamonu[1].id,
      channel: 'CUSTOMER_SUPPORT',
      subject: 'Payment confirmation question',
      status: 'OPEN',
      priority: 'MEDIUM',
      region: 'Kastamonu',
      messages: {
        create: {
          senderId: customers.Kastamonu[1].id,
          content: 'Could you confirm my invoice receipt for my last order?',
          isFromAdmin: false,
        },
      },
    },
  });

  // Upward: City Admin -> Regional Admin
  await prisma.supportTicket.create({
    data: {
      userId: cityKarabuk.id,
      targetAdminId: regionalTurkey.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Karabük weekend courier staffing approval',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Karabük',
      messages: {
        create: {
          senderId: cityKarabuk.id,
          content:
            'Hi Kemal! Demand in Karabük surged 30% this week. Can we approve onboarding 3 extra couriers?',
          isFromAdmin: true,
        },
      },
    },
  });

  // Upward: Regional Admin -> Global Super Admin
  await prisma.supportTicket.create({
    data: {
      userId: regionalTurkey.id,
      targetAdminId: globalAdmin.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Request to expand Turkey regional operations',
      status: 'OPEN',
      priority: 'MEDIUM',
      region: 'Turkey',
      messages: {
        create: {
          senderId: regionalTurkey.id,
          content:
            'Hello Mohamed, Bolu and Karabük volume is growing steadily. Please review our regional expansion metrics.',
          isFromAdmin: true,
        },
      },
    },
  });

  // Downward: Regional Admin -> City Admin (shows in City Admin "From Supervisors" Inbox!)
  await prisma.supportTicket.create({
    data: {
      userId: regionalTurkey.id,
      targetAdminId: cityKarabuk.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Audit check: Karabük Kebap description approval',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Karabük',
      messages: {
        create: {
          senderId: regionalTurkey.id,
          content:
            'Hi Elif, please double-check the description change you approved for Karabük Kebap Evi and revert it if needed.',
          isFromAdmin: true,
        },
      },
    },
  });

  // Downward: Global Super Admin -> Regional Admin
  await prisma.supportTicket.create({
    data: {
      userId: globalAdmin.id,
      targetAdminId: regionalTurkey.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Quarterly SLA & courier pricing audit for Turkey',
      status: 'OPEN',
      priority: 'MEDIUM',
      region: 'Turkey',
      messages: {
        create: {
          senderId: globalAdmin.id,
          content:
            'Hi Kemal, please review the Karabük distance zone pricing override and confirm all uncovered cities are staffed.',
          isFromAdmin: true,
        },
      },
    },
  });

  // =====================================================
  // 9. ADMIN-ONLY PARTNER & COURIER PORTAL ACTIVITY LOGS + AUDIT LOGS + NOTIFICATIONS
  // =====================================================
  await prisma.portalActivityLog.createMany({
    data: [
      {
        actorId: partnerUsers[0].id,
        actorRole: 'RESTAURANT_OWNER',
        restaurantId: allRestaurants.Karabük[0].id,
        orderId: order1.id,
        city: 'Karabük',
        action: 'PARTNER_ORDER_STATUS_UPDATED',
        summary: `Updated order #${order1.orderNumber} from PREPARING to READY_FOR_PICKUP`,
        details: { fromStatus: 'PREPARING', toStatus: 'READY_FOR_PICKUP' },
      },
      {
        actorId: partnerUsers[0].id,
        actorRole: 'RESTAURANT_OWNER',
        restaurantId: allRestaurants.Karabük[0].id,
        city: 'Karabük',
        action: 'PARTNER_RESCUE_ITEMS_UPDATED',
        summary: 'Updated Nightly Rescue inventory (2 active/scheduled, 0 removed)',
        details: { enabledCount: 2, disabledCount: 0 },
      },
      {
        actorId: partnerUsers[5].id,
        actorRole: 'RESTAURANT_OWNER',
        restaurantId: allRestaurants.Kastamonu[2].id,
        city: 'Kastamonu',
        action: 'PARTNER_OPENING_MODE_CHANGED',
        summary: 'Changed daily opening mode to Manual Daily Open',
        details: { autoOpenEnabled: false },
      },
      {
        actorId: courier1.id,
        actorRole: 'COURIER',
        orderId: order1.id,
        restaurantId: allRestaurants.Karabük[0].id,
        city: 'Karabük',
        action: 'COURIER_ORDER_ACCEPTED',
        summary: `Accepted delivery for order #${order1.orderNumber} from Safranbolu Sofrası`,
        details: { orderNumber: order1.orderNumber },
      },
      {
        actorId: courier1.id,
        actorRole: 'COURIER',
        city: 'Karabük',
        action: 'COURIER_CITY_CHANGE_REQUESTED',
        summary: 'Requested operating city transfer from Karabük to Bolu',
        details: { currentCity: 'Karabük', requestedCity: 'Bolu' },
      },
      {
        actorId: suspendedCourier.id,
        actorRole: 'COURIER',
        city: 'Karabük',
        action: 'COURIER_DELIVERY_FAILED_DISPUTE',
        summary: 'Reported post-pickup delivery failure: Customer phone unreachable at gate.',
        details: { reason: 'Customer phone unreachable at gate after 15 minutes waiting.' },
      },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      {
        action: 'RESTAURANT_APPROVED',
        adminId: regionalTurkey.id,
        targetId: allRestaurants.Karabük[0].id,
        targetType: 'RESTAURANT',
        details: {
          summary: 'Approved and published Safranbolu Sofrası in Karabük',
          entityName: 'Safranbolu Sofrası',
          city: 'Karabük',
        },
      },
      {
        action: 'USER_BANNED',
        adminId: cityKarabuk.id,
        targetId: bannedCustomer.id,
        targetType: 'USER',
        details: {
          summary: 'Temporarily banned Eren Yasaklı for 7 Days',
          entityName: 'Eren Yasaklı',
          city: 'Karabük',
          reason: 'Repeatedly placed fake cash-on-delivery orders and refused couriers at door.',
        },
      },
      {
        action: 'COURIER_SUSPENDED',
        adminId: cityKarabuk.id,
        targetId: suspendedCourier.id,
        targetType: 'USER',
        details: {
          summary: 'Suspended courier Tarık Öz in Karabük and reverted account to CUSTOMER',
          entityName: 'Tarık Öz',
          city: 'Karabük',
          reason: 'Multiple unannounced order delays and expired vehicle inspection.',
        },
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: regionalTurkey.id,
        type: 'SYSTEM',
        title: 'Courier Area Change Request: Karabük → Bolu',
        message: 'Burak Yıldız requested to move operating city from Karabük to Bolu.',
        region: 'Karabük',
        data: { url: '/admin/couriers?tab=requests' },
      },
      {
        userId: cityKarabuk.id,
        type: 'SYSTEM',
        title: 'New Restaurant Pending Approval',
        message: 'Yeni Lezzet (Pending) in Karabük is awaiting your review.',
        region: 'Karabük',
        data: { url: '/admin/restaurants' },
      },
      {
        userId: customers.Karabük[0].id,
        type: 'ORDER_UPDATE',
        title: 'Your Nightly Rescue Delivery is On The Way! (PIN: RP-123456)',
        message: 'Share PIN RP-123456 with your courier at delivery to complete handoff.',
        region: 'Karabük',
        data: { orderId: rescueDeliveryOrder.id, url: `/tracking/${rescueDeliveryOrder.id}` },
      },
    ],
  });

  console.log('🎉 COMPLETE END-TO-END SEED FINISHED! (All passwords: password123)');
  console.log('────────────────────────────────────────────────────────────────────────');
  console.log('👑 Super Admins (GLOBAL):    admin@replate.com / superadmin2@replate.com');
  console.log('🌍 Regional Admins (REGION): admin.karabuk@replate.com (Turkey) / admin.tunisia@replate.com (Tunisia TND)');
  console.log('🏙️  City Admins (CITY):       admin.elif@replate.com (Karabük) / admin.kastamonu@replate.com / admin.bolu@replate.com');
  console.log('🍽️  Partners (24/7 Open):     partner1..2 (Karabük), partner4..5 (Kastamonu), partner7 (Bolu), partner8 (Tunis)');
  console.log('⏰ Partner (Daytime 09–22):  partner3@replate.com (Yeşil Vadi Cafe — closed at 06:30 AM)');
  console.log('🔘 Partner (Manual Open):    partner6@replate.com (Ilgaz Mountain Grill — closed until Reopen Store Now)');
  console.log('⏳ Partner (Pending):        pending@replate.com (Yeni Lezzet)');
  console.log('🛵 Active Couriers:          courier1@replate.com (Karabük, city-change pending) / courier2@replate.com (Kastamonu, quit pending) / courier3@replate.com (Bolu)');
  console.log('🚫 Suspended Courier:        suspended.courier@replate.com (Karabük, appeal message included)');
  console.log('📋 Courier Applicants:       applicant1@customer.com (PENDING) / applicant2@customer.com (MORE_INFO_REQUESTED)');
  console.log('👤 Customers:                ali@customer.com / fatma@customer.com / hasan@customer.com / zeynep@customer.com / murat@customer.com / amira@customer.com (Tunis)');
  console.log('⚠️  Special Customers:        banned@customer.com (7-day ban) / unverified@customer.com (email unverified)');
  console.log('🔑 Rescue Handoff PINs:      Courier Delivery PIN = RP-123456 | Counter Pickup PIN = RP-654321');
  console.log('🎟️  Active Coupons:           WELCOME20 | RESCUE50 | KARABUK25 | TUNIS10 (TND)');
  console.log('────────────────────────────────────────────────────────────────────────');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
