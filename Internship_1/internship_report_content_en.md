# Internship Report Guide (First 20 Working Days)

This document contains the exact, highly detailed descriptions of what you did on each day of your internship, written in the first person. You can copy and paste the "Description" text directly into your report. The content has been expanded to thoroughly explain the "why" and "how" behind your technical decisions, ensuring the reader fully understands the scope and depth of your work. Below each description is an instruction on what screenshot, diagram, or code snippet you need to insert.

---

### **Day 1: 18/08/2025**

#### **Title:** Project Planning & Requirements

**Description:**
On the first day of the internship, I met with my supervisor, Dr. Ömer Dikkale, to comprehensively discuss the project idea and set clear, achievable milestones for the upcoming weeks. The system, named 'RePlate', aims to be a hyper-modern food delivery platform with a unique, socially conscious 'Nightly Food Rescue' feature designed specifically to reduce food waste. We spent the day defining the overall project goals, brainstorming the system architecture, and identifying the three main user roles: the Customer (who places orders and claims rescue food), the Restaurant Owner or Partner (who manages the menu and rescue listings), and the Admin (who oversees the entire platform). I outlined the core functionality expected for each role, established the initial development direction, and documented the primary business requirements to ensure our development process would be highly focused and efficient.

**To Insert:**

- Insert a **Flowchart Diagram** showing the general architecture of the system (Users interacting with the Platform, Platform communicating with Database).
- Insert a screenshot of your initial project planning notes or a Trello/Jira board (if applicable).

---

### **Day 2: 19/08/2025**

#### **Title:** Research & Technical Study

**Description:**
I dedicated this day to researching the technical requirements and selecting the most appropriate, modern technology stack for the platform. After comparing several frameworks like React with Express vs. Next.js, I decided on Next.js with the App Router. Next.js is perfect for this project because it provides Server-Side Rendering (SSR) which greatly improves SEO for restaurants and ensures extremely fast initial page loads for customers. For the database, I chose PostgreSQL over MongoDB. Since an ordering system requires strict data integrity, financial transactions, and complex relationships (Users, Orders, Menus), a robust relational database like PostgreSQL is the ideal choice. To interact with the database, I selected Prisma ORM for its excellent type-safety, which prevents runtime errors during development. Finally, I chose Tailwind CSS for styling to allow for rapid UI prototyping while maintaining a premium, highly customized design.

Here are some core dependencies from package.json that I decided to use:

- next: ^16.0.10
- @prisma/client: ^7.1.0
- tailwindcss: ^4
- next-auth: ^5.0.0-beta.30
- zod: ^4.1.13
- zustand: ^5.0.9

**To Insert:**

- Insert a screenshot of your `package.json` file highlighting the core dependencies.
- Insert a **Comparison Table** comparing PostgreSQL vs MongoDB and why PostgreSQL was chosen for relational order data.

---

### **Day 3: 20/08/2025**

#### **Title:** Database Modeling - Core Entities

**Description:**
Because our system handles a massive amount of interconnected data, designing the database schema required careful planning and took two full days. Today, I began the complex task of designing our relational database schema using Prisma. I focused on the core entities: Users, Addresses, and Restaurants. For the User table, I implemented fields to support our Role-Based Access Control (RBAC) system, ensuring each user is explicitly defined as a Customer, Partner, or Admin. I spent significant time defining the relationships between these tables. For example, a single User (Partner) has a one-to-many relationship with the Restaurant table, allowing them to manage multiple branch locations. Customers have a one-to-many relationship with their saved Addresses. I meticulously defined the foreign keys and indexing strategies for these tables to ensure that future database queries would be highly performant, even as the user base grows.

**To Insert:**

- Insert an **Entity-Relationship Diagram (ERD)** focused strictly on the Users, Addresses, and Restaurants tables.

---

### **Day 4: 21/08/2025**

#### **Title:** Database Modeling - Advanced Features

**Description:**
I continued the extensive database design by tackling the more advanced business logic and the unique 'Nightly Food Rescue' feature. I designed the schema for Orders, Menu Items, and the specialized Nightly Rescue Items. The Nightly Rescue table was particularly challenging, as it required precise datetime fields to track when surplus food listings become active and when their time windows expire. I established complex relationships connecting the Rescue Items back to both the Restaurant and the original Menu Item. Furthermore, I focused on data integrity by defining cascading delete rules; for instance, if a restaurant is removed from the platform, all its associated menu items and active orders must be handled correctly without leaving orphaned records in the database. By the end of the day, the complete foundational structure of the database was thoroughly mapped out.

**To Insert:**

- Insert an **ERD (Entity-Relationship Diagram)** showing how Orders, Menu Items, and Nightly Rescue Items connect to the Restaurant and User tables.

