import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import 'dotenv/config';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const passwordHash = await hash('password123', 12);

  // 1. Create a Normal User
  const customer = await prisma.user.upsert({
    where: { email: 'customer@replate.com' },
    update: {},
    create: {
      name: 'Normal User',
      email: 'customer@replate.com',
      passwordHash,
      role: 'CUSTOMER',
      emailVerified: true,
    },
  });

  // 2. Create a Partner (Restaurant Owner)
  const partner = await prisma.user.upsert({
    where: { email: 'partner@replate.com' },
    update: {},
    create: {
      name: 'Restaurant Partner',
      email: 'partner@replate.com',
      passwordHash,
      role: 'RESTAURANT_OWNER',
      emailVerified: true,
    },
  });
  
  // 3. Create a Restaurant for the Partner
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'partner-restaurant' },
    update: {},
    create: {
      name: 'Partner Restaurant',
      slug: 'partner-restaurant',
      description: 'A test restaurant for the partner account.',
      cuisineTypes: ['AMERICAN'],
      themeColor: '#FF5733',
      isActive: true,
      ownerId: partner.id,
      address: '123 Main St',
      city: 'Istanbul',
      state: 'Istanbul',
      zipCode: '34000',
      country: 'Turkey',
      latitude: 41.0082,
      longitude: 28.9784,
    }
  });

  console.log('✅ Accounts created successfully!');
  console.log('---------------------------------');
  console.log('👤 Customer: customer@replate.com / password123');
  console.log('🏪 Partner: partner@replate.com / password123');
  console.log('👑 Admin: admin@replate.com / admin123 (from seed.ts)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
