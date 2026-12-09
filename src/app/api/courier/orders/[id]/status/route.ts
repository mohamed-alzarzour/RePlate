// API Route: PATCH /api/courier/orders/[id]/status - Courier delivery progression
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent, isValidOrderTransition } from '@/lib/services/order-status';

const courierStatusSchema = z.object({
  status: z.enum(['PICKED_UP', 'ON_THE_WAY', 'DELIVERED']),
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
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id: orderId } = await params;
    const body = await request.json();
    const parsed = courierStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid status' },
        { status: 400 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { id: true, name: true, city: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (session.user.role !== 'ADMIN' && order.courierId !== session.user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You are not assigned to this delivery' },
        { status: 403 }
      );
    }

    const nextStatus = parsed.data.status as OrderStatus;
    // Allow courier to pick up from PREPARING/READY_FOR_PICKUP seamlessly if kitchen forgot to tap Ready
    const valid =
      isValidOrderTransition(order.status, nextStatus) ||
      (order.status === 'PREPARING' && nextStatus === 'PICKED_UP');

    if (!valid) {
      return NextResponse.json(
        { error: `Cannot move order from ${order.status} to ${nextStatus}` },
        { status: 400 }
      );
    }

    const now = new Date();
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: nextStatus,
          ...(nextStatus === 'PICKED_UP' && { actualPickupTime: now }),
          ...(nextStatus === 'DELIVERED' && {
            actualDeliveryTime: now,
            ...(order.paymentMethod === 'CASH' ? { paymentStatus: 'COMPLETED' } : {}),
          }),
          statusHistory: {
            create: {
              status: nextStatus,
              note: parsed.data.note || `Courier marked order ${nextStatus.replace(/_/g, ' ').toLowerCase()}`,
              changedBy: session.user.id,
            },
          },
        },
      });

      if (nextStatus === 'DELIVERED') {
        await tx.courierProfile.upsert({
          where: { userId: session.user.id },
          update: { totalDeliveries: { increment: 1 } },
          create: { userId: session.user.id, totalDeliveries: 1, isAvailable: true },
        });
      }

      const notifMessages: Record<'PICKED_UP' | 'ON_THE_WAY' | 'DELIVERED', string> = {
        PICKED_UP: `Your courier picked up your order from ${order.restaurant.name}.`,
        ON_THE_WAY: `Your order from ${order.restaurant.name} is on the way! Watch live on the map.`,
        DELIVERED: `Your order from ${order.restaurant.name} has been delivered. Enjoy your meal!`,
      };

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} — ${nextStatus.replace(/_/g, ' ')}`,
          message: notifMessages[parsed.data.status],
          region: order.restaurant.city,
          data: { orderId: order.id, status: nextStatus, url: `/tracking/${order.id}` },
        },
      });

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: updatedOrder.id,
      restaurantId: order.restaurant.id,
      status: nextStatus,
      note: parsed.data.note,
      timestamp: now.toISOString(),
    });

    return NextResponse.json({
      success: true,
      order: {
        id: updatedOrder.id,
        status: updatedOrder.status,
      },
    });
  } catch (error) {
    console.error('[Courier Status PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update delivery status' }, { status: 500 });
  }
}