---

### **Day 5: 22/08/2025**

#### **Title:** Project Initialization & DB Setup

**Description:**
With the database schema fully designed, I moved on to initializing the actual development environment. I set up the Next.js project repository and configured ESLint and TypeScript to enforce strict code quality standards across the team. I configured the `.env` variables to securely connect our application to the local PostgreSQL database instance. I then ran the initial database migrations using Prisma to physically instantiate the tables. Because an empty database makes UI development difficult, I spent the rest of the day creating a highly detailed seed script (`prisma/seed.ts`). This script utilizes mock data generators to populate the database with hundreds of realistic records, including admin users, test restaurants with varied operating hours, complex menu categories, and randomized active orders. Finally, I established the initial folder architecture for the project, organizing directories for UI components, server actions, utility functions, and API routes.

**To Insert:**

- Insert a screenshot of the terminal showing the successful output of the `prisma db push` and database seeding commands.
- Insert a screenshot of Prisma Studio (the web UI) showing the newly created, heavily populated database tables.

---

### **Day 6: 25/08/2025**

#### **Title:** Backend Authentication

**Description:**
I shifted my focus to application security by implementing the core authentication mechanism for the platform. I integrated NextAuth (Auth.js) v5, which provides a highly secure and flexible authentication framework for Next.js applications. I configured a custom credentials provider to allow users to securely log in using their email and password. To ensure user passwords are never stored in plain text, I integrated the 'bcryptjs' library to cryptographically hash passwords during registration and securely verify them during login attempts.

Code Snippet for Auth Config (src/lib/auth.ts):

```typescript
export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        // Handled BCrypt password verification and DB querying
      },
    }),
  ],
});
```

This foundational security layer ensures that all user data remains strictly protected from the very beginning of the project.

**To Insert:**

- (No additional image needed if you include the code above, but you can insert a screenshot of the `src/lib/auth.ts` file if you prefer.)

---

### **Day 7: 26/08/2025**

#### **Title:** Role-Based Access Control (RBAC)

**Description:**
Building upon yesterday's authentication work, I extended the system to support a robust Role-Based Access Control (RBAC) architecture. Since our platform serves completely different experiences to Customers, Partners, and Admins, it was critical to ensure users cannot access unauthorized areas. I customized the NextAuth JSON Web Token (JWT) and session callbacks to securely inject the user's role and unique ID directly into the encrypted session token. I then implemented a global Next.js middleware function. This middleware acts as a security checkpoint, intercepting every incoming request, decoding the JWT, and verifying the user's role before allowing them access to protected dashboard routes. This guarantees that a standard customer can never access the partner's restaurant management tools.

**To Insert:**

- Insert a screenshot of the Next.js `middleware.ts` file showing the route protection logic.

---

### **Day 8: 27/08/2025**

#### **Title:** Restaurant Management APIs

**Description:**
I began developing the backend RESTful API routes (utilizing Next.js Server Actions) dedicated to restaurant management. I created a suite of endpoints that allow Restaurant Owners to create and maintain their restaurant profiles. This included APIs for updating physical addresses, modifying daily operating hours, and adjusting branding details such as theme colors and promotional cover images. A major focus of today's work was ensuring data ownership; I implemented strict verification checks inside the APIs to ensure that the authenticated user making the request is verified in the database as the actual owner of that specific restaurant, preventing malicious modifications.

**To Insert:**

- Insert a **Sequence Diagram** showing the flow of a Partner updating their restaurant details (Client -> Middleware Auth Check -> API Route -> Prisma DB -> Response).

---

### **Day 9: 28/08/2025**

#### **Title:** Menu Item APIs

**Description:**
I dedicated this day to building the complex menu management APIs for our restaurant partners. I developed secure endpoints to allow owners to add, update, and delete individual menu items. Because food delivery menus are highly detailed, the API was designed to handle deeply nested JSON data structures. This includes processing arrays of dietary tags (e.g., Vegan, Gluten-Free), identifying specific allergens, and parsing customizable user options like meal sizes or spice levels. Instead of permanently deleting items from the database when a restaurant removes them, I implemented a 'soft-delete' mechanism. This preserves the item's historical data so that past customer orders and financial receipts do not break when an item is removed from the active menu.

**To Insert:**

- Insert a **Code Snippet** of the API route or Server Action responsible for creating a new `MenuItem` in the database.
- Insert a screenshot of Postman or ThunderClient showing a successful JSON response after fetching menu items.

---

### **Day 10: 29/08/2025**

#### **Title:** Order Placement Logic

