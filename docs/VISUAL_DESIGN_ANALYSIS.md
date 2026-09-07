# RePlate — Complete Visual Identity & UI/UX Design Analysis

---

## A. Project Visual Analysis

### What RePlate Is

RePlate is a **multi-restaurant food rescue and delivery platform** built with Next.js 16, React 19, Tailwind CSS 4, Prisma 7, and PostgreSQL. Its unique differentiator is the **Nightly Rescue** system — a food waste reduction program where restaurants list surplus food at discounted prices during late-night hours (9 PM – 2 AM). The platform supports three distinct roles:

| Role | Internal Name | Purpose |
|---|---|---|
| **Normal User** (Customer) | `CUSTOMER` | Browse restaurants, order food, claim rescue deals, track orders |
| **Partner** (Restaurant Owner) | `RESTAURANT_OWNER` | Manage restaurant, menu, orders, rescue mode, analytics |
| **Admin** | `ADMIN` | System management, approvals, support, regional administration |

### Current Visual System Assessment

#### What Works Well

- **Design token system**: Well-structured `globals.css` with CSS custom properties for colors, radii, and dark mode support
- **Component library started**: Reusable Button (with CVA variants), Card, and Input components exist
- **Animation foundation**: Framer Motion is used consistently for transitions and hover effects
- **Icon system**: Lucide React provides a cohesive icon set
- **Inter font**: Good choice for a production food platform — clean, highly readable

#### What Needs Improvement

| Issue | Details | Impact |
|---|---|---|
| **No logo** | Currently uses a `🍽️` emoji as the brand mark | Unprofessional; kills brand recognition |
| **Inconsistent color usage** | Tailwind utility colors (`green-500`, `bg-blue-500`, `text-red-600`) used alongside design tokens | Visual fragmentation across pages |
| **Hardcoded colors** | Inline styles like `style={{ backgroundColor: '#F75C03' }}` bypass the design system | Maintenance nightmare; dark mode breaks |
| **No typography scale** | Font sizes are ad-hoc (`text-xl`, `text-2xl`, `text-4xl`) without semantic meaning | Inconsistent hierarchy |
| **Partner dashboard isolation** | The dashboard page uses a completely independent sidebar layout with mock data | Feels like a separate app |
| **Admin dashboard density** | The 836-line AdminDashboard crams stats, approvals, requests, and orders into tab views without visual hierarchy | Overwhelming for administrators |
| **Support chat is basic** | Minimal chat layout without ticket metadata sidebar, canned responses, or visual priority indicators | Doesn't feel like a production support tool |
| **Role color confusion** | Admin uses red, Partner uses orange, Customer uses green — but these colors conflict with semantic status colors (red = error, orange = warning) | Users may misread role badges as warnings/errors |
| **No empty states** | Missing empty state illustrations for zero-data scenarios | Dead-end UX |
| **Dark mode incomplete** | Tokens exist in CSS but most components use hardcoded `bg-white`, `text-gray-900` | Dark mode is non-functional in practice |
| **Regional admin has no UI** | The `adminJurisdiction` field exists in schema but has no filter/badge/scope UI | Admins can't understand their regional scope |

---

## B. Recommended UI/UX Direction

### Design Philosophy: "Warm Sustainability"

RePlate's visual identity should communicate **three core values**:

1. **Trust & Reliability** — Users are ordering food; they need to trust the platform
2. **Environmental Purpose** — The Nightly Rescue feature is a social mission, not just a discount
3. **Warmth & Appetite** — Food platforms must evoke appetite appeal without being garish

### Visual Personality

| Attribute | Direction | Reasoning |
|---|---|---|
| **Mood** | Warm, purposeful, clean | Food + sustainability = warm greens, not cold tech blues |
| **Density** | Spacious for Customer; dense-but-organized for Partner/Admin | Different cognitive loads per role |
| **Motion** | Purposeful micro-animations, not decorative | Status changes, transitions, hover feedback |
| **Shapes** | Rounded (16px radius default) | Approachable, food-friendly, modern |
| **Shadows** | Subtle, warm-tinted | Depth without heaviness |
| **Photography** | Full-bleed food imagery on Customer; icons on Admin | Appetite appeal vs. operational clarity |

