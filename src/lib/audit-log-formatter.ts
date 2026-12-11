/**
 * Rich Multi-Tier Audit Log Diff Engine & Human-Readable Formatter.
 * Shared safely between server-side admin mutation routes and the client-side AuditLogsViewer.
 */

export interface AuditFieldChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
}

export interface RichAuditDetailsInput {
  summary: string;
  entityName?: string | null;
  city?: string | null;
  reason?: string | null;
  changes?: AuditFieldChange[];
  metadata?: Record<string, unknown>;
}

export interface FormattedAuditChange {
  field: string;
  label: string;
  fromText: string;
  toText: string;
}

export interface FormattedAuditLogEntry {
  headline: string;
  summary: string;
  entityName: string | null;
  city: string | null;
  reason: string | null;
  changes: FormattedAuditChange[];
  highlights: Array<{ label: string; value: string }>;
  rawDetails: Record<string, unknown> | null;
}

const ACTION_HEADLINES: Record<string, string> = {
  ADMIN_CREATED: 'Administrator Account Created',
  ADMIN_UPDATED: 'Administrator Profile & Scope Updated',
  ADMIN_REVOKED: 'Administrator Privileges Revoked',
  USER_BANNED: 'User Account Banned',
  USER_UNBANNED: 'User Account Reinstated',
  USER_ROLE_CHANGED: 'User Account Role Changed',
  USER_SUSPENDED: 'User Account Suspended',
  USER_REINSTATED: 'User Account Reinstated',
  USER_EMAIL_VERIFIED: 'User Email Verification Updated',
  USER_SESSIONS_REVOKED: 'User Active Sessions Revoked',
  ORDER_REFUNDED: 'Order Refunded',
  ORDER_PARTIAL_REFUNDED: 'Order Partially Refunded',
  ORDER_CANCELLED: 'Order Cancelled by Admin',
  ORDER_REACTIVATED: 'Cancelled Order Reactivated by Admin',
  ORDER_EDITED: 'Order Updated by Admin',
  ORDER_STATUS_CHANGED: 'Order Status Force-Updated by Admin',
  ORDER_COURIER_REASSIGNED: 'Order Courier Unassigned / Reassigned',
  ORDER_DISPUTE_RESOLVED: 'Order Delivery Dispute Resolved',
  RESTAURANT_APPROVED: 'Restaurant Approved & Published',
  RESTAURANT_REJECTED: 'Restaurant Application Rejected',
  RESTAURANT_SUSPENDED: 'Restaurant Suspended',
  RESTAURANT_REINSTATED: 'Restaurant Reinstated',
  RESTAURANT_CREATED_BY_ADMIN: 'Restaurant Created Directly by Regional Admin',
  RESTAURANT_EDITED_BY_ADMIN: 'Restaurant Directly Edited by Regional Admin',
  RESTAURANT_OWNER_TRANSFERRED: 'Restaurant Ownership Transferred',
  MENU_ITEM_CREATED_BY_ADMIN: 'Menu Item Added Directly by Regional Admin',
  MENU_ITEM_EDITED_BY_ADMIN: 'Menu Item Directly Edited by Regional Admin',
  MENU_ITEM_REMOVED: 'Menu Item Removed by Admin',
  MOD_REQUEST_APPROVED: 'Restaurant Change Request Approved',
  MOD_REQUEST_REJECTED: 'Restaurant Change Request Rejected',
  MOD_REQUEST_CHANGES_REQUESTED: 'Changes Requested on Restaurant Update',
  MOD_REQUEST_REVERTED: 'Approved Restaurant Change Reverted to Previous Value',
  TICKET_ASSIGNED: 'Support Ticket Updated',
  TICKET_RESOLVED: 'Support Ticket Resolved',
  TICKET_CLOSED: 'Support Ticket Closed',
  TICKET_ESCALATED: 'Direct Admin Support Request Sent',
  TICKET_MESSAGE_SENT: 'Support Reply Sent',
  TICKET_TRIAGED: 'Unrouted Support Ticket Triaged by Governance',
  REVIEW_HIDDEN: 'Restaurant Review Hidden by Admin',
  REVIEW_RESTORED: 'Restaurant Review Restored by Admin',
  COUPON_CREATED: 'Discount Coupon Created',
  COUPON_UPDATED: 'Discount Coupon Updated',
  COUPON_DELETED: 'Discount Coupon Deleted',
  OFFER_CREATED: 'Promotional Offer Created',
  OFFER_UPDATED: 'Promotional Offer Updated',
  OFFER_DELETED: 'Promotional Offer Deleted',
  COURIER_APPLICATION_APPROVED: 'Courier Application Approved',
  COURIER_APPLICATION_REJECTED: 'Courier Application Rejected',
  COURIER_APPLICATION_INFO_REQUESTED: 'More Info Requested from Courier Applicant',
  COURIER_SUSPENDED: 'Courier Account Suspended',
  COURIER_REINSTATED: 'Courier Account Reinstated',
  COURIER_CITY_CHANGE_APPROVED: 'Courier Operating Area Change Approved',
  COURIER_CITY_CHANGE_REJECTED: 'Courier Operating Area Change Rejected',
  COURIER_RESIGNATION_APPROVED: 'Courier Resignation Approved',
  COURIER_RESIGNATION_REJECTED: 'Courier Resignation Rejected',
  DELIVERY_PRICING_UPDATED: 'Regional Delivery Pricing Updated',
  SETTINGS_CHANGED: 'Platform Settings Changed',
  SYSTEM_BROADCAST_SENT: 'Platform System Broadcast Sent',
};