**Description:**
Today involved writing some of the most critical and complex backend business logic: the order placement engine. I created a robust API route that accepts an incoming array of cart items from a customer. The system securely queries the database to validate that the requested items are still available and fetches their current, untampered prices directly from the server. The logic then accurately computes the financial breakdown, including item subtotals, dynamic delivery fees based on distance, platform service fees, and applicable local taxes. To prevent race conditions where two users might order the last available item simultaneously, I utilized Prisma's atomic transaction blocks to ensure that order insertion and inventory reduction succeed or fail together as a single unit.

**To Insert:**

- Insert an **Architecture Diagram** showing the Database Transaction flow when placing an order.

---

### **Day 11: 01/09/2025**

#### **Title:** Nightly Rescue APIs

**Description:**
I focused entirely on implementing the backend logic for the platform's flagship 'Nightly Food Rescue' feature. I built APIs that allow restaurants to easily list their surplus daily inventory at heavily discounted prices. The most challenging aspect was implementing the strict time-window validation logic. The API ensures that these rescue items automatically become visible to customers only during specific nighttime hours, and it automatically expires the listings when the rescue window closes. This required writing complex date parsing and comparison functions in the backend to handle timezone differences and ensure the rescue logic operates perfectly on a strict daily schedule.

**To Insert:**

- Insert a **Flowchart Diagram** showing the lifecycle of a Nightly Rescue Item (Scheduled -> Active -> Claimed/Expired).

---

### **Day 12: 02/09/2025**

#### **Title:** Order Status Workflows

**Description:**
To keep customers informed about their food, I set up the real-time workflow for managing order statuses. I defined a strict state machine progression (Pending -> Confirmed -> Preparing -> Ready -> Delivered) and developed the corresponding API routes for restaurants to update an order's status as it moves physically through their kitchen. Recognizing the importance of analytics and customer support traceability, I implemented an Order Status History table in the database. Now, every time an order changes state, the backend automatically records a timestamped history log detailing exactly when the change occurred and which user (or automated system) initiated the state transition.

**To Insert:**

- Insert a **State Machine Diagram** (or simple Flowchart) showing the progression of Order Statuses.
- Insert a screenshot of the database table (via Prisma Studio or pgAdmin) showing the `OrderStatusHistory` records.

---

### **Day 13: 03/09/2025**

#### **Title:** Backend Input Validation

**Description:**
To drastically improve platform security and prevent invalid or malicious data from crashing our application, I spent the day integrating the 'Zod' library for strict schema validation. I created comprehensive Zod schemas for all of our critical API endpoints, including user registration, restaurant creation, and complex order placement. By defining exactly what shape the incoming data must take (e.g., enforcing strong password regexes, validating email formats, ensuring order quantities are positive integers), any malformed requests are immediately caught at the API boundary. This approach ensures maximum data integrity and allows the server to return highly specific, meaningful error messages to the client before any database operations are even attempted.

**To Insert:**

- Insert a **Code Snippet** from `src/lib/validations.ts` showing the `registerSchema` and `createOrderSchema` using Zod.

---

### **Day 14: 04/09/2025**

#### **Title:** Frontend Architecture Setup

**Description:**
With a solid backend foundation in place, I transitioned fully to frontend development by initializing the UI architecture. I configured Tailwind CSS, deeply customizing the design tokens to establish a modern, vibrant color palette that aligns with the 'RePlate' branding, alongside setting up responsive breakpoints for mobile compatibility. I organized the global CSS files, imported the necessary high-quality Google Fonts (Inter and Roboto), and meticulously structured the Next.js 'app' directory layout. I utilized Next.js route groups (e.g., `(customer)`, `(admin)`, `(partner)`) to cleanly separate the public-facing pages from the deeply protected dashboard layouts, ensuring the codebase remains highly organized as it scales.

**To Insert:**

- Insert a screenshot of the `tailwind.config.ts` or `postcss.config.mjs` setup.
- Insert a screenshot of your VS Code file explorer showing the folder structure of the `src/app` directory.

---

### **Day 15: 05/09/2025**

#### **Title:** UI Component Library

**Description:**
I dedicated today to building a highly reusable, customized UI component library using React and Tailwind CSS. Recognizing that consistency is key to a premium user experience, I developed foundational atomic elements from scratch. This included building dynamic Buttons that automatically handle loading spinners during API calls, beautifully styled Input fields with built-in accessibility and error message rendering, reusable Modal wrappers for popups, and standardized Cards for consistently displaying restaurant information across the site. To make these components highly adaptable, I utilized libraries like 'clsx' and 'tailwind-merge', which allow me to dynamically pass and merge conditional Tailwind class names across different React components without styling conflicts.

**To Insert:**

- Insert a **Code Snippet** of a reusable UI component (e.g., your custom `Button` component).
- Insert a screenshot from the browser showing a grid of these UI components rendered on a test page.

