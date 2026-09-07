# RePlate — Database Management Guide (Docker PostgreSQL)

Your database runs inside a Docker container. Here's how to get full control over it.

---

## 1. Quick Access — Connect to the Database

### Option A: psql CLI (Inside the Container)

```bash
# Find your PostgreSQL container name
docker ps

# Connect directly via psql
docker exec -it <container_name> psql -U replate -d replate
```

If you used docker-compose, the container name is usually something like `replate-postgres-1` or `replate-db-1`. You can check with:

```bash
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"
```

Once connected, you'll see a `replate=#` prompt. Now you can run any SQL.

### Option B: psql from your Host Machine

```bash
psql -h 127.0.0.1 -p 5432 -U replate -d replate
# Password: replate_secret_2024
```

### Option C: Prisma Studio (Recommended — Visual UI)

The easiest way to browse and edit data visually:

```bash
cd /home/moha5o/Desktop/RePlate
npx prisma studio
```

This opens a browser UI at `http://localhost:5555` where you can:
- Browse all tables
- Filter, sort, and search records
- Edit any field inline (click to edit)
- Create new records
- Delete records
- See relationships between tables

**This is the recommended approach for day-to-day management.**

---

## 2. Common Database Operations

### View All Users

```sql
SELECT id, name, email, role, "adminJurisdiction", "createdAt" FROM users;
```

### View All Restaurants

```sql
SELECT id, name, city, "isApproved", "isVerified", "isActive", "ownerId" FROM restaurants;
```

### View All Orders

```sql
SELECT id, "orderNumber", status, total, "paymentStatus", "customerId", "restaurantId" FROM orders;
```

### View Support Tickets

```sql
SELECT id, subject, status, priority, "userId" FROM support_tickets;
```

---

## 3. Modify Users

### Change a User's Password

First, you need to generate a bcrypt hash. You can use Node.js:

```bash
node -e "const bcrypt = require('bcryptjs'); bcrypt.hash('newpassword123', 10).then(h => console.log(h));"
```

Then update the user:

```sql
UPDATE users SET "passwordHash" = '$2a$10$YOUR_HASH_HERE' WHERE email = 'admin@replate.com';
```

### Change a User's Email

```sql
UPDATE users SET email = 'newemail@example.com' WHERE email = 'oldemail@example.com';
```

### Change a User's Name

```sql
UPDATE users SET name = 'New Name' WHERE email = 'user@example.com';
```

### Change a User's Role

```sql
-- Make someone an admin
UPDATE users SET role = 'ADMIN' WHERE email = 'user@example.com';

-- Make someone a restaurant owner
UPDATE users SET role = 'RESTAURANT_OWNER' WHERE email = 'user@example.com';

-- Make someone a regular customer
UPDATE users SET role = 'CUSTOMER' WHERE email = 'user@example.com';
```

### Set Admin Jurisdiction (Regions)

```sql
UPDATE users SET "adminJurisdiction" = ARRAY['Karabük', 'Bolu'] WHERE email = 'admin@replate.com';
```

### Deactivate a User

```sql
UPDATE users SET "isActive" = false WHERE email = 'user@example.com';
```

---

## 4. Modify Restaurants

### Approve a Restaurant

```sql
UPDATE restaurants SET "isApproved" = true, "isVerified" = true WHERE name = 'My Restaurant';
```

### Change Restaurant City

```sql
UPDATE restaurants SET city = 'Karabük' WHERE id = 'restaurant_id_here';
```

---

## 5. View Order History

```sql
SELECT 
  o.id, 
  o."orderNumber", 
  o.status, 
  o.total, 
  u.name as customer_name, 
  r.name as restaurant_name
FROM orders o
JOIN users u ON o."customerId" = u.id
JOIN restaurants r ON o."restaurantId" = r.id
ORDER BY o."createdAt" DESC;
```

---

## 6. Database Backup & Restore

### Backup

```bash
docker exec <container_name> pg_dump -U replate replate > backup_$(date +%Y%m%d).sql
```

### Restore

```bash
cat backup_20260827.sql | docker exec -i <container_name> psql -U replate replate
```

---

## 7. Reset the Database Completely

```bash
cd /home/moha5o/Desktop/RePlate

# Drop all tables and re-create from schema
npx prisma db push --force-reset

# Re-seed with test data
npx tsx prisma/seed.ts
```

---

## 8. GUI Tools (Optional)

If you prefer a desktop application:

### pgAdmin 4

```bash
# Run pgAdmin in Docker
docker run -p 5050:80 \
  -e 'PGADMIN_DEFAULT_EMAIL=admin@admin.com' \
  -e 'PGADMIN_DEFAULT_PASSWORD=admin' \
  -d dpage/pgadmin4

# Open http://localhost:5050 in your browser
# Add a server: Host=host.docker.internal, Port=5432, User=replate, Password=replate_secret_2024
```

### DBeaver (Free Desktop App)

1. Download from https://dbeaver.io
2. New Connection → PostgreSQL
3. Host: `127.0.0.1`, Port: `5432`, Database: `replate`, User: `replate`, Password: `replate_secret_2024`

---

## 9. Useful Prisma Commands

```bash
# Open visual database browser
npx prisma studio

# View current schema status
npx prisma db pull

# Apply schema changes
npx prisma db push

# Create a migration
npx prisma migrate dev --name "description_of_change"

# Reset everything
npx prisma db push --force-reset

# Re-generate Prisma Client after schema changes
npx prisma generate
```

---

## Quick Reference — Connection Details

| Field | Value |
|---|---|
| Host | `127.0.0.1` |
| Port | `5432` |
| Database | `replate` |
| Username | `replate` |
| Password | `replate_secret_2024` |
| Connection String | `postgresql://replate:replate_secret_2024@127.0.0.1:5432/replate?schema=public` |