function deepEqualValues(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === '')) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqualValues(v, b[i]));
  }
  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

export function formatValueForDisplay(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'None';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.length === 0 ? 'None' : value.map((item) => formatValueForDisplay(item)).join(', ');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * Compare a before/after snapshot across labeled fields and return only the modified ones.
 */
export function computeFieldChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  labels: Record<string, string>
): AuditFieldChange[] {
  const changes: AuditFieldChange[] = [];
  for (const [field, label] of Object.entries(labels)) {
    if (!(field in after)) continue;
    const oldVal = before[field];
    const newVal = after[field];
    if (!deepEqualValues(oldVal, newVal)) {
      changes.push({
        field,
        label,
        from: oldVal ?? null,
        to: newVal ?? null,
      });
    }
  }
  return changes;
}

/**
 * Build a clean, consistent JSON payload for Prisma AuditLog.details.
 */
export function buildRichAuditDetails(input: RichAuditDetailsInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    summary: input.summary,
  };
  if (input.entityName) payload.entityName = input.entityName;
  if (input.city) payload.city = input.city;
  if (input.reason) payload.reason = input.reason;
  if (input.changes && input.changes.length > 0) {
    payload.changes = input.changes;
  }
  if (input.metadata && Object.keys(input.metadata).length > 0) {
    payload.metadata = input.metadata;
  }
  return payload;
}

function asString(val: unknown): string | null {
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  return null;
}

/**
 * Format any AuditLog row (modern structured details OR legacy flat JSON)
 * into a rich, human-readable presentation model.
 */