---

### **Day 16: 08/09/2025**

#### **Title:** Frontend/Backend Integration

**Description:**
The focus today was seamlessly connecting the interactive React frontend to the Next.js Server Actions and APIs I built previously. I created dedicated service layers and custom React hooks to manage network requests efficiently. To ensure a flawless user experience, I integrated 'zustand' for lightweight, highly performant global state management. This allowed me to centralize the logic for handling loading states, success messages, and global error handling. I set up network interceptors so that if an API request fails due to an expired session or a network timeout, the application gracefully handles the error, displaying a user-friendly toast notification rather than crashing the interface.

**To Insert:**

- Insert a **Code Snippet** showing a custom React Hook or a `zustand` store used for fetching data.
- Insert a **Diagram** showing the Client-Server data fetching architecture (Component -> Zustand/Hook -> API Route).

---

### **Day 17: 09/09/2025**

#### **Title:** Authentication UI Development

**Description:**
I designed and developed the critical user interfaces for the authentication flows. I built visually appealing Login and Registration pages, heavily utilizing the custom UI component library I created earlier. I integrated these forms with the NextAuth client-side functions to trigger secure sessions. To provide the best possible user experience, I added instant client-side form validation using 'react-hook-form' combined with Zod resolvers (`@hookform/resolvers/zod`). This integration means that the frontend uses the exact same validation schemas as the backend, providing users with instant, real-time feedback (like "Password is too short") as they type, long before the form is even submitted to the server.

**To Insert:**

- Insert a screenshot of the fully designed **Login Page** in the browser.
- Insert a screenshot of the **Registration Page** showing form validation error messages in real-time.

---

### **Day 18: 10/09/2025**

#### **Title:** Partner Dashboard Layout

**Description:**
I focused on designing and implementing the structural layout for the Partner Dashboard, a dedicated area for restaurant owners to manage their day-to-day operations. I built a highly responsive sidebar navigation system that collapses cleanly on mobile devices, alongside a persistent top header that clearly indicates which restaurant profile is currently active. The main content area was configured with basic placeholder statistics cards to visualize future sales data. Crucially, I integrated the frontend layout with the Next.js middleware, ensuring that if a regular customer attempts to navigate to this dashboard URL, they are immediately detected via their JWT role token and safely redirected back to the home page.

**To Insert:**

- Insert a screenshot of the **Partner Dashboard Layout** in the browser (showing the sidebar and header).
- Insert a **Code Snippet** of the Dashboard Layout component.

---

### **Day 19: 11/09/2025**

#### **Title:** Platform Navigation & Layout

**Description:**
Today, I worked on the overarching layout of the public, customer-facing platform. I developed the main navigation bar, which serves as the primary anchor for the user experience. This included placing the dynamic platform logo, building an interactive search bar for quickly finding restaurants, and implementing a dropdown menu for the user's profile and settings. I spent significant time ensuring the layout was fully responsive. Using Tailwind CSS, I programmed the navigation bar to smoothly transition from a sprawling desktop view into a compact, mobile-friendly hamburger menu, which required managing local React state to handle the opening and closing of the mobile drawer smoothly.

**To Insert:**

- Insert a screenshot of the customer **Navigation Bar** on a Desktop view.
- Insert a screenshot of the **Mobile Menu** opened on a simulated mobile view.

---

### **Day 20: 12/09/2025**

#### **Title:** Home Page Implementation

**Description:**
On the final day of this phase, I began bringing the platform to life by developing the main customer Home Page. I implemented a dynamic, visually striking hero section designed to immediately engage users, complete with a search interface for finding nearby food options. I integrated the frontend components with the restaurant-fetching APIs, displaying a beautiful, responsive grid of available restaurants using our standardized Card components. To elevate the interface and give it a truly premium feel, I applied subtle CSS micro-animations and smooth transition effects using the 'framer-motion' library, ensuring that cards gracefully animate into view as the user scrolls down the page.

**To Insert:**

- Insert a screenshot of the finished **Home Page** showing the hero section and the restaurant cards.
- Insert a **Code Snippet** demonstrating the usage of `framer-motion` (e.g., `<motion.div>`) to animate the restaurant cards.

```typescript

"use client";
import { motion } from 'framer-motion';
export function RestaurantCard({ restaurant }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      whileHover={{ scale: 1.02 }}
      className="bg-white rounded-lg shadow-md overflow-hidden cursor-pointer"
    >
      <img src={restaurant.image} alt={restaurant.name} className="w-full h-48 object-cover" />
      <div className="p-4">
        <h3 className="text-xl font-bold">{restaurant.name}</h3>
        <p className="text-gray-500">{restaurant.category}</p>
      </div>
    </motion.div>
  );
}

```
