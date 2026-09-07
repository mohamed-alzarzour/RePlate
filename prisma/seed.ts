import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { hash } from 'bcryptjs';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// =============================================================================
// REGIONAL RESTAURANT DATA
// =============================================================================
const REGIONS = {
  Karabük: {
    restaurants: [
      { name: 'Safranbolu Sofrası', slug: 'safranbolu-sofrasi', cuisine: 'TURKISH', desc: 'Authentic Safranbolu cuisine with traditional recipes passed down for generations.' },
      { name: 'Karabük Kebap Evi', slug: 'karabuk-kebap', cuisine: 'MEDITERRANEAN', desc: 'Premium kebabs grilled to perfection with locally sourced ingredients.' },
      { name: 'Yeşil Vadi Cafe', slug: 'yesil-vadi', cuisine: 'BAKERY', desc: 'Artisan pastries, fresh-baked breads, and specialty Turkish coffee.' },
    ],
    coords: { lat: 41.2061, lng: 32.6204 },
    zip: '78000',
  },
  Kastamonu: {
    restaurants: [
      { name: 'Kastamonu Mantı House', slug: 'kastamonu-manti', cuisine: 'TURKISH', desc: 'Famous Kastamonu mantı and traditional Black Sea dishes.' },
      { name: 'İnebolu Balık', slug: 'inebolu-balik', cuisine: 'SEAFOOD', desc: 'Fresh Black Sea fish delivered daily from İnebolu harbor.' },
      { name: 'Ilgaz Mountain Grill', slug: 'ilgaz-grill', cuisine: 'BBQ', desc: 'Wood-fired grills with panoramic mountain views.' },
    ],
    coords: { lat: 41.3887, lng: 33.7827 },
    zip: '37000',
  },
  Bolu: {
    restaurants: [
      { name: 'Abant Gölü Restaurant', slug: 'abant-golu', cuisine: 'TURKISH', desc: 'Lakeside dining with Bolu\'s renowned culinary traditions.' },
    ],
    coords: { lat: 40.7356, lng: 31.6061 },
    zip: '14000',
  },
};

const MENU_ITEMS = [
  { name: 'Signature Main Course', desc: 'Our chef\'s finest creation.', price: 180, category: 'Main Course' },
  { name: 'House Appetizer', desc: 'Traditional starter plate.', price: 75, category: 'Appetizers' },
  { name: 'Fresh Salad', desc: 'Seasonal greens with house dressing.', price: 55, category: 'Salads' },
  { name: 'House Drink', desc: 'Refreshing beverage.', price: 35, category: 'Beverages' },
  { name: 'Chef\'s Dessert', desc: 'Sweet ending to your meal.', price: 65, category: 'Desserts' },
];