export function formatAuditLogEntry(log: {
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown> | null;
}): FormattedAuditLogEntry {
  const d =
    log.details && typeof log.details === 'object' && !Array.isArray(log.details)
      ? log.details
      : {};

  const headline =
    ACTION_HEADLINES[log.action] ||
    log.action
      .toLowerCase()
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (m) => m.toUpperCase());

  const entityName =
    asString(d.entityName) ||
    asString(d.orderNumber) ||
    asString(d.restaurantName) ||
    asString(d.subject) ||
    asString(d.code) ||
    asString(d.title) ||
    asString(d.name) ||
    asString(d.email) ||
    null;

  const city = asString(d.city) || asString(d.region) || asString(d.targetCity) || null;
  const reason = asString(d.reason) || asString(d.note) || asString(d.adminNote) || null;

  // Structured changes if present
  const changes: FormattedAuditChange[] = [];
  if (Array.isArray(d.changes)) {
    for (const item of d.changes) {
      if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const field = asString(rec.field) || 'field';
        const label = asString(rec.label) || field;
        changes.push({
          field,
          label,
          fromText: formatValueForDisplay(rec.from),
          toText: formatValueForDisplay(rec.to),
        });
      }
    }
  } else if ('from' in d && 'to' in d && log.action === 'USER_ROLE_CHANGED') {
    changes.push({
      field: 'role',
      label: 'Account Role',
      fromText: formatValueForDisplay(d.from),
      toText: formatValueForDisplay(d.to),
    });
  } else if ('previousRole' in d && 'newRole' in d) {
    changes.push({
      field: 'role',
      label: 'Account Role',
      fromText: formatValueForDisplay(d.previousRole),
      toText: formatValueForDisplay(d.newRole),
    });
  }

  // Highlights from metadata or top-level legacy keys
  const highlights: Array<{ label: string; value: string }> = [];
  const meta =
    d.metadata && typeof d.metadata === 'object' && !Array.isArray(d.metadata)
      ? (d.metadata as Record<string, unknown>)
      : d;

  const highlightKeys: Array<[string, string]> = [
    ['orderNumber', 'Order #'],
    ['total', 'Amount (₺)'],
    ['stripeRefundId', 'Stripe Refund'],
    ['customerName', 'Customer'],
    ['restaurantName', 'Restaurant'],
    ['ownerEmail', 'Owner'],
    ['targetAdminName', 'Recipient Admin'],
    ['employeeNumber', 'Employee #'],
    ['adminTier', 'Admin Tier'],
    ['adminScopeRegion', 'Region'],
    ['newStatus', 'New Status'],
    ['priority', 'Priority'],
    ['discountType', 'Discount Type'],
    ['discountPercentage', 'Discount %'],
    ['vehicleType', 'Vehicle'],
    ['licensePlate', 'License Plate'],
    ['channel', 'Channel'],
  ];

  const seenHighlightLabels = new Set<string>();
  for (const [key, label] of highlightKeys) {
    const val = meta[key] ?? d[key];
    if (val !== undefined && val !== null && val !== '' && !seenHighlightLabels.has(label)) {
      seenHighlightLabels.add(label);
      highlights.push({
        label,
        value: key === 'total' && typeof val === 'number' ? `₺${val.toFixed(2)}` : formatValueForDisplay(val),
      });
    }
  }

  // Summary: prefer explicit recorded summary, otherwise synthesize a crisp human sentence
  let summary = asString(d.summary) || '';
  if (!summary) {
    switch (log.action) {
      case 'USER_ROLE_CHANGED':
        if (d.event === 'create_admin') {
          summary = `Created administrator account ${entityName || log.targetId} (${formatValueForDisplay(d.adminTier || 'CITY')})`;
        } else if (d.event === 'update_admin_profile') {
          summary = `Updated administrator profile for ${entityName || log.targetId}`;
        } else if (d.from && d.to) {
          summary = `Changed role for ${entityName || log.targetId} from ${formatValueForDisplay(d.from)} to ${formatValueForDisplay(d.to)}`;
        } else {
          summary = `Updated role privileges for ${entityName || log.targetId}`;
        }
        break;
      case 'USER_BANNED':
        summary = `Banned account ${entityName || log.targetId}${reason ? ` — ${reason}` : ''}`;
        break;
      case 'USER_UNBANNED':
        summary = `Reinstated account ${entityName || log.targetId}`;
        break;
      case 'RESTAURANT_APPROVED':
        summary = `Approved and published restaurant "${entityName || log.targetId}"${city ? ` in ${city}` : ''}`;
        break;
      case 'RESTAURANT_REJECTED':
        summary = `Rejected restaurant application "${entityName || log.targetId}"${reason ? ` — ${reason}` : ''}`;
        break;
      case 'RESTAURANT_SUSPENDED':
        summary = `Suspended restaurant "${entityName || log.targetId}"${reason ? ` — ${reason}` : ''}`;
        break;
      case 'RESTAURANT_REINSTATED':
        summary = `Reinstated restaurant "${entityName || log.targetId}"`;
        break;
      case 'ORDER_REFUNDED': {
        const totalTxt = typeof d.total === 'number' ? ` (₺${d.total.toFixed(2)})` : '';
        summary = `Processed refund for order ${entityName || log.targetId}${totalTxt}${d.restaurantName ? ` at ${String(d.restaurantName)}` : ''}`;
        break;
      }
      case 'ORDER_CANCELLED':
        summary = `Cancelled order ${entityName || log.targetId}${reason ? ` — ${reason}` : ''}`;
        break;
      case 'TICKET_ESCALATED':
        summary = `Sent direct admin support ticket "${entityName || log.targetId}"${d.targetAdminName ? ` to ${String(d.targetAdminName)}` : ''}`;
        break;
      case 'TICKET_RESOLVED':
      case 'TICKET_CLOSED':
      case 'TICKET_ASSIGNED':
        summary = `${headline}: "${entityName || log.targetId}"${d.newStatus ? ` → ${String(d.newStatus)}` : ''}`;
        break;
      case 'COUPON_CREATED':
      case 'COUPON_UPDATED':
      case 'COUPON_DELETED':
        summary = `${headline}: ${entityName || log.targetId}`;
        break;
      case 'OFFER_CREATED':
      case 'OFFER_UPDATED':
      case 'OFFER_DELETED':
        summary = `${headline}: "${entityName || log.targetId}"`;
        break;
      default:
        summary = entityName
          ? `${headline} on ${entityName}${city ? ` (${city})` : ''}`
          : `${headline} (${log.targetType} ${log.targetId})`;
    }
  }

  return {
    headline,
    summary,
    entityName,
    city,
    reason,
    changes,
    highlights,
    rawDetails: Object.keys(d).length > 0 ? d : null,
  };
}
