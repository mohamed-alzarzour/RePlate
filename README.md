<div align="center">
  <a href="https://replate.moha5o.me">
    <img src="public/logos/RePlate_logo.png" alt="RePlate Logo" width="76" height="76" />
  </a>

  <h1>RePlate</h1>

  <p>
    <strong>Multi-region food ordering, real-time courier delivery, nightly surplus food rescue, and 3-tier admin governance.</strong>
  </p>

  <p>
    <a href="https://replate.moha5o.me">
      <img src="https://img.shields.io/badge/Live_App-replate.moha5o.me-16A34A?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App" />
    </a>
    <a href="https://www.moha5o.me">
      <img src="https://img.shields.io/badge/Portfolio-moha5o.me-18181B?style=for-the-badge&logo=aboutdotme&logoColor=white" alt="Portfolio" />
    </a>
  </p>

  <br />

  <a href="https://replate.moha5o.me">
    <img src="docs/screenshots/social-preview.png" alt="RePlate Banner" width="100%" />
  </a>
</div>

<br />

## About the Project

Food ordering platforms typically stop at restaurant menus and checkout, while tons of freshly prepared meals go unsold at closing time. **RePlate** unifies full-scale local food delivery with **Nightly Food Rescue**, letting customers order regular customizable meals or rescue discounted surplus portions with mandatory 6-digit PIN handoff verification.

Built to operate across any city or country with multi-currency support and customizable distance-based delivery zones, the platform connects **four isolated role-based portals** — Customer Storefront, Restaurant Partner Kitchen Desk, Live Courier Fleet Portal, and a **3-tier Admin Governance Pyramid** (`Global → Regional → City`) backed by real-time Server-Sent Events (SSE), Stripe + Cash checkout, and forensic audit trails.

---

## Interface Gallery

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/customer-storefront.png" alt="Customer Storefront" />
      <br />
      <sub><strong>Customer Storefront</strong> — City-matched menus, modifiers, offers &amp; live Nightly Rescue cards</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/nightly-rescue.png" alt="Nightly Food Rescue" />
      <br />
      <sub><strong>Nightly Food Rescue</strong> — Surplus meal deals, live countdowns &amp; CO₂ waste-saved metrics</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/partner-portal.png" alt="Restaurant Partner Portal" />
      <br />
      <sub><strong>Partner Kitchen Desk</strong> — Multi-branch orders, Rescue PIN verifier, early close &amp; analytics</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/courier-portal.png" alt="Courier Live Portal" />
      <br />
      <sub><strong>Courier Fleet Portal</strong> — Atomic order claiming, live GPS broadcast &amp; delivery history</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/admin-governance-dark.png" alt="Global Super Admin Governance Center" width="100%" />
  <br />
  <sub><strong>3-Tier Admin Governance Center (Dark Mode)</strong> — Global Super Admin, Regional &amp; City oversight, scoped search &amp; paginated forensic logs</sub>
</p>

---

## Key Capabilities

- **Four Isolated Role-Based Portals** — Dedicated experiences for Customers, Restaurant Partners (multi-branch), Couriers, and Administrators, each enforced server-side with Auth.js v5 and JWT `tokenVersion` revocation.
- **Nightly Food Rescue & PIN Verification** — Discounted surplus meals with payment-gated 6-digit `RP-XXXXXX` handoff PINs required for both courier delivery and self-pickup, plus live food-waste and CO₂ impact tracking.
- **Server-Verified Checkout & Phone OTP** — Supports Stripe PaymentIntents (with verified webhooks and automatic refunds) and Cash on Delivery/Pickup, promo coupons, distance-based regional delivery fees, and 6-digit SMS Phone OTP verification (Twilio + Demo SMS Mode).
- **Real-Time Order & Kitchen Streams** — Live order status transitions, kitchen order alerts, and courier GPS updates streamed over Server-Sent Events (SSE).
- **3-Tier Admin Governance Pyramid** — Strict `Global → Regional → City` hierarchy with jurisdiction isolation, menu approval/revert diffs, order cancellation forensics, timed user bans, courier onboarding/appeals, bidirectional internal support tickets, and `Ctrl+K` scoped search.
- **Installable Mobile-First PWA** — Responsive light & dark mode across every portal with branded maskable icons, dark launch splash screen, and a 1-click floating Demo Accounts switcher on `/login`.

---

## Languages, Frameworks & Technical Tools

### Core Languages & Frontend
<p>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Framer_Motion-0055FF?style=for-the-badge&logo=framer&logoColor=white" alt="Framer Motion" />
  <img src="https://img.shields.io/badge/Zustand-443E38?style=for-the-badge&logo=react&logoColor=white" alt="Zustand" />
</p>

### Backend, Database & Real-Time
<p>
  <img src="https://img.shields.io/badge/PostgreSQL_16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Neon_Serverless-00E599?style=for-the-badge&logo=postgresql&logoColor=0B0B0D" alt="Neon Serverless Postgres" />
  <img src="https://img.shields.io/badge/Prisma_7-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma 7" />
  <img src="https://img.shields.io/badge/Auth.js_v5-7C3AED?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Auth.js v5" />
  <img src="https://img.shields.io/badge/Server--Sent_Events-16A34A?style=for-the-badge&logo=html5&logoColor=white" alt="Server-Sent Events" />
  <img src="https://img.shields.io/badge/Redis_/_Upstash-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis / Upstash" />
</p>

### Payments, Media, Messaging & Quality
<p>
  <img src="https://img.shields.io/badge/Stripe-635BFF?style=for-the-badge&logo=stripe&logoColor=white" alt="Stripe" />
  <img src="https://img.shields.io/badge/UploadThing_v7-EF4444?style=for-the-badge&logo=cloudflare&logoColor=white" alt="UploadThing v7" />
  <img src="https://img.shields.io/badge/Resend-000000?style=for-the-badge&logo=resend&logoColor=white" alt="Resend" />
  <img src="https://img.shields.io/badge/Twilio_SMS-F22F46?style=for-the-badge&logo=twilio&logoColor=white" alt="Twilio SMS" />
  <img src="https://img.shields.io/badge/Vitest_(223_Tests)-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Playwright_E2E-2EAD33?style=for-the-badge&logo=playwright&logoColor=white" alt="Playwright" />
</p>

### Infrastructure & Delivery
<p>
  <img src="https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  <img src="https://img.shields.io/badge/Cloudflare_DNS-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Cloudflare" />
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions" />
</p>

---

## Creator

<div align="left">
  <a href="https://www.moha5o.me">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="public/brand/MP_LOGO_Light.svg" />
      <source media="(prefers-color-scheme: light)" srcset="public/brand/MP_LOGO_Dark.svg" />
      <img src="public/brand/MP_LOGO_Dark.svg" alt="Eng. Mohamed Alzarzour" width="56" />
    </picture>
  </a>
  <br />
  <strong>Eng. Mohamed Alzarzour</strong> — Computer Engineer, Full-Stack &amp; AI Systems Architect
  <br />
  <a href="https://www.moha5o.me">Website</a> ·
  <a href="https://github.com/mohamed-alzarzour">GitHub</a> ·
  <a href="https://www.linkedin.com/in/mohamed-alzarzour/">LinkedIn</a> ·
  <a href="https://www.instagram.com/moha5o/">Instagram</a>
</div>

---

## License & Usage

All Rights Reserved. This repository is published for portfolio and showcase purposes only. Copying, modifying, redistributing, or using the source code, project photos, logos, or brand assets—in whole or in part, commercially or non-commercially—is not permitted without prior written permission.
