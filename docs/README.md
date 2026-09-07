# 🍽️ RePlate - Nightly Food Rescue Platform

**RePlate** is a hyper-modern food delivery platform focused on reducing food waste. It connects customers with local restaurants to "rescue" surplus food at discounted prices during nightly windows, alongside standard delivery operations.

## ✨ Key Features

| Feature                      | Description                                                              |
| ---------------------------- | ------------------------------------------------------------------------ |
| 🌙 **Nightly Rescue**        | Real-time listing of surplus food at 50%+ discount with countdown timers |
| 🛒 **Multi-Restaurant Cart** | Order from multiple restaurants in a single session                      |
| 👥 **Role-Based Access**     | Dashboards for Customers, Restaurant Owners, and Admins                  |
| 💳 **Stripe Payments**       | Secure payments with credit cards + cash on delivery                     |
| 📧 **Email Notifications**   | Order confirmations and password reset via Resend                        |
| 📍 **Order Tracking**        | Live order status updates with map visualization                         |
| ⭐ **Reviews & Ratings**     | User reviews with restaurant responses                                   |
| 🎫 **Coupon System**         | Discount codes with validation and tracking                              |
| 📢 **Ad Management**         | Restaurant promotion system with admin approval                          |
| 🌱 **Impact Metrics**        | Track CO2 and food waste saved                                           |

## 🛠️ Tech Stack

| Layer           | Technologies                                                |
| --------------- | ----------------------------------------------------------- |
| **Frontend**    | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS |
| **Backend**     | Next.js API Routes, Server Actions, Prisma 7                |
| **Database**    | PostgreSQL (30+ models)                                     |
| **Auth**        | NextAuth.js v5 (JWT sessions)                               |
| **Payments**    | Stripe (test mode ready)                                    |
| **Email**       | Resend API                                                  |
| **File Upload** | UploadThing                                                 |
| **State**       | Zustand (client-side cart)                                  |
| **Styling**     | Tailwind CSS, Framer Motion                                 |

## 🚀 Quick Start

```bash
# Clone and install
git clone https://github.com/your-username/replate.git
cd replate && npm install

# Setup database (requires Docker)
docker run -d --name replate-db -e POSTGRES_USER=replate \
  -e POSTGRES_PASSWORD=replate_secret_2024 -e POSTGRES_DB=replate \
  -p 5432:5432 postgres:15-alpine

# Configure environment
cp .env.example .env
# Edit .env with your DATABASE_URL and AUTH_SECRET

# Initialize database
npx prisma generate && npx prisma db push && npm run db:seed

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## 🔑 Demo Accounts

After seeding, use the quick-login buttons on the login page:

| Role             | Email                  | Password |
| ---------------- | ---------------------- | -------- |
| Customer         | customer@example.com   | password |
| Restaurant Owner | restaurant@example.com | password |
| Admin            | admin@replate.com      | password |

## 📚 Documentation

| Document                                                      | Description                         |
| ------------------------------------------------------------- | ----------------------------------- |
| [Setup Guide](docs/SETUP.md)                                  | Full installation instructions      |
| [API Documentation](docs/API.md)                              | All 37+ API endpoints               |
| [ER Diagram](docs/ER_DIAGRAM.md)                              | Database schema visualization       |
| [Production Guide](docs/PRODUCTION_GUIDE.md)                  | Integrations (Stripe, Resend, etc.) |
| [Docker Setup](docs/DOCKER_SETUP.md)                          | PostgreSQL with Docker              |
| [Roadmap](docs/ROADMAP.md)                                    | Features status and improvements    |
| [Backend Architecture](docs/backend_architecture_report.md)   | Technical deep-dive                 |
| [Frontend Architecture](docs/frontend_architecture_report.md) | Component structure                 |

## 🐳 Docker Deployment

```bash
docker build -t replate .
docker run -p 3000:3000 replate
```

## 📄 License

MIT

---

_Last updated: January 2026_
