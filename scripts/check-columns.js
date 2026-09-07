
const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://replate:replate_secret_2024@127.0.0.1:5432/replate?schema=public',
});

async function check() {
  try {
    await client.connect();
    console.log('Connected to DB.');
    
    const res = await client.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'restaurants';
    `);
    
    console.log('Columns found:', res.rows.map(r => r.column_name));
    
    const hasCol = res.rows.some(r => r.column_name === 'enabledCategories'); // PostgreSQL lowers identifiers?
    // Prisma maps camelCase to camelCase if @map is not used, but Postgres defaults to lowercase. 
    // Wait, in schema: enabledCategories String[]
    // Prisma usually quotes identifiers if case sensitive. 
    // In DB, it might be "enabledCategories" or "enabledcategories".
    
    const hasLower = res.rows.some(r => r.column_name.toLowerCase() === 'enabledcategories');
    
    console.log('Has enabledCategories (approx):', hasLower);
    
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

check();
