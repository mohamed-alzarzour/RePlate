
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Connecting to database...');
  try {
    // List all columns in the 'restaurants' table
    const result = await prisma.$queryRaw`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'restaurants';
    `;
    console.log('Columns in "restaurants" table:', result);
    
    // Check specifically for enabledCategories
    const columns = (result as any[]).map(r => r.column_name);
    if (columns.includes('enabledCategories')) {
      console.log('SUCCESS: "enabledCategories" column EXISTS.');
    } else {
      console.error('FAILURE: "enabledCategories" column is MISSING.');
    }
  } catch (e) {
    console.error('Error querying database:', e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