---

## C. Design System

### Color System

> Colors are organized into **semantic layers** rather than role-specific palettes. All three roles share the same token system, with role differentiation achieved through layout and density, not color.

#### Core Palette

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--primary` | `hsl(152, 57%, 38%)` — **Eucalyptus Green** | `hsl(152, 50%, 48%)` | CTAs, active states, brand identity |
| `--primary-hover` | `hsl(152, 57%, 32%)` | `hsl(152, 50%, 42%)` | Hover on primary elements |
| `--primary-subtle` | `hsl(152, 45%, 95%)` | `hsl(152, 30%, 15%)` | Active nav items, selected states |
| `--secondary` | `hsl(20, 90%, 52%)` — **Tangerine** | `hsl(20, 85%, 58%)` | Rescue/deals, secondary actions |
| `--secondary-hover` | `hsl(20, 90%, 45%)` | `hsl(20, 85%, 50%)` | Hover on secondary elements |
| `--secondary-subtle` | `hsl(20, 80%, 96%)` | `hsl(20, 40%, 14%)` | Rescue section backgrounds |
| `--accent` | `hsl(45, 93%, 50%)` — **Amber Gold** | `hsl(45, 90%, 55%)` | Highlights, premium features, stars |

**Why Eucalyptus Green?** The current green (`hsl(142, 76%, 36%)`) is too saturated and neon-like — it strains the eyes on large surfaces. Eucalyptus Green is deeper, more sophisticated, and pairs better with food photography. It also communicates sustainability without looking like a recycling app.

**Why Tangerine?** The current "Burnt Orange" is used inconsistently (hardcoded `#F75C03`). Tangerine is warm, appetizing, and creates strong contrast with the primary green. It becomes the visual signature for the Nightly Rescue feature.

