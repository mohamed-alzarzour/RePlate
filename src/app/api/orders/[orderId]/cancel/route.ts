// API Route: POST /api/orders/[orderId]/cancel - Customer self-cancellation before PREPARING
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

const cancelSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

const CANCELLABLE_STATUSES = new Set(['PENDING', 'CONFIRMED']);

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
      include: {
        restaurant: { select: { ownerId: true, name: true, city: true } },
        items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.customerId !== session.user.id && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!CANCELLABLE_STATUSES.has(order.status)) {
      return NextResponse.json(
        {
          error: `Orders cannot be self-cancelled once they are ${order.status.replace(/_/g, ' ').toLowerCase()}. Please contact support.`,
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const cancelled = await prisma.$transaction(async (tx) => {
      // Restore daily stock & rescue inventory atomically
      for (const item of order.items) {
        if (item.menuItemId && !item.nightlyRescueItemId) {
          await tx.menuItem.updateMany({
            where: { id: item.menuItemId, soldCount: { gte: item.quantity } },
            data: { soldCount: { decrement: item.quantity } },
          });
        }
        if (item.nightlyRescueItemId) {
          await tx.nightlyRescueItem.updateMany({
            where: { id: item.nightlyRescueItemId, quantityClaimed: { gte: item.quantity } },
            data: { quantityClaimed: { decrement: item.quantity } },
          });
          // Re-open SOLD_OUT rescue item if listing window is still open
          await tx.nightlyRescueItem.updateMany({
            where: {
              id: item.nightlyRescueItemId,
              status: 'SOLD_OUT',
              listingEndTime: { gt: now },
            },
            data: { status: 'ACTIVE' },
          });
        }
      }

      await tx.nightlyRescueClaim.updateMany({
        where: { orderId: order.id, status: { in: ['PENDING', 'CONFIRMED'] } },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancellationReason: reason,
        },
      });

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancelledBy: session.user.id,
          cancellationReason: reason,
          statusHistory: {
            create: {
              status: 'CANCELLED',
              note: reason,
              changedBy: session.user.id,
            },
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: order.restaurant.ownerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} Cancelled`,
          message: `Customer cancelled order ${order.orderNumber}: ${reason}`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
        },
      });

      return updatedOrder;
    });

    return NextResponse.json({
      success: true,
      message: 'Order cancelled successfully',
      order: cancelled,
    });
  } catch (error) {
    console.error('[OrderCancel POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to cancel order' }, { status: 500 });
  }
}
