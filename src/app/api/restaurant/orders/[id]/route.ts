// API Route: PATCH /api/restaurant/orders/[id] - State-machine validated partner order status update
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  emitOrderEvent,
  isValidOrderTransitionForDeliveryType,
} from '@/lib/services/order-status';
import {
  cancelOrderWithRefund,
  OrderCancellationError,
  recomputeOrderGroupStatus,
} from '@/lib/services/order-cancellation';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const updateOrderSchema = z.object({
  status: z.enum([
    'PENDING',
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'PICKED_UP',
    'ON_THE_WAY',
    'DELIVERED',
    'CANCELLED',
  ]),
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id: orderId } = await params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { id: true, ownerId: true, name: true, city: true } },
        items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        order.restaurant.city,
        'update restaurant order status'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (order.restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateOrderSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const nextStatus = validated.data.status as OrderStatus;
    const actorRole = session.user.role === 'ADMIN' ? 'ADMIN' : 'RESTAURANT_OWNER';
    const deliveryType = order.deliveryType === 'PICKUP' ? 'PICKUP' : 'DELIVERY';

    if (
      !isValidOrderTransitionForDeliveryType(order.status, nextStatus, deliveryType, actorRole)
    ) {
      return NextResponse.json(
        {
          error: `Invalid status transition from ${order.status} to ${nextStatus} for ${deliveryType.toLowerCase()} order`,
        },
        { status: 400 }
      );
    }

    // Route partner cancellations through unified cancel-with-refund + courier release service
    if (nextStatus === 'CANCELLED') {
      const outcome = await cancelOrderWithRefund({
        orderId,
        actorId: session.user.id,
        actorRole,
        reason: validated.data.note || `Cancelled by ${order.restaurant.name}`,
        allowedStatuses: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'],
        autoRefundStripe: true,
        releaseStock: true,
        clearPrePickupCourier: true,
        notifyCustomer: true,
        notifyRestaurant: false,
      });

      if (actorRole === 'ADMIN') {
        await createAuditLog({
          action: 'ORDER_CANCELLED',
          adminId: session.user.id,
          adminScopeRegion: order.restaurant.city,
          targetId: orderId,
          targetType: 'ORDER',
          details: buildRichAuditDetails({
            summary: `Cancelled order ${outcome.order.orderNumber} via partner order endpoint (${order.restaurant.name})`,
            entityName: outcome.order.orderNumber,
            city: order.restaurant.city,
            reason: validated.data.note || null,
          }),
          ipAddress: getClientIP(request),
        });
      } else {
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_ORDER_CANCELLED',
          summary: `Cancelled order #${outcome.order.orderNumber}${validated.data.note ? ` — ${validated.data.note}` : ''}`,
          restaurantId: order.restaurant.id,
          orderId: order.id,
          city: order.restaurant.city,
          metadata: {
            orderNumber: outcome.order.orderNumber,
            fromStatus: order.status,
            note: validated.data.note || null,
            refundId: outcome.refundId ?? null,
          },
          ipAddress: getClientIP(request),
        });
      }

      return NextResponse.json({
        success: true,
        refundId: outcome.refundId,
        releasedCourierId: outcome.releasedCourierId,
        order: {
          id: outcome.order.id,
          status: outcome.order.status,
          paymentStatus: outcome.order.paymentStatus,
        },
      });
    }

    const now = new Date();
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: nextStatus,
          ...(nextStatus === 'DELIVERED' && {
            actualDeliveryTime: now,
            ...(order.paymentMethod === 'CASH' ? { paymentStatus: 'COMPLETED' } : {}),
          }),
          ...(nextStatus === 'PICKED_UP' && { actualPickupTime: now }),
          statusHistory: {
            create: {
              status: nextStatus,
              note: validated.data.note || `Updated by ${order.restaurant.name}`,
              changedBy: session.user.id,
            },
          },
        },
      });

      // When a PICKUP order is handed over (DELIVERED), sync any CONFIRMED rescue claims to PICKED_UP
      if (nextStatus === 'DELIVERED' && deliveryType === 'PICKUP' && order.isRescueOrder) {
        const rescueClaimDelegate = tx.nightlyRescueClaim as
          | { updateMany?: typeof tx.nightlyRescueClaim.updateMany }
          | undefined;
        if (rescueClaimDelegate?.updateMany) {
          await rescueClaimDelegate.updateMany({
            where: { orderId: order.id, status: 'CONFIRMED' },
            data: { status: 'PICKED_UP', pickedUpAt: now },
          });
        }
      }

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} — ${nextStatus.replace(/_/g, ' ')}`,
          message: `${order.restaurant.name} updated your order status to ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
          region: order.restaurant.city,
          data: { orderId: order.id, status: nextStatus, url: `/tracking/${order.id}` },
        },
      });

      await recomputeOrderGroupStatus(tx, order.orderGroupId);

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: updatedOrder.id,
      restaurantId: order.restaurant.id,
      status: nextStatus,
      note: validated.data.note,
      timestamp: now.toISOString(),
    });

    if (actorRole === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_ORDER_STATUS_UPDATED',
        summary: `Updated order #${order.orderNumber} from ${order.status} to ${nextStatus}${validated.data.note ? ` (${validated.data.note})` : ''}`,
        restaurantId: order.restaurant.id,
        orderId: order.id,
        city: order.restaurant.city,
        metadata: {
          orderNumber: order.orderNumber,
          fromStatus: order.status,
          toStatus: nextStatus,
          note: validated.data.note || null,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      success: true,
      order: {
        id: updatedOrder.id,
        status: updatedOrder.status,
      },
    });
  } catch (error) {
    if (error instanceof OrderCancellationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('[RestaurantOrders PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