#### Neutral Palette

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--bg-primary` | `hsl(40, 20%, 99%)` | `hsl(220, 20%, 10%)` | Page background |
| `--bg-secondary` | `hsl(40, 15%, 96%)` | `hsl(220, 18%, 13%)` | Section backgrounds, sidebars |
| `--bg-tertiary` | `hsl(40, 10%, 93%)` | `hsl(220, 15%, 16%)` | Inset areas, code blocks |
| `--surface` | `hsl(0, 0%, 100%)` | `hsl(220, 18%, 14%)` | Cards, modals, popovers |
| `--surface-hover` | `hsl(40, 10%, 97%)` | `hsl(220, 15%, 17%)` | Card hover state |
| `--text-primary` | `hsl(220, 25%, 12%)` | `hsl(40, 15%, 95%)` | Headings, primary text |
| `--text-secondary` | `hsl(220, 10%, 44%)` | `hsl(220, 10%, 60%)` | Body text, descriptions |
| `--text-tertiary` | `hsl(220, 8%, 62%)` | `hsl(220, 8%, 48%)` | Captions, timestamps |
| `--text-disabled` | `hsl(220, 5%, 75%)` | `hsl(220, 5%, 35%)` | Disabled text |
| `--border-primary` | `hsl(220, 15%, 90%)` | `hsl(220, 15%, 20%)` | Card borders, dividers |
| `--border-secondary` | `hsl(220, 10%, 95%)` | `hsl(220, 10%, 16%)` | Subtle separators |

**Why warm neutrals?** Pure grays (`hsl(0, 0%, X)`) feel clinical. Adding a slight warm tint (hue 40 for light mode, 220 for dark mode) creates a more inviting feeling appropriate for a food platform.

#### Semantic/Status Colors

| Token | Color | Usage |
|---|---|---|
| `--success` | `hsl(152, 60%, 42%)` | Delivered, approved, completed, active |
| `--success-subtle` | `hsl(152, 50%, 94%)` | Success backgrounds |
| `--warning` | `hsl(38, 92%, 50%)` | Pending, preparing, low stock, approaching expiry |
| `--warning-subtle` | `hsl(38, 80%, 95%)` | Warning backgrounds |
| `--error` | `hsl(0, 72%, 55%)` | Cancelled, rejected, failed, urgent |
| `--error-subtle` | `hsl(0, 60%, 96%)` | Error backgrounds |
| `--info` | `hsl(210, 70%, 52%)` | In-progress, informational, system messages |
| `--info-subtle` | `hsl(210, 60%, 95%)` | Info backgrounds |

#### Interaction States

| State | Approach |
|---|---|
| **Hover** | Darken by 6% lightness + subtle shadow elevation |
| **Active/Pressed** | Darken by 10% lightness + scale(0.98) |
| **Focus** | 2px ring with `--primary` at 40% opacity, 2px offset |
| **Selected** | `--primary-subtle` background + `--primary` left border or accent |
| **Disabled** | 40% opacity, cursor-not-allowed |

---

### Typography System

#### Font Stack

| Role | Font | Reasoning |
|---|---|---|
| **Primary (UI)** | **Inter** | Already in use; excellent for data-heavy interfaces, wide language support |
| **Display/Headings** | **Inter** (weight 700–800) | Keeping one font family reduces load; Inter's heavier weights are distinct enough |
| **Monospace** | **JetBrains Mono** | Order numbers, IDs, prices — clear differentiation from body text |

#### Type Scale

| Token | Size | Weight | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|---|
| `--text-display` | 36px / 2.25rem | 800 | 1.1 | -0.025em | Hero headings |
| `--text-h1` | 28px / 1.75rem | 700 | 1.2 | -0.02em | Page titles |
| `--text-h2` | 22px / 1.375rem | 700 | 1.25 | -0.015em | Section headings |
| `--text-h3` | 18px / 1.125rem | 600 | 1.3 | -0.01em | Card titles, subsection heads |
| `--text-h4` | 16px / 1rem | 600 | 1.4 | 0 | Group labels |
| `--text-body` | 15px / 0.9375rem | 400 | 1.6 | 0 | Body text, descriptions |
| `--text-body-sm` | 13px / 0.8125rem | 400 | 1.5 | 0.005em | Secondary text, table cells |
| `--text-caption` | 12px / 0.75rem | 500 | 1.4 | 0.01em | Labels, badges, timestamps |
| `--text-overline` | 11px / 0.6875rem | 600 | 1.3 | 0.08em | Section overlines (uppercase) |
| `--text-stat` | 32px / 2rem | 700 | 1.1 | -0.02em | Dashboard statistics numbers |
| `--text-price` | Varies | 700 | 1 | -0.01em | Prices — uses tabular-nums |
| `--text-button` | 14px / 0.875rem | 600 | 1 | 0.01em | Button labels |
| `--text-nav` | 14px / 0.875rem | 500 | 1 | 0 | Navigation items |

---

### Spacing Scale

Based on a **4px base unit** with a geometric progression:

| Token | Value | Usage |
|---|---|---|
| `--space-1` | 4px | Icon gaps, tiny padding |
| `--space-2` | 8px | Inline element spacing |
| `--space-3` | 12px | Small component padding |
| `--space-4` | 16px | Standard padding, form gaps |
| `--space-5` | 20px | Medium spacing |
| `--space-6` | 24px | Card padding, section gaps |
| `--space-8` | 32px | Large spacing, section margins |
| `--space-10` | 40px | Page section spacing |
| `--space-12` | 48px | Major section breaks |
| `--space-16` | 64px | Hero/banner padding |

---

### Border Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-sm` | 6px | Badges, tags, small elements |
| `--radius-md` | 10px | Buttons, inputs, dropdowns |
| `--radius-lg` | 14px | Cards, modals |
| `--radius-xl` | 20px | Large cards, hero elements |
| `--radius-2xl` | 28px | Feature cards, promotional elements |
| `--radius-full` | 9999px | Avatars, pills, toggles |