// =============================================================================
// MAIN SEED FUNCTION
// =============================================================================
async function main() {
  console.log('🗑️  Clearing database...');
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.ticketMessage.deleteMany();
  await prisma.supportTicket.deleteMany();
  await prisma.modificationRequest.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.orderStatusHistory.deleteMany();
  await prisma.order.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.operatingHours.deleteMany();
  await prisma.address.deleteMany();
  await prisma.restaurant.deleteMany();
  await prisma.user.deleteMany();
  console.log('  ✓ Database cleared\n');

  const passwordHash = await hash('password123', 12);

  // =====================================================
  // ADMINS
  // =====================================================
  console.log('👑 Creating admins...');

  const adminKarabuk1 = await prisma.user.create({
    data: {
      name: 'Admin Kemal (Karabük)',
      email: 'admin.karabuk@replate.com',
      passwordHash,
      role: 'ADMIN',
      adminJurisdiction: ['Karabük', 'Bolu'], // Covers both regions
    }
  });

  const adminKarabuk2 = await prisma.user.create({
    data: {
      name: 'Admin Elif (Karabük)',
      email: 'admin.elif@replate.com',
      passwordHash,
      role: 'ADMIN',
      adminJurisdiction: ['Karabük'],
    }
  });

  const adminKastamonu = await prisma.user.create({
    data: {
      name: 'Admin Mehmet (Kastamonu)',
      email: 'admin.kastamonu@replate.com',
      passwordHash,
      role: 'ADMIN',
      adminJurisdiction: ['Kastamonu'],
    }
  });

  console.log(`  ✓ ${adminKarabuk1.name} — regions: Karabük, Bolu`);
  console.log(`  ✓ ${adminKarabuk2.name} — regions: Karabük`);
  console.log(`  ✓ ${adminKastamonu.name} — regions: Kastamonu\n`);

  // =====================================================
  // CUSTOMERS PER REGION
  // =====================================================
  console.log('👤 Creating customers...');
  const customers: Record<string, any[]> = { Karabük: [], Kastamonu: [], Bolu: [] };

  // Karabük customers
  for (const c of [
    { name: 'Ali Yılmaz', email: 'ali@customer.com' },
    { name: 'Fatma Demir', email: 'fatma@customer.com' },
    { name: 'Hasan Kaya', email: 'hasan@customer.com' },
  ]) {
    const user = await prisma.user.create({
      data: { name: c.name, email: c.email, passwordHash, role: 'CUSTOMER' }
    });
    await prisma.address.create({
      data: {
        userId: user.id, label: 'Home', street: 'Cumhuriyet Cad. No:12',
        city: 'Karabük', state: 'TR', zipCode: '78000', country: 'Turkey',
        latitude: 41.2061, longitude: 32.6204, isDefault: true,
      }
    });
    customers['Karabük'].push(user);
    console.log(`  ✓ ${c.name} (Karabük)`);
  }

  // Kastamonu customers
  for (const c of [
    { name: 'Zeynep Çelik', email: 'zeynep@customer.com' },
    { name: 'Emre Arslan', email: 'emre@customer.com' },
    { name: 'Selin Koç', email: 'selin@customer.com' },
  ]) {
    const user = await prisma.user.create({
      data: { name: c.name, email: c.email, passwordHash, role: 'CUSTOMER' }
    });
    await prisma.address.create({
      data: {
        userId: user.id, label: 'Home', street: 'İstiklal Cad. No:8',
        city: 'Kastamonu', state: 'TR', zipCode: '37000', country: 'Turkey',
        latitude: 41.3887, longitude: 33.7827, isDefault: true,
      }
    });
    customers['Kastamonu'].push(user);
    console.log(`  ✓ ${c.name} (Kastamonu)`);
  }

  // Bolu customer
  const boluCustomer = await prisma.user.create({
    data: { name: 'Murat Özkan', email: 'murat@customer.com', passwordHash, role: 'CUSTOMER' }
  });
  await prisma.address.create({
    data: {
      userId: boluCustomer.id, label: 'Home', street: 'Abant Yolu No:3',
      city: 'Bolu', state: 'TR', zipCode: '14000', country: 'Turkey',
      latitude: 40.7356, longitude: 31.6061, isDefault: true,
    }
  });
  customers['Bolu'].push(boluCustomer);
  console.log(`  ✓ Murat Özkan (Bolu)\n`);

  // =====================================================
  // PARTNERS & RESTAURANTS PER REGION
  // =====================================================
  console.log('🍽️  Creating partners & restaurants...');
  const allRestaurants: Record<string, any[]> = { Karabük: [], Kastamonu: [], Bolu: [] };
  let partnerIndex = 1;

  for (const [regionName, regionData] of Object.entries(REGIONS)) {
    for (let i = 0; i < regionData.restaurants.length; i++) {
      const rData = regionData.restaurants[i];

      // Create partner
      const partner = await prisma.user.create({
        data: {
          name: `Partner ${partnerIndex} (${regionName})`,
          email: `partner${partnerIndex}@replate.com`,
          passwordHash,
          role: 'RESTAURANT_OWNER',
        }
      });

      // Create restaurant
      const restaurant = await prisma.restaurant.create({
        data: {
          ownerId: partner.id,
          name: rData.name,
          slug: rData.slug,
          description: rData.desc,
          cuisineTypes: [rData.cuisine as any],
          enabledCategories: [rData.cuisine.toLowerCase()],
          city: regionName,
          state: 'TR',
          zipCode: regionData.zip,
          country: 'Turkey',
          address: `${100 + i} Ana Cadde`,
          latitude: regionData.coords.lat + (i * 0.005),
          longitude: regionData.coords.lng + (i * 0.005),
          isActive: true,
          isApproved: true,
          isVerified: true,
          rating: 4.0 + Math.random() * 0.9,
          reviewCount: Math.floor(Math.random() * 50) + 10,
          operatingHours: {
            create: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].map((day) => ({
              dayOfWeek: day as any,
              openTime: '09:00',
              closeTime: '22:00',
              isClosed: day === 'SUNDAY',
            }))
          }
        }
      });

      // Create menu items
      for (const item of MENU_ITEMS) {
        await prisma.menuItem.create({
          data: {
            restaurantId: restaurant.id,
            name: item.name,
            description: item.desc,
            price: item.price + (partnerIndex * 5),
            category: item.category,
            isVisible: true,
            isAvailable: true,
            approvalStatus: 'APPROVED',
          }
        });
      }

      allRestaurants[regionName].push(restaurant);
      console.log(`  ✓ ${rData.name} — partner${partnerIndex}@replate.com (${regionName})`);
      partnerIndex++;
    }
  }

  // One unapproved restaurant for testing pending approvals
  const pendingPartner = await prisma.user.create({
    data: { name: 'Pending Partner', email: 'pending@replate.com', passwordHash, role: 'RESTAURANT_OWNER' }
  });
  await prisma.restaurant.create({
    data: {
      ownerId: pendingPartner.id,
      name: 'Yeni Lezzet (Pending)',
      slug: 'yeni-lezzet-pending',
      description: 'A new restaurant awaiting admin approval.',
      cuisineTypes: ['TURKISH' as any],
      enabledCategories: ['turkish'],
      city: 'Karabük',
      state: 'TR', zipCode: '78000', country: 'Turkey',
      address: '200 Yeni Cadde',
      latitude: 41.2100, longitude: 32.6250,
      isActive: true, isApproved: false, isVerified: false,
    }
  });
  console.log(`  ✓ Yeni Lezzet (Pending) — pending@replate.com (Karabük, unapproved)\n`);

  // =====================================================
  // ORDERS
  // =====================================================
  console.log('📦 Creating orders...');

  // Karabük orders
  const kMenu1 = await prisma.menuItem.findFirst({ where: { restaurantId: allRestaurants['Karabük'][0].id } });
  const order1 = await prisma.order.create({
    data: {
      customerId: customers['Karabük'][0].id,
      restaurantId: allRestaurants['Karabük'][0].id,
      status: 'PENDING',
      subtotal: 180, deliveryFee: 15, tax: 14.4, total: 209.4,
      deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
      deliveryCity: 'Karabük',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: { create: [{ menuItemId: kMenu1!.id, quantity: 1, unitPrice: 180, totalPrice: 180, name: kMenu1!.name }] },
      statusHistory: { create: { status: 'PENDING', changedBy: customers['Karabük'][0].id } },
    }
  });
  console.log(`  ✓ Order for Ali (Karabük) — PENDING — ₺209.40`);

  const kMenu2 = await prisma.menuItem.findFirst({ where: { restaurantId: allRestaurants['Karabük'][1].id } });
  await prisma.order.create({
    data: {
      customerId: customers['Karabük'][1].id,
      restaurantId: allRestaurants['Karabük'][1].id,
      status: 'DELIVERED',
      subtotal: 185, deliveryFee: 15, tax: 14.8, total: 214.8,
      deliveryAddress: 'Atatürk Blv. No:5, Karabük',
      deliveryCity: 'Karabük',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      actualDeliveryTime: new Date(Date.now() - 86400000), // yesterday
      items: { create: [{ menuItemId: kMenu2!.id, quantity: 1, unitPrice: 185, totalPrice: 185, name: kMenu2!.name }] },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers['Karabük'][1].id, createdAt: new Date(Date.now() - 90000000) },
          { status: 'CONFIRMED', changedBy: 'system', createdAt: new Date(Date.now() - 88000000) },
          { status: 'DELIVERED', changedBy: 'system', createdAt: new Date(Date.now() - 86400000) },
        ]
      },
    }
  });
  console.log(`  ✓ Order for Fatma (Karabük) — DELIVERED — ₺214.80`);

  // Kastamonu order
  const kaMenu1 = await prisma.menuItem.findFirst({ where: { restaurantId: allRestaurants['Kastamonu'][0].id } });
  await prisma.order.create({
    data: {
      customerId: customers['Kastamonu'][0].id,
      restaurantId: allRestaurants['Kastamonu'][0].id,
      status: 'CONFIRMED',
      subtotal: 190, deliveryFee: 20, tax: 15.2, total: 225.2,
      deliveryAddress: 'İstiklal Cad. No:8, Kastamonu',
      deliveryCity: 'Kastamonu',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      items: { create: [{ menuItemId: kaMenu1!.id, quantity: 1, unitPrice: 190, totalPrice: 190, name: kaMenu1!.name }] },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers['Kastamonu'][0].id, createdAt: new Date(Date.now() - 3600000) },
          { status: 'CONFIRMED', changedBy: 'system', createdAt: new Date(Date.now() - 1800000) },
        ]
      },
    }
  });
  console.log(`  ✓ Order for Zeynep (Kastamonu) — CONFIRMED — ₺225.20`);

  // Bolu order
  const bMenu1 = await prisma.menuItem.findFirst({ where: { restaurantId: allRestaurants['Bolu'][0].id } });
  await prisma.order.create({
    data: {
      customerId: customers['Bolu'][0].id,
      restaurantId: allRestaurants['Bolu'][0].id,
      status: 'CANCELLED',
      subtotal: 195, deliveryFee: 25, tax: 15.6, total: 235.6,
      deliveryAddress: 'Abant Yolu No:3, Bolu',
      deliveryCity: 'Bolu',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED', // Paid but cancelled → refund candidate
      items: { create: [{ menuItemId: bMenu1!.id, quantity: 1, unitPrice: 195, totalPrice: 195, name: bMenu1!.name }] },
      statusHistory: {
        create: [
          { status: 'PENDING', changedBy: customers['Bolu'][0].id, createdAt: new Date(Date.now() - 7200000) },
          { status: 'CANCELLED', note: 'Customer requested cancellation', changedBy: customers['Bolu'][0].id, createdAt: new Date(Date.now() - 3600000) },
        ]
      },
    }
  });
  console.log(`  ✓ Order for Murat (Bolu) — CANCELLED (refund candidate) — ₺235.60`);

  // =====================================================
  // SUPPORT TICKETS
  // =====================================================
  console.log('\n🎫 Creating support tickets...');

  await prisma.supportTicket.create({
    data: {
      userId: customers['Karabük'][0].id,
      subject: 'Where is my order?',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Karabük',
      orderId: order1.id,
      messages: {
        create: { senderId: customers['Karabük'][0].id, content: 'I placed an order 30 minutes ago and there is no update. Can you check?', isFromAdmin: false }
      }
    }
  });
  console.log('  ✓ Ali (Karabük) — "Where is my order?" — HIGH');

  await prisma.supportTicket.create({
    data: {
      userId: customers['Kastamonu'][1].id,
      subject: 'Payment issue',
      status: 'OPEN',
      priority: 'MEDIUM',
      region: 'Kastamonu',
      messages: {
        create: { senderId: customers['Kastamonu'][1].id, content: 'I was charged twice for my last order. Please help!', isFromAdmin: false }
      }
    }
  });
  console.log('  ✓ Emre (Kastamonu) — "Payment issue" — MEDIUM');

  // Partner support ticket
  const partner1 = await prisma.user.findFirst({ where: { email: 'partner1@replate.com' } });
  await prisma.supportTicket.create({
    data: {
      userId: partner1!.id,
      subject: 'How to add menu photos?',
      status: 'OPEN',
      priority: 'LOW',
      region: 'Karabük',
      messages: {
        create: { senderId: partner1!.id, content: 'I cannot find where to upload images for my menu items. Can you guide me?', isFromAdmin: false }
      }
    }
  });
  console.log('  ✓ Partner 1 (Karabük) — "How to add menu photos?" — LOW');

  // Bolu ticket (tests uncovered region fallback — Bolu has no dedicated admin)
  await prisma.supportTicket.create({
    data: {
      userId: customers['Bolu'][0].id,
      subject: 'Refund request for cancelled order',
      status: 'OPEN',
      priority: 'HIGH',
      region: 'Bolu',
      messages: {
        create: { senderId: customers['Bolu'][0].id, content: 'I cancelled my order but I was already charged. I need a refund.', isFromAdmin: false }
      }
    }
  });
  console.log('  ✓ Murat (Bolu) — "Refund request" — HIGH (no dedicated admin!)');

  // =====================================================
  // MODIFICATION REQUESTS
  // =====================================================
  console.log('\n📝 Creating modification requests...');

  await prisma.modificationRequest.create({
    data: {
      restaurantId: allRestaurants['Karabük'][0].id,
      type: 'INFO_UPDATE',
      status: 'PENDING',
      targetCity: 'Karabük',
      originalData: { phone: '' },
      data: { phone: '+905551234567' },
    }
  });
  console.log('  ✓ Safranbolu Sofrası — phone update (Karabük, unclaimed)');

  await prisma.modificationRequest.create({
    data: {
      restaurantId: allRestaurants['Kastamonu'][1].id,
      type: 'INFO_UPDATE',
      status: 'PENDING',
      targetCity: 'Kastamonu',
      originalData: { name: 'İnebolu Balık' },
      data: { name: 'İnebolu Balık & Deniz Ürünleri' },
    }
  });
  console.log('  ✓ İnebolu Balık — name change (Kastamonu, unclaimed)');

  await prisma.modificationRequest.create({
    data: {
      restaurantId: allRestaurants['Karabük'][2].id,
      type: 'INFO_UPDATE',
      status: 'PENDING',
      targetCity: 'Karabük',
      assignedAdminId: adminKarabuk1.id,
      originalData: { description: 'Artisan pastries, fresh-baked breads, and specialty Turkish coffee.' },
      data: { description: 'Artisan pastries, fresh-baked breads, specialty Turkish coffee, and homemade baklava.' },
    }
  });
  console.log('  ✓ Yeşil Vadi Cafe — description update (Karabük, claimed by Kemal)');

  // =====================================================
  // NOTIFICATIONS (samples)
  // =====================================================
  console.log('\n🔔 Creating sample notifications...');

  await prisma.notification.create({
    data: {
      userId: adminKarabuk1.id,
      type: 'SYSTEM',
      title: 'New Support Ticket',
      message: 'A new HIGH priority ticket has been created in your region (Karabük).',
      region: 'Karabük',
      data: { type: 'support_ticket' },
    }
  });

  await prisma.notification.create({
    data: {
      userId: adminKarabuk1.id,
      type: 'SYSTEM',
      title: 'New Restaurant Pending Approval',
      message: 'Yeni Lezzet restaurant in Karabük is waiting for your review.',
      region: 'Karabük',
      data: { type: 'pending_restaurant' },
    }
  });

  await prisma.notification.create({
    data: {
      userId: adminKastamonu.id,
      type: 'SYSTEM',
      title: 'Modification Request',
      message: 'İnebolu Balık has submitted a name change request.',
      region: 'Kastamonu',
      data: { type: 'modification_request' },
    }
  });
  console.log('  ✓ Created 3 sample notifications');

  // =====================================================
  // AUDIT LOGS (samples)
  // =====================================================
  console.log('\n📋 Creating sample audit logs...');

  await prisma.auditLog.create({
    data: {
      action: 'RESTAURANT_APPROVED',
      adminId: adminKarabuk1.id,
      targetId: allRestaurants['Karabük'][0].id,
      targetType: 'RESTAURANT',
      details: { restaurantName: allRestaurants['Karabük'][0].name, region: 'Karabük' },
    }
  });
  console.log('  ✓ Created sample audit log entry');

  // =====================================================
  // SUMMARY
  // =====================================================
  console.log('\n' + '='.repeat(60));
  console.log('🎉 SEED COMPLETE!');
  console.log('='.repeat(60));
  console.log('\n📊 Summary:');
  console.log(`  Admins:       3  (2 Karabük, 1 Kastamonu)`);
  console.log(`  Customers:    7  (3 Karabük, 3 Kastamonu, 1 Bolu)`);
  console.log(`  Partners:     8  (3 Karabük, 3 Kastamonu, 1 Bolu, 1 Pending)`);
  console.log(`  Restaurants:  8  (3 Karabük, 3 Kastamonu, 1 Bolu, 1 Pending)`);
  console.log(`  Orders:       4  (2 Karabük, 1 Kastamonu, 1 Bolu)`);
  console.log(`  Tickets:      4  (2 Karabük, 1 Kastamonu, 1 Bolu)`);
  console.log(`  Mod Requests: 3  (2 Karabük, 1 Kastamonu)`);
  console.log('\n🔑 Login Credentials (all passwords: password123):');
  console.log('  ┌──────────────────────────────────────────────────────────┐');
  console.log('  │ ADMINS                                                  │');
  console.log('  │  admin.karabuk@replate.com    → Karabük + Bolu          │');
  console.log('  │  admin.elif@replate.com       → Karabük                 │');
  console.log('  │  admin.kastamonu@replate.com  → Kastamonu               │');
  console.log('  │                                                          │');
  console.log('  │ PARTNERS                                                │');
  console.log('  │  partner1@replate.com → Safranbolu Sofrası (Karabük)    │');
  console.log('  │  partner2@replate.com → Karabük Kebap Evi (Karabük)     │');
  console.log('  │  partner3@replate.com → Yeşil Vadi Cafe (Karabük)       │');
  console.log('  │  partner4@replate.com → Kastamonu Mantı House           │');
  console.log('  │  partner5@replate.com → İnebolu Balık (Kastamonu)       │');
  console.log('  │  partner6@replate.com → Ilgaz Mountain Grill            │');
  console.log('  │  partner7@replate.com → Abant Gölü Restaurant (Bolu)    │');
  console.log('  │                                                          │');
  console.log('  │ CUSTOMERS                                               │');
  console.log('  │  ali@customer.com     (Karabük)                          │');
  console.log('  │  fatma@customer.com   (Karabük)                          │');
  console.log('  │  hasan@customer.com   (Karabük)                          │');
  console.log('  │  zeynep@customer.com  (Kastamonu)                        │');
  console.log('  │  emre@customer.com    (Kastamonu)                        │');
  console.log('  │  selin@customer.com   (Kastamonu)                        │');
  console.log('  │  murat@customer.com   (Bolu)                             │');
  console.log('  └──────────────────────────────────────────────────────────┘');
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
