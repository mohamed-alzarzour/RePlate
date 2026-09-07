# Docker PostgreSQL Setup for RePlate

This guide explains how to connect RePlate to PostgreSQL using Docker.

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running

## Quick Start

### 1. Start PostgreSQL

```bash
# Start the database container
docker-compose up -d postgres

# Check if it's running
docker-compose ps
```

### 2. Configure Environment

```bash
# Copy the example environment file
copy .env.example .env
```

Update `.env` with the database URL:

```env
DATABASE_URL="postgresql://replate:replate_secret_2024@localhost:5432/replate?schema=public"
```

### 3. Run Prisma Migrations

```bash
# Generate the Prisma client
npx prisma generate

# Run database migrations
npx prisma migrate dev --name init

# (Optional) Seed the database with sample data
npx prisma db seed
```

### 4. Start the Application

```bash
npm run dev
```

---

## Docker Commands Reference

| Command                         | Description                               |
| ------------------------------- | ----------------------------------------- |
| `docker-compose up -d`          | Start all services (PostgreSQL + pgAdmin) |
| `docker-compose up -d postgres` | Start only PostgreSQL                     |
| `docker-compose down`           | Stop all services                         |
| `docker-compose down -v`        | Stop and remove volumes (⚠️ deletes data) |
| `docker-compose logs postgres`  | View PostgreSQL logs                      |
| `docker-compose ps`             | Check running containers                  |

---

## Database Access

### Connection Details

| Property | Value                 |
| -------- | --------------------- |
| Host     | `localhost`           |
| Port     | `5432`                |
| Database | `replate`             |
| Username | `replate`             |
| Password | `replate_secret_2024` |

### pgAdmin (Optional GUI)

If you started with `docker-compose up -d`:

1. Open http://localhost:5050
2. Login: `admin@replate.com` / `admin123`
3. Add server:
   - Host: `postgres` (Docker network name)
   - Port: `5432`
   - Username: `replate`
   - Password: `replate_secret_2024`

### Direct Database Connection

```bash
# Connect via psql
docker exec -it replate-postgres psql -U replate -d replate

# Common psql commands
\dt          # List tables
\d users     # Describe users table
\q           # Quit
```

---

## Prisma Studio

View and edit data with the Prisma GUI:

```bash
npx prisma studio
```

Opens at http://localhost:5555

---

## Troubleshooting

### Port 5432 already in use

```bash
# Find what's using the port
netstat -ano | findstr :5432

# Or change the port in docker-compose.yml:
ports:
  - "5433:5432"  # Use 5433 externally

# Then update DATABASE_URL:
DATABASE_URL="postgresql://replate:replate_secret_2024@localhost:5433/replate"
```

### Reset the database

```bash
# Drop and recreate
docker-compose down -v
docker-compose up -d postgres
npx prisma migrate dev --name init
```

### Permission denied errors

Make sure Docker Desktop is running with administrator privileges.

---

## Production Considerations

For production, **do not use** the default credentials. Instead:

1. Use strong passwords
2. Use a managed database service (AWS RDS, Supabase, etc.)
3. Enable SSL connections
4. Set up proper backups

Example production DATABASE_URL:

```env
DATABASE_URL="postgresql://user:password@your-db-host.com:5432/replate?sslmode=require"
```