---

### Shadow System

| Token | Value | Usage |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.04)` | Subtle lift (buttons, inputs) |
| `--shadow-md` | `0 2px 8px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)` | Cards at rest |
| `--shadow-lg` | `0 4px 16px rgba(0,0,0,0.08), 0 2px 4px rgba(0,0,0,0.04)` | Cards on hover, dropdowns |
| `--shadow-xl` | `0 8px 32px rgba(0,0,0,0.10), 0 4px 8px rgba(0,0,0,0.04)` | Modals, popovers |
| `--shadow-focus` | `0 0 0 3px hsla(152,57%,38%,0.25)` | Focus rings |

---

### Component Design Specifications

#### Buttons

| Variant | Style | Usage |
|---|---|---|
| **Primary** | Solid `--primary` bg, white text | Main CTAs: "Order Now", "Add to Cart", "Submit" |
| **Secondary** | `--primary-subtle` bg, `--primary` text | Secondary actions: "View All", "Cancel" |
| **Outline** | Transparent bg, `--border-primary` border | Tertiary actions: "Learn More" |
| **Ghost** | Transparent bg, subtle hover | Navigation, toolbar buttons |
| **Destructive** | Solid `--error` bg | "Delete", "Reject", "Cancel Order" |
| **Rescue** | Gradient `--secondary` to slightly lighter | Rescue-specific CTAs: "Claim Deal" |

Sizes: `sm` (32px h), `md` (40px h), `lg` (48px h), `xl` (56px h — hero only)

#### Cards

- Default: `--surface` bg, `--border-primary` 1px border, `--radius-lg`, `--shadow-md`
- Hover: `--surface-hover` bg, `--shadow-lg`, translateY(-2px)
- Interactive cards have a subtle left border accent on hover
- Restaurant cards use full-bleed top image with gradient overlay for text

#### Forms & Inputs

- Height: 44px (touch-friendly)
- Border: 1px `--border-primary`, 2px `--primary` on focus
- Label: `--text-caption` size, `--text-secondary` color, positioned above
- Error state: `--error` border + error message below in `--error` color
- Grouped inputs share `--radius-lg` on outer corners only

#### Tables (Admin/Partner)

- Header: `--bg-secondary` bg, `--text-caption` uppercase, `--text-tertiary` color
- Rows: Alternate `--surface` / `--bg-primary` for subtle striping
- Hover: `--primary-subtle` bg
- Border: Horizontal `--border-secondary` between rows
- Sticky header for scrollable tables

---

## D. Role-Based Design

### Customer Interface

```
+------------------------------------------+
|  [Logo] [Search............] [bell] [user]|  <- Top navbar (sticky, glass effect)
|  Home  Restaurants  Rescue               |
+------------------------------------------+
|                                          |
|          Full-width content              |  <- No sidebar; content-focused
|          Hero -> Categories ->           |
|          Restaurants -> Rescue           |
|                                          |
+------------------------------------------+
```

- **Navigation**: Top navbar only (no sidebar). Mobile: bottom tab bar with Home, Search, Rescue, Orders, Profile
- **Content width**: Max 1280px centered
- **Visual priority**: Food imagery first, information second
- **Rescue section**: Distinct warm background (`--secondary-subtle`) to visually separate from regular ordering
- **Order tracking**: Full-width timeline with map integration

### Partner Interface

```
+--------+---------------------------------+
|  Logo  |  [Restaurant Name] [bell] [user]|
|        +---------------------------------+
|  Nav   |                                 |
|  Items |        Main Content             |
|        |        Dashboard / Orders /     |
|        |        Menu / Settings          |
|        |                                 |
| ------ |                                 |
| Support|                                 |
| Logout |                                 |
+--------+---------------------------------+
```

- **Navigation**: Collapsible left sidebar (dark themed: `--text-primary` on `hsl(220, 20%, 10%)`)
- **Content width**: Fluid (sidebar + remaining space)
- **Top bar**: Shows restaurant name, rescue mode status indicator (pulsing dot), notifications
- **Visual priority**: Actionable data first (pending orders -> analytics -> settings)
- **Rescue Mode**: Prominent toggle in the top bar with real-time status

### Admin Interface

```
+------------------------------------------+
|  [Admin Panel] [Search...]  [bell] [user]|  <- Sticky header below main navbar
+------------------------------------------+
|  Overview | Restaurants | Requests | ... |  <- Tab navigation (scrollable)
+------------------------------------------+
|  [Region: Istanbul v]                    |  <- Region scope selector
|                                          |
|  +--------+ +--------+ +--------+       |
|  | Stat 1 | | Stat 2 | | Stat 3 |       |  <- KPI cards row
|  +--------+ +--------+ +--------+       |
|                                          |
|  Main content area with tables,          |
|  approval queues, support dashboard      |
|                                          |
+------------------------------------------+
```

- **Navigation**: Horizontal tabs below the main navbar (not a sidebar — admin panel shares the main app's navbar)
- **Content width**: Max 1400px (wider than customer, for tables)
- **Region selector**: Persistent badge/dropdown showing active jurisdiction
- **Visual priority**: KPI cards at top -> actionable queues -> historical data
- **Color accents**: Admin doesn't use red (which conflicts with error). Instead, uses `--info` blue for admin-specific highlights

---

## E. Logo Concept: "The Renewal Plate"

### Brand Name Analysis: "RePlate"

The name "RePlate" contains two powerful concepts:

1. **"Re-"** — Renewal, recycling, rescue, again (sustainability)
2. **"Plate"** — Food, dining, serving, nourishment

The name itself is a portmanteau that suggests **giving food a second life on a new plate**. This is the core metaphor the logo should capture.

### Recommended Concept

A **minimalist plate icon** with an integrated **circular arrow/refresh motif** that forms part of the plate's rim or sits within the plate as a subtle design element.

#### Why This Concept Works

| Criterion | How It's Met |
|---|---|
| **Communicates purpose** | A plate = food platform. The renewal element = rescue/sustainability |
| **Unique** | Unlike generic fork/knife logos used by every food delivery app |
| **Scalable** | Clean geometry works at 16px favicon and 200px+ hero |
| **Memorable** | Single, cohesive symbol rather than a complex illustration |
| **Works as icon alone** | The plate + renewal mark is self-contained |

#### Logo Variants Needed

1. **Icon Mark** — The plate symbol alone (for favicon, app icon, avatar)
2. **Horizontal Lockup** — Icon + "RePlate" wordmark (for navbar, email headers)
3. **Stacked Lockup** — Icon above "RePlate" (for splash screens, login pages)
4. **Monochrome** — Single-color version (for watermarks, receipts)

#### Color Application

- **Primary logo**: Eucalyptus Green plate + Tangerine accent on the renewal element
- **On dark backgrounds**: White plate + Tangerine accent
- **Monochrome**: Single color (green or white depending on background)

#### Typography in Wordmark

- **Inter Bold** (weight 700) or a custom geometric sans-serif
- The "Re" prefix visually connected — either through color differentiation (Tangerine "Re" + Green "Plate") or through a subtle weight change
- Letter-spacing: slightly tight (-0.02em) for a modern, compact feel

#### Design Direction Details

| Aspect | Decision | Reasoning |
|---|---|---|
| **Symbol** | Plate viewed from above with renewal arc | Directly represents "RePlate" — re-plating food |
| **Visual metaphor** | Circular plate with a small arc break that implies rotation/renewal | Subtler than a full recycling arrow; feels premium |
| **Shape language** | Circular, clean, geometric | Plates are round; circles are universal |
| **Level of abstraction** | Medium — recognizable as a plate, not photorealistic | Works at all sizes |
| **Works as icon alone?** | Yes — the primary use case | Favicon, mobile app icon, nav bar |
| **Horizontal version?** | Yes — icon left, wordmark right | Navbar, headers, emails |
| **Monochrome needed?** | Yes — single green or white | Receipts, watermarks, low-color contexts |
| **Light + dark backgrounds?** | Yes — green/orange on white; white/orange on dark | Mandatory for the dual-theme app |

---

## F. AI Logo Generation Prompts

### Prompt 1: Icon Only (Ready to Copy)

```
Design a professional, modern logo for "RePlate", a food delivery and food 
rescue platform. The logo should feature a minimal, geometric plate icon 
viewed from above as a clean circle, with a subtle integrated circular 
arrow or refresh arc forming part of the plate's rim — symbolizing food 
being given a second life. The renewal arc should feel organic and 
intentional, not like a generic recycling symbol.

