// Audit Logging Utility - Log critical admin actions (IMMUTABLE - NO UPDATES/DELETES)
import 'server-only';
import { prisma } from '@/infrastructure/database/prisma/client';

export const ALL_AUDIT_ACTIONS = [
  'ADMIN_CREATED',
  'ADMIN_UPDATED',
  'ADMIN_REVOKED',
  'USER_BANNED',
  'USER_UNBANNED',
  'USER_ROLE_CHANGED',
  'USER_SUSPENDED',
  'USER_REINSTATED',
  'USER_EMAIL_VERIFIED',
  'USER_SESSIONS_REVOKED',
  'ORDER_REFUNDED',
  'ORDER_PARTIAL_REFUNDED',
  'ORDER_CANCELLED',
  'ORDER_REACTIVATED',
  'ORDER_EDITED',
  'ORDER_STATUS_CHANGED',
  'ORDER_COURIER_REASSIGNED',
  'ORDER_DISPUTE_RESOLVED',
  'RESTAURANT_APPROVED',
  'RESTAURANT_REJECTED',
  'RESTAURANT_SUSPENDED',
  'RESTAURANT_REINSTATED',
  'RESTAURANT_CREATED_BY_ADMIN',
  'RESTAURANT_EDITED_BY_ADMIN',
  'RESTAURANT_OWNER_TRANSFERRED',
  'MENU_ITEM_CREATED_BY_ADMIN',
  'MENU_ITEM_EDITED_BY_ADMIN',
  'TICKET_ASSIGNED',
  'TICKET_RESOLVED',
  'TICKET_CLOSED',
  'TICKET_ESCALATED',
  'TICKET_MESSAGE_SENT',
  'TICKET_TRIAGED',
  'REVIEW_HIDDEN',
  'REVIEW_RESTORED',
  'COUPON_CREATED',
  'COUPON_UPDATED',
  'COUPON_DELETED',
  'OFFER_CREATED',
  'OFFER_UPDATED',
  'OFFER_DELETED',
  'COURIER_APPLICATION_APPROVED',
  'COURIER_APPLICATION_REJECTED',
  'COURIER_APPLICATION_INFO_REQUESTED',
  'COURIER_SUSPENDED',
  'COURIER_REINSTATED',
  'COURIER_CITY_CHANGE_APPROVED',
  'COURIER_CITY_CHANGE_REJECTED',
  'COURIER_RESIGNATION_APPROVED',
  'COURIER_RESIGNATION_REJECTED',
  'DELIVERY_PRICING_UPDATED',
  'SETTINGS_CHANGED',
  'SYSTEM_BROADCAST_SENT',
  'MENU_ITEM_REMOVED',
  'MOD_REQUEST_APPROVED',
  'MOD_REQUEST_REJECTED',
  'MOD_REQUEST_CHANGES_REQUESTED',
  'MOD_REQUEST_REVERTED',
] as const;

export type AuditAction = (typeof ALL_AUDIT_ACTIONS)[number];

export type TargetType =
  | 'USER'
  | 'ORDER'
  | 'RESTAURANT'
  | 'TICKET'
  | 'MENU_ITEM'
  | 'COUPON'
  | 'OFFER'
  | 'SYSTEM'
  | 'MOD_REQUEST'
  | 'COURIER_APPLICATION'
  | 'COURIER_REQUEST'
  | 'DELIVERY_PRICING'
  | 'REVIEW';

interface AuditLogParams {
  action: AuditAction;
  adminId: string;
  adminScopeRegion?: string | null;
  targetId: string;
  targetType: TargetType;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function createAuditLog({
  action,
  adminId,
  adminScopeRegion,
  targetId,
  targetType,
  details = {},
  ipAddress,
}: AuditLogParams): Promise<void> {
  try {
    const inferredRegion =
      adminScopeRegion !== undefined
        ? adminScopeRegion
        : typeof details.city === 'string'
          ? details.city
          : null;
    await prisma.auditLog.create({
      data: {
        action,
        adminId,
        ...(inferredRegion ? { adminScopeRegion: inferredRegion } : {}),
        targetId,
        targetType,
        details: details as object,
        ipAddress,
      },
    });
  } catch (error) {
    console.error('[AuditLog] Failed to create log:', error instanceof Error ? error.message : 'Unknown');
  }
}

export function getClientIP(input: Headers | Request): string {
  const headers = input instanceof Headers ? input : input.headers;
  const cfIp = headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
  return 'unknown';
}
