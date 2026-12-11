# Post-Test Operational Adjustments Design Spec

**Date:** 2026-12-11  
**Status:** Approved by User after Live Testing  

## Summary of 7 Approved Operational Enhancements
1. **Revert Approved Restaurant Modification Requests (`ModificationStatus.REVERTED`):**
   - Both City Admins (for their city) and Regional Admins (for their region) can click **Revert to Previous** on `APPROVED` modification requests (`PATCH /api/admin/modification-requests/[id]` with `action: 'REVERT'`, mandatory `note`).
   - Atomically restores `originalData` (including `operatingHours` if modified) onto the live `Restaurant` or `MenuItem`, or sets newly added `NEW_MENU_ITEM` back to `approvalStatus: 'REJECTED', isVisible: false`, records `revertedAt`, `revertedByAdminId`, `revertReason`, notifies the owner, and logs `MOD_REQUEST_REVERTED`.
2. **Timed & Permanent User Bans with Visible Ban Details:**
   - Adds `bannedAt`, `banExpiresAt` (`null` = forever), `banReason`, `bannedByAdminId` on `User`.
   - Ban modal in `/admin/users` & `UserDetailsModal` offers duration choices (`24h`, `3d`, `7d`, `30d`, `custom`, `permanent`) + mandatory reason.
   - Auto-unbans seamlessly when `banExpiresAt <= now` on login or admin inspection.
   - Displays a prominent **Ban Details Card** (duration/expiry, reason, banning admin, timestamp) in `UserDetailsModal` and Users directory, plus ban expiry & reason context on `/login`.
3. **Dedicated Suspended Couriers Tab (`/admin/couriers`):**
   - Top tabs: **Active Fleet** | **Suspended Couriers** | **Applications** | **Delivery Pricing**.
   - Lists every suspended courier in scope with reason, date, city, appeals, history/logs viewer, and 1-click Reinstate.
4. **Customizable Distance Zones, Neutral Regional Wording & Embed Delivery Pricing Under Couriers:**
   - Every zone's label and max km (including Zone 1 `0 -> X km`, Zone 2 `X -> Y km`, Zone 3 `Y -> Z km`) is freely configurable with live range labels.
   - Removes hardcoded `"Turkey"` / `"Save Turkey Default"` labels in favor of neutral global/regional wording (`Region Default`, `Zone 1 (Nearest)`, `Zone 2 (Mid-Range)`, `Zone 3 (Extended)`).
   - Embeds the Delivery Pricing panel as a tab under `/admin/couriers`, removes the standalone `Pricing` link from `AdminNavShell`, and redirects `/admin/pricing` to `/admin/couriers?tab=pricing`.
5. **Full Bidirectional Pyramid Admin Ticketing (`GLOBAL` ↔ `REGION` ↔ `CITY`):**
   - Global Super Admins can open direct `ADMIN_INTERNAL` tickets with any active Regional or City Admin.
   - Regional Admins can open direct `ADMIN_INTERNAL` tickets with Super Admins (upward) AND any subordinate City Admin in their region (downward).
   - City Admins receive an **Inbox (From Supervisors)** tab alongside **Sent** in `/admin/support`.
   - Adds 1-click **"Message Admin"** action from Audit Logs rows (`/admin/support?contactAdminId=<id>`).
6. **Restaurant Daily Opening Mode (`autoOpenEnabled` vs Manual Open):**
   - Adds `autoOpenEnabled Boolean @default(true)` and `manualOpenDate String?` (`YYYY-MM-DD` in restaurant local timezone) on `Restaurant`.
   - When `autoOpenEnabled: false`, store stays closed daily until the owner presses **Open Store Now** in Partner Portal, then stays open until scheduled closing time or manual close.
   - Enforced in `isRestaurantOpenNow()`, `POST /api/checkout`, `GET /api/rescue`, and storefront status badges.
7. **Admin-Only Partner & Courier Portal Activity Logs (`PortalActivityLog`):**
   - Immutable `portal_activity_logs` table tracking partner and courier actions (orders, early close/manual open, menu, rescue, offers, review replies, courier online/offline, deliveries, PIN handoffs).
   - Exposed strictly to City Admins (own cities), Regional Admins (region), and Global Super Admins (read-only oversight) inside `/admin/restaurants` and `/admin/couriers` — never visible to partners, couriers, or customers.
