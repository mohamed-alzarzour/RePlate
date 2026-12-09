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
}

const REGIONS: Record<
  'Karabük' | 'Kastamonu' | 'Bolu',
  { restaurants: SeedRestaurantDef[]; coords: { lat: number; lng: number }; zip: string }
> = {
  Karabük: {
    restaurants: [
      {
        name: 'Safranbolu Sofrası',
        slug: 'safranbolu-sofrasi',
        cuisine: 'TURKISH',
        priceRange: '₺₺',
        deliveryFee: 15,
        minimumOrderAmount: 100,
        desc: 'Authentic Safranbolu cuisine with traditional recipes passed down for generations.',
        rating: 4.8,
        reviewCount: 42,
      },
      {
        name: 'Karabük Kebap Evi',
        slug: 'karabuk-kebap',
        cuisine: 'MEDITERRANEAN',
        priceRange: '₺₺',
        deliveryFee: 12,
        minimumOrderAmount: 90,
        desc: 'Premium charcoal-grilled kebabs prepared fresh with locally sourced ingredients.',
        rating: 4.6,
        reviewCount: 31,
      },
      {
        name: 'Yeşil Vadi Cafe',
        slug: 'yesil-vadi',
        cuisine: 'BAKERY',
        priceRange: '₺',
        deliveryFee: 0,
        minimumOrderAmount: 60,
        desc: 'Artisan pastries, fresh-baked sourdough breads, and specialty Turkish coffee.',
        rating: 4.7,
        reviewCount: 28,
      },
    ],
    coords: { lat: 41.2061, lng: 32.6204 },
    zip: '78000',
  },
  Kastamonu: {
    restaurants: [
      {
        name: 'Kastamonu Mantı House',
        slug: 'kastamonu-manti',
        cuisine: 'TURKISH',
        priceRange: '₺₺',
        deliveryFee: 15,
        minimumOrderAmount: 85,
        desc: 'Handmade Kastamonu mantı, etli ekmek, and traditional Black Sea dishes.',
        rating: 4.9,
        reviewCount: 54,
      },
      {
        name: 'İnebolu Balık',
        slug: 'inebolu-balik',
        cuisine: 'SEAFOOD',
        priceRange: '₺₺₺',
        deliveryFee: 20,
        minimumOrderAmount: 150,
        desc: 'Fresh Black Sea fish delivered daily straight from İnebolu harbor.',
        rating: 4.5,
        reviewCount: 19,
      },
      {
        name: 'Ilgaz Mountain Grill',
        slug: 'ilgaz-grill',
        cuisine: 'BBQ',
        priceRange: '₺₺',
        deliveryFee: 18,
        minimumOrderAmount: 120,
        desc: 'Wood-fired meats and mountain-style appetizers.',
        rating: 4.4,
        reviewCount: 23,
      },
    ],
    coords: { lat: 41.3887, lng: 33.7827 },
    zip: '37000',
  },
  Bolu: {
    restaurants: [
      {
        name: 'Abant Gölü Restaurant',
        slug: 'abant-golu',
        cuisine: 'TURKISH',
        priceRange: '₺₺₺',
        deliveryFee: 20,
        minimumOrderAmount: 130,
        desc: "Lakeside dining showcasing Bolu's renowned culinary heritage.",
        rating: 4.7,
        reviewCount: 37,
      },
    ],
    coords: { lat: 40.7356, lng: 31.6061 },
    zip: '14000',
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
    desc: "Our chef's finest slow-cooked Anatolian house special served with warm flatbread.",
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

  // =====================================================
  // ADMINS (Global + Regional)
  // =====================================================
  console.log('👑 Creating admins...');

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
      adminNotes: 'Global platform owner with unrestricted worldwide access.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      adminJurisdiction: [],
    },
  });

  const adminKarabuk1 = await prisma.user.create({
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
      adminNotes: 'Turkey regional oversight — supervises city admins in Karabük, Bolu & Kastamonu.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      adminJurisdiction: ['Karabük', 'Bolu', 'Kastamonu'],
    },
  });

  const adminKarabuk2 = await prisma.user.create({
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
      supervisorId: adminKarabuk1.id,
      adminNotes: 'Handles Karabük menu & storefront modification reviews.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      adminJurisdiction: ['Karabük'],
    },
  });

  const adminKastamonu = await prisma.user.create({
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
      supervisorId: adminKarabuk1.id,
      adminNotes: 'Assigned to Kastamonu city operations and disputes.',
      passwordHash,
      role: 'ADMIN',
      emailVerified: true,
      adminJurisdiction: ['Kastamonu'],
    },
  });

  const globalAdmin2 = await prisma.user.create({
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
      adminJurisdiction: [],
    },
  });

  console.log(`  ✓ ${globalAdmin.email} (Super Admin · Global)`);
  console.log(`  ✓ ${globalAdmin2.email} (Super Admin · Global)`);
  console.log(`  ✓ ${adminKarabuk1.email} (Regional Admin · Turkey + Direct: Karabük, Bolu)`);
  console.log(`  ✓ ${adminKarabuk2.email} (City Admin · Karabük)`);
  console.log(`  ✓ ${adminKastamonu.email} (City Admin · Kastamonu)\n`);

  // =====================================================
  // COURIERS
  // =====================================================
  console.log('🛵 Creating couriers...');

  const courier1 = await prisma.user.create({
    data: {
      name: 'Burak Yıldız (Courier)',
      email: 'courier1@replate.com',
      phone: '+905551112233',
      passwordHash,
      role: 'COURIER',
      emailVerified: true,
      courierProfile: {
        create: {
          city: 'Karabük',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 REP 01',
          isAvailable: true,
          currentLatitude: 41.2075,
          currentLongitude: 32.622,
          lastLocationAt: new Date(),
          totalDeliveries: 124,
          rating: 4.9,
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
      courierProfile: {
        create: {
          city: 'Kastamonu',
          vehicleType: 'BICYCLE',
          isAvailable: true,
          currentLatitude: 41.3895,
          currentLongitude: 33.784,
          lastLocationAt: new Date(),
          totalDeliveries: 68,
          rating: 4.8,
        },
      },
    },
  });

  console.log(`  ✓ ${courier1.email} (Karabük)`);
  console.log(`  ✓ ${courier2.email} (Kastamonu)\n`);

  // =====================================================
  // CUSTOMERS PER REGION
  // =====================================================
  console.log('👤 Creating customers...');
  const customers: Record<'Karabük' | 'Kastamonu' | 'Bolu', User[]> = {
    Karabük: [],
    Kastamonu: [],
    Bolu: [],
  };

  for (const c of [
    { name: 'Ali Yılmaz', email: 'ali@customer.com' },
    { name: 'Fatma Demir', email: 'fatma@customer.com' },
    { name: 'Hasan Kaya', email: 'hasan@customer.com' },
  ]) {
    const user = await prisma.user.create({
      data: { name: c.name, email: c.email, passwordHash, role: 'CUSTOMER', emailVerified: true },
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
    { name: 'Zeynep Çelik', email: 'zeynep@customer.com' },
    { name: 'Emre Arslan', email: 'emre@customer.com' },
    { name: 'Selin Koç', email: 'selin@customer.com' },
  ]) {
    const user = await prisma.user.create({
      data: { name: c.name, email: c.email, passwordHash, role: 'CUSTOMER', emailVerified: true },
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
    data: { name: 'Murat Özkan', email: 'murat@customer.com', passwordHash, role: 'CUSTOMER', emailVerified: true },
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
  console.log('  ✓ Created 7 customers with default Turkish addresses\n');

  // =====================================================
  // PARTNERS, RESTAURANTS, MENUS & MODIFIERS
  // =====================================================
  console.log('🍽️  Creating partners, restaurants, menus & options...');
  const allRestaurants: Record<'Karabük' | 'Kastamonu' | 'Bolu', Restaurant[]> = {
    Karabük: [],
    Kastamonu: [],
    Bolu: [],
  };
  let partnerIndex = 1;
  const now = new Date();
  const rescueStart = new Date(now.getTime() - 30 * 60 * 1000); // Active right now
  const rescueEnd = new Date(now.getTime() + 4 * 60 * 60 * 1000); // Ends in 4 hours

  for (const [regionName, regionData] of Object.entries(REGIONS) as Array<
    ['Karabük' | 'Kastamonu' | 'Bolu', (typeof REGIONS)['Karabük']]
  >) {
    for (let i = 0; i < regionData.restaurants.length; i++) {
      const rData = regionData.restaurants[i];

      const partner = await prisma.user.create({
        data: {
          name: `Partner ${partnerIndex} (${regionName})`,
          email: `partner${partnerIndex}@replate.com`,
          passwordHash,
          role: 'RESTAURANT_OWNER',
          emailVerified: true,
        },
      });

      const restaurant = await prisma.restaurant.create({
        data: {
          ownerId: partner.id,
          name: rData.name,
          slug: rData.slug,
          description: rData.desc,
          cuisineTypes: [rData.cuisine],
          enabledCategories: ['Main Course', 'Starters', 'Salads', 'Drinks', 'Desserts'],
          priceRange: rData.priceRange,
          paymentMethods: ['CREDIT_CARD', 'CASH'],
          amenities: ['WIFI', 'PARKING'],
          deliveryFee: rData.deliveryFee,
          minimumOrderAmount: rData.minimumOrderAmount,
          commissionRate: 0.15,
          city: regionName,
          state: regionName,
          zipCode: regionData.zip,
          country: 'Turkey',
          address: `${100 + i} Ana Cadde`,
          latitude: regionData.coords.lat + i * 0.004,
          longitude: regionData.coords.lng + i * 0.004,
          isActive: true,
          isApproved: true,
          isVerified: true,
          acceptsRescue: true,
          isRescueActive: i < 2,
          rating: rData.rating,
          reviewCount: rData.reviewCount,
          sustainabilityScore: 4.6,
          operatingHours: {
            create: ALL_DAYS.map((day) => ({
              dayOfWeek: day,
              openTime: '09:00',
              closeTime: '23:30',
              isClosed: false,
              rescueStartTime: '21:00',
              rescueEndTime: '02:00',
            })),
          },
        },
      });

      for (const item of MENU_ITEMS) {
        const createdItem = await prisma.menuItem.create({
          data: {
            restaurantId: restaurant.id,
            name: item.name,
            description: item.desc,
            price: item.price + partnerIndex * 5,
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
                            { name: 'Large (+35%)', priceAdd: 45 },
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
                            { name: 'Extra Garlic Sauce', priceAdd: 12 },
                            { name: 'Grilled Peppers', priceAdd: 15 },
                            { name: 'Extra Warm Lavash', priceAdd: 10 },
                          ],
                        },
                      },
                    ],
                  },
                }
              : {}),
          },
        });

        // Seed ACTIVE Nightly Rescue deals for first 2 restaurants per region on main & dessert items
        if (i < 2 && (item.category === 'Main Course' || item.category === 'Desserts')) {
          const originalPrice = createdItem.price;
          const discountPercent = 50;
          const rescuePrice = Math.round(originalPrice * (1 - discountPercent / 100));

          await prisma.nightlyRescueItem.create({
            data: {
              restaurantId: restaurant.id,
              menuItemId: createdItem.id,
              originalPrice,
              rescuePrice,
              discountPercent,
              quantityAvailable: 6,
              quantityClaimed: 1,
              listingDate: now,
              listingStartTime: rescueStart,
              listingEndTime: rescueEnd,
              pickupWindowStart: rescueStart,
              pickupWindowEnd: rescueEnd,
              status: 'ACTIVE',
              reason: 'END_OF_DAY',
              conditionNotes: 'Freshly prepared today, packed warm for evening pickup.',
              estimatedCO2Saved: 1.4,
              estimatedWasteSaved: 0.55,
            },
          });
        }
      }

      allRestaurants[regionName].push(restaurant);
      partnerIndex++;
    }
  }

  // One pending restaurant awaiting admin approval
  const pendingPartner = await prisma.user.create({
    data: {
      name: 'Pending Partner',
      email: 'pending@replate.com',
      passwordHash,
      role: 'RESTAURANT_OWNER',
      emailVerified: true,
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
      address: '200 Yeni Cadde',
      latitude: 41.21,
      longitude: 32.625,
      isActive: true,
      isApproved: false,
      isVerified: false,
    },
  });
  console.log('  ✓ Created 7 approved restaurants + 1 pending + active Nightly Rescue deals\n');

  // =====================================================
  // COUPONS & OFFERS
  // =====================================================
  console.log('🎟️  Creating coupons & special offers...');

  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await prisma.coupon.createMany({
    data: [
      {
        code: 'WELCOME20',
        discountType: 'PERCENT',
        value: 20,
        expirationDate: nextMonth,
        usageLimit: 500,
        maxUsesPerUser: 1,
        minOrderAmount: 100,
        isActive: true,
      },
      {
        code: 'RESCUE50',
        discountType: 'FIXED',
        value: 50,
        expirationDate: nextMonth,
        usageLimit: 200,
        maxUsesPerUser: 2,
        minOrderAmount: 150,
        isActive: true,
      },
      {
        code: 'KARABUK25',
        discountType: 'FIXED',
        value: 25,
        expirationDate: nextMonth,
        usageLimit: 1000,
        maxUsesPerUser: 3,
        minOrderAmount: 80,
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
  console.log('  ✓ Created 3 active coupons (WELCOME20, RESCUE50, KARABUK25) & 3 offers\n');

  // =====================================================
  // FAVORITES
  // =====================================================
  await prisma.favorite.createMany({
    data: [
      { userId: customers.Karabük[0].id, restaurantId: allRestaurants.Karabük[0].id },
      { userId: customers.Karabük[0].id, restaurantId: allRestaurants.Karabük[2].id },
      { userId: customers.Karabük[1].id, restaurantId: allRestaurants.Karabük[1].id },
    ],
  });

  // =====================================================
  // ORDERS & REVIEWS
  // =====================================================
  console.log('📦 Creating orders & verified reviews...');

  const kMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Karabük[0].id },
  });
  const order1 = await prisma.order.create({
    data: {
      customerId: customers.Karabük[0].id,
      restaurantId: allRestaurants.Karabük[0].id,
      status: 'ON_THE_WAY',
      courierId: courier1.id,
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
          { status: 'CONFIRMED', changedBy: 'system', createdAt: new Date(now.getTime() - 20 * 60000) },
          { status: 'PREPARING', changedBy: 'system', createdAt: new Date(now.getTime() - 15 * 60000) },
          { status: 'READY_FOR_PICKUP', changedBy: 'system', createdAt: new Date(now.getTime() - 8 * 60000) },
          { status: 'ON_THE_WAY', changedBy: courier1.id, createdAt: new Date(now.getTime() - 4 * 60000) },
        ],
      },
    },
  });

  const kMenu2 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Karabük[1].id },
  });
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
          { status: 'CONFIRMED', changedBy: 'system', createdAt: new Date(now.getTime() - 88000000) },
          { status: 'DELIVERED', changedBy: courier1.id, createdAt: new Date(now.getTime() - 86400000) },
        ],
      },
    },
  });

  // Verified customer review + partner response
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

  // Ready-for-pickup order so couriers have an immediately claimable delivery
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
          { status: 'CONFIRMED', changedBy: 'system', createdAt: new Date(now.getTime() - 2400000) },
          { status: 'READY_FOR_PICKUP', changedBy: 'system', createdAt: new Date(now.getTime() - 600000) },
        ],
      },
    },
  });

  // Cancelled paid order (refund candidate)
  const bMenu1 = await prisma.menuItem.findFirstOrThrow({
    where: { restaurantId: allRestaurants.Bolu[0].id },
  });
  await prisma.order.create({
    data: {
      customerId: customers.Bolu[0].id,
      restaurantId: allRestaurants.Bolu[0].id,
      status: 'CANCELLED',
      cancellationReason: 'Customer requested cancellation before kitchen started.',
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
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers.Bolu[0].id, createdAt: new Date(now.getTime() - 7200000) },
          { status: 'CANCELLED', note: 'Customer requested cancellation', changedBy: customers.Bolu[0].id, createdAt: new Date(now.getTime() - 3600000) },
        ],
      },
    },
  });
  console.log('  ✓ Created 4 realistic orders across statuses + verified review & partner reply\n');

  // =====================================================
  // SUPPORT TICKETS, MODIFICATION REQUESTS, NOTIFICATIONS, AUDIT LOGS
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

  // Sample Targeted Admin-to-Admin Support Tickets
  await prisma.supportTicket.create({
    data: {
      userId: adminKarabuk2.id,
      targetAdminId: adminKarabuk1.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Karabük weekend courier staffing approval',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Karabük',
      messages: {
        create: {
          senderId: adminKarabuk2.id,
          content:
            'Hi! Demand in Karabük surged 30% this week. Can we approve onboarding 3 extra couriers for our city?',
          isFromAdmin: true,
        },
      },
    },
  });

  await prisma.supportTicket.create({
    data: {
      userId: adminKarabuk1.id,
      targetAdminId: globalAdmin.id,
      channel: 'ADMIN_INTERNAL',
      subject: 'Request to add a new City Admin for Bolu',
      status: 'OPEN',
      priority: 'MEDIUM',
      region: 'Turkey',
      messages: {
        create: {
          senderId: adminKarabuk1.id,
          content:
            'Hello Super Admin, Bolu order volume is growing steadily. Could you create a dedicated City Admin under Turkey region for Bolu?',
          isFromAdmin: true,
        },
      },
    },
  });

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
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: adminKarabuk1.id,
        type: 'SYSTEM',
        title: 'New Restaurant Pending Approval',
        message: 'Yeni Lezzet in Karabük is awaiting your review.',
        region: 'Karabük',
        data: { url: '/admin/restaurants' },
      },
      {
        userId: customers.Karabük[0].id,
        type: 'ORDER_UPDATE',
        title: 'Your order is on the way!',
        message: 'Burak Yıldız has picked up your order from Safranbolu Sofrası.',
        region: 'Karabük',
        data: { orderId: order1.id, url: `/tracking/${order1.id}` },
      },
    ],
  });

  await prisma.auditLog.create({
    data: {
      action: 'RESTAURANT_APPROVED',
      adminId: adminKarabuk1.id,
      targetId: allRestaurants.Karabük[0].id,
      targetType: 'RESTAURANT',
      details: { restaurantName: allRestaurants.Karabük[0].name, region: 'Karabük' },
    },
  });

  console.log('🎉 SEED COMPLETE! All demo accounts use password: password123');
  console.log('   Super Admins:   admin@replate.com / superadmin2@replate.com');
  console.log('   Regional Admin: admin.karabuk@replate.com (Turkey + Direct: Karabük, Bolu)');
  console.log('   City Admins:    admin.elif@replate.com (Karabük) / admin.kastamonu@replate.com (Kastamonu)');
  console.log('   Couriers:       courier1@replate.com / courier2@replate.com');
  console.log('   Partners:       partner1@replate.com .. partner7@replate.com');
  console.log('   Customers:      ali@customer.com / fatma@customer.com / zeynep@customer.com');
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
