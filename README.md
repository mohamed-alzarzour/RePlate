<div align="center">
  <img src="public/favicon.ico" width="80" alt="RePlate Logo" />
  <h1>RePlate</h1>
  <p>A multi-restaurant food rescue and delivery platform designed to combat food waste.</p>
</div>

---

## 🌍 About RePlate

RePlate connects restaurants with surplus food to consumers looking for affordable meals. Our mission is to reduce food waste by providing a seamless, real-time platform for food rescue and delivery.

### 🚀 Key Technologies
- **Framework:** Next.js 16 (App Router)
- **Styling:** Tailwind CSS v4 & Framer Motion
- **Database:** PostgreSQL with Prisma ORM
- **Authentication:** NextAuth.js (v5)
- **Real-time:** Socket.io (Live order tracking)
- **Payments:** Stripe
- **Mapping:** Mapbox GL
- **Emails:** Resend & React Email

---

## 🛠️ Local Development Setup

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- [Git](https://git-scm.com/)
- PostgreSQL database (or use the provided Docker Compose file)

### 2. Clone and Install
```bash
# Clone the repository
git clone https://github.com/your-username/replate.git
cd replate

# Install dependencies
npm install
```

### 3. Environment Variables
Copy the example environment file and fill in your details:
```bash
cp .env.example .env
```
*Note: You will need keys for Stripe, Resend, and Firebase for full functionality.*

### 4. Database Setup
You can use Docker to quickly spin up a local PostgreSQL instance:
```bash
docker-compose up -d
```

Then, initialize the database schema and seed it with test data:
```bash
npx prisma db push
npm run db:seed
```

### 5. Start the Server
```bash
npm run dev
```
Access the application at `http://localhost:3000`.

---

## 🏗️ Architecture Overview

The codebase follows Clean Architecture principles:
- **`src/presentation`**: React components, hooks, and Zustand stores.
- **`src/lib`**: Core business logic, validations, and Next.js Server Actions.
- **`src/infrastructure`**: External integrations (Database, Socket.io, Firebase).
- **`src/app`**: Next.js routing and API endpoints.

---

## 🚀 Deployment

The platform is optimized for deployment on Vercel (Frontend) and managed PostgreSQL providers like Supabase, Neon, or Railway.

1. Set up your environment variables in your hosting provider.
2. Run database migrations: `npx prisma migrate deploy`
3. Build the application: `npm run build`
4. Start the server: `npm start`