Style: Flat vector, clean geometric shapes, minimal detail. The logo 
should work at both 16px (favicon) and 200px+ sizes. Use precise, 
balanced geometry with optical alignment.

Color palette: Primary plate shape in a deep eucalyptus green (#3D9B6B), 
with the renewal/arc accent element in warm tangerine orange (#E8601C). 
The two colors should feel harmonious and balanced — the green should 
dominate (approximately 70%) with the orange as an accent (approximately 
30%).

Composition: Centered, symmetrical, icon-only (no text in this version). 
The plate should be clearly recognizable as a plate — use a clean outer 
circle with a subtle inner circle or rim line. The renewal arc should 
integrate into the plate's rim or sit elegantly at one edge, suggesting 
motion and renewal without being overtly mechanical.

Background: Pure white (#FFFFFF), clean, no decorative elements, no 
patterns, no shadows, no gradients on the background.

What to avoid: Do not include forks, knives, spoons, or other utensils. 
Do not include food items. Do not include leaves or plant elements. Do 
not include text or letters. Do not include 3D effects, glossy 
reflections, or drop shadows on the icon itself. Do not include device 
mockups, business cards, or presentation contexts. Do not include 
recycling triangles. Do not make it look like a loading spinner. Keep 
the design elegant and restrained — this is a premium brand identity, 
not a clip art icon.

Rendering: Flat vector style with clean edges. No gradients within the 
icon unless they genuinely improve the design (if used, keep them subtle 
and limited to one element). The final result should look like it was 
designed by a professional brand agency for a well-funded technology 
startup.
```

### Prompt 2: Icon + Wordmark Lockup (Ready to Copy)

```
Design a professional horizontal logo lockup for "RePlate", a food 
delivery and food rescue platform. On the left, place a minimal 
geometric plate icon viewed from above — a clean circle with a subtle 
integrated circular arrow or refresh arc forming part of the plate's 
rim, symbolizing food renewal. To the right of the icon, place the 
wordmark "RePlate" in a modern, clean sans-serif typeface (similar to 
Inter or Helvetica Neue) at bold weight. The "Re" portion of the text 
should be in warm tangerine orange (#E8601C) and the "Plate" portion 
in deep eucalyptus green (#3D9B6B), or alternatively both in the green 
with only the icon arc accent in orange.

Style: Flat vector, clean geometry, professional branding. The icon 
and wordmark should feel balanced — the icon should be approximately 
the same height as the capital letters of the wordmark.

Color palette: Deep eucalyptus green (#3D9B6B) as primary, warm 
tangerine orange (#E8601C) as accent.

Background: Pure white, no decorations.

Avoid: Utensils, food items, leaves, 3D effects, mockups, overly 
complex details, generic clip art aesthetics.
```

---

## Additional Design Specifications

### Order Status Color Mapping

| Status | Color Token | Badge Style | Icon |
|---|---|---|---|
| PENDING | `--warning` | Solid yellow badge | `Clock` |
| CONFIRMED | `--info` | Solid blue badge | `CheckCircle` |
| PREPARING | `--info` | Pulsing blue badge | `ChefHat` / `Flame` |
| READY_FOR_PICKUP | `--success` | Solid green badge | `Package` |
| PICKED_UP | `--primary` | Solid green badge | `Truck` |
| ON_THE_WAY | `--primary` | Animated green badge | `MapPin` |
| DELIVERED | `--success` | Outlined green badge | `CheckCircle2` |
| CANCELLED | `--error` | Outlined red badge | `XCircle` |
| REFUNDED | `--text-tertiary` | Gray outlined badge | `RotateCcw` |

### Restaurant Card Anatomy

```
+------------------------------+
|  [Full-bleed Image]          |
|  +------+        +--------+  |
|  |Rescue|        | heart  |  |
|  +------+        +--------+  |
|  ~~~~ Gradient overlay ~~~~  |
+------------------------------+
|  Restaurant Name        star |
|  Italian | $$ | 2.1km        |
|  clock 25-40 min | truck fee |
|  [Order Now]                 |
+------------------------------+
```

### Support Interface Design

| Element | Customer's View | Admin's View |
|---|---|---|
| **Message bubbles** | User: right-aligned, `--primary-subtle` bg; Admin: left-aligned, `--surface` bg | Admin: right-aligned, `--info-subtle` bg; User: left-aligned, `--surface` bg |
| **System messages** | Center-aligned, `--text-tertiary`, no bubble | Center-aligned with icon, `--text-tertiary` |
| **Ticket status** | Simple badge under header | Full status workflow buttons |
| **User info** | Hidden (they know who they are) | Sidebar with user profile, order history, account details |
| **Priority** | Not shown | Color-coded left border on ticket list items |

### Regional Administration UI

**Recommendation**: Use a **scope selector** pattern rather than showing all regions simultaneously.

- **Region Selector**: Persistent dropdown in the admin header showing "Region: [City Name]"
- **Multi-region badge**: If admin has multiple jurisdictions, show them as pill badges: `[Istanbul] [Ankara] [All]`
- **Region filter pill**: In data tables, show a filterable region column with color-coded city badges
- **Unassigned regions**: Show in a prominent alert card on the admin overview with `--warning` accent

### Responsive Breakpoints

| Breakpoint | Width | Behavior |
|---|---|---|
| **Mobile** | < 640px | Single column, bottom tab nav (Customer), hamburger (Partner/Admin), full-screen modals |
| **Tablet** | 640–1024px | Two-column grids, collapsible sidebar, slide-over modals |
| **Laptop** | 1024–1400px | Full layout, expanded sidebar, inline modals |
| **Desktop** | > 1400px | Max-width container, spacious padding, side-by-side panels |

#### Mobile-Specific Adaptations

| Component | Desktop | Mobile |
|---|---|---|
| **Customer navbar** | Top bar with search | Bottom tab bar (5 tabs: Home, Search, Rescue, Orders, Profile) |
| **Partner sidebar** | 256px expanded | Bottom sheet navigation or hamburger drawer |
| **Admin tabs** | Horizontal tab bar | Scrollable horizontal tabs with overflow indicators |
| **Restaurant cards** | 3-4 column grid | Horizontal scroll rail or single column |
| **Support chat** | Side-by-side list + chat | Full-screen chat with back button to list |
| **Data tables** | Full table | Card list view with expandable details |
| **Modals** | Centered overlay | Full-screen or bottom sheet |
| **Filters** | Inline sidebar | Bottom sheet with "Apply" button |

### Accessibility Requirements

| Requirement | Implementation |
|---|---|
| **Color contrast** | All text meets WCAG 2.1 AA (4.5:1 for normal text, 3:1 for large text) |
| **Focus indicators** | 3px `--primary` ring with 2px offset on all interactive elements |
| **Touch targets** | Minimum 44x44px for all interactive elements |
| **Screen readers** | Semantic HTML + `aria-label` on icon-only buttons |
| **Status communication** | Never rely solely on color — always pair with icons and/or text |
| **Reduced motion** | Respect `prefers-reduced-motion` media query — disable Framer Motion animations |
| **Keyboard navigation** | Full tab order through all interactive elements; `Escape` closes modals |
| **Font scaling** | Use `rem` units; interface remains usable up to 200% zoom |
| **Error messages** | Inline beneath the relevant form field, not just a toast |
