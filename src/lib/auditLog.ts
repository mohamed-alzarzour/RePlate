// Audit Logging Utility - Log critical admin actions (IMMUTABLE - NO UPDATES/DELETES)
import 'server-only';
import { prisma } from '@/infrastructure/database/prisma/client';

export type AuditAction =
  // User actions
  | 'USER_BANNED'
  | 'USER_UNBANNED'
  | 'USER_ROLE_CHANGED'
  | 'USER_SUSPENDED'
  | 'USER_REINSTATED'
  // Order actions
  | 'ORDER_REFUNDED'
  | 'ORDER_CANCELLED'
  | 'ORDER_EDITED'
  | 'ORDER_STATUS_CHANGED'
  // Restaurant actions
  | 'RESTAURANT_APPROVED'
  | 'RESTAURANT_REJECTED'
  | 'RESTAURANT_SUSPENDED'
  | 'RESTAURANT_REINSTATED'
  // Support ticket actions
  | 'TICKET_ASSIGNED'
  | 'TICKET_RESOLVED'
  | 'TICKET_CLOSED'
  | 'TICKET_ESCALATED'
  | 'TICKET_MESSAGE_SENT'
  // Coupon & Offer actions
  | 'COUPON_CREATED'
  | 'COUPON_UPDATED'
  | 'COUPON_DELETED'
  // System actions
  | 'SETTINGS_CHANGED'
  | 'MENU_ITEM_REMOVED'
  // Modification request actions
  | 'MOD_REQUEST_APPROVED'
  | 'MOD_REQUEST_REJECTED'
  | 'MOD_REQUEST_CHANGES_REQUESTED';

export type TargetType =
  | 'USER'
  | 'ORDER'
  | 'RESTAURANT'
  | 'TICKET'
  | 'MENU_ITEM'
  | 'COUPON'
  | 'SYSTEM'
  | 'MOD_REQUEST';

interface AuditLogParams {
  action: AuditAction;
  adminId: string;
  targetId: string;
  targetType: TargetType;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export async function createAuditLog({
  action,
  adminId,
  targetId,
  targetType,
  details = {},
  ipAddress,
}: AuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action,
        adminId,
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
