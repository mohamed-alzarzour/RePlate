// API Route: POST /api/orders/[orderId]/cancel - Customer self-cancellation with atomic lock & real Stripe refund
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  cancelOrderWithRefund,
  OrderCancellationError,
} from '@/lib/services/order-cancellation';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const cancelSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { orderId } = await params;
    let reason = 'Cancelled by customer';
    try {
      const body = await request.json();
      const parsed = cancelSchema.safeParse(body);
      if (parsed.success && parsed.data.reason) {
        reason = parsed.data.reason;
      }
    } catch {
      // Optional body
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, customerId: true, restaurant: { select: { city: true } } },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const isAdminActor = order.customerId !== session.user.id;
    if (isAdminActor) {
      if (session.user.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const adminGuard = await requireScopedOperationalAdminForCity(
        order.restaurant?.city,
        'cancel customer orders'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    }

    const outcome = await cancelOrderWithRefund({
      orderId,
      actorId: session.user.id,
      actorRole: isAdminActor ? 'ADMIN' : 'CUSTOMER',
      reason,
      allowedStatuses: ['PENDING', 'CONFIRMED'],
      autoRefundStripe: true,
      releaseStock: true,
      clearPrePickupCourier: true,
      notifyCustomer: isAdminActor,
      notifyRestaurant: true,
    });

    if (isAdminActor) {
      await createAuditLog({
        action: 'ORDER_CANCELLED',
        adminId: session.user.id,
        adminScopeRegion: order.restaurant?.city || null,
        targetId: orderId,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Cancelled order ${outcome.order.orderNumber} via order cancel route`,
          entityName: outcome.order.orderNumber,
          city: order.restaurant?.city || null,
          reason,
        }),
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      success: true,
      message: outcome.refundId
        ? 'Order cancelled and card refund initiated successfully.'
        : 'Order cancelled successfully',
      refundId: outcome.refundId,
      order: outcome.order,
    });
  } catch (error) {
    if (error instanceof OrderCancellationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('[OrderCancel POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to cancel order' }, { status: 500 });
  }
}
