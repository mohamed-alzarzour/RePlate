// API Route: PATCH /api/restaurant/orders/[id] - State-machine validated partner order status update
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent, isValidOrderTransition } from '@/lib/services/order-status';
import { releaseOrderInventory } from '@/lib/services/order-inventory';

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

    if (session.user.role !== 'ADMIN' && order.restaurant.ownerId !== session.user.id) {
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
    if (!isValidOrderTransition(order.status, nextStatus)) {
      return NextResponse.json(
        { error: `Invalid status transition from ${order.status} to ${nextStatus}` },
        { status: 400 }
      );
    }

    const now = new Date();
    const updatedOrder = await prisma.$transaction(async (tx) => {
      if (nextStatus === 'CANCELLED') {
        await releaseOrderInventory(
          tx,
          order.id,
          order.items,
          validated.data.note || 'Cancelled by restaurant',
          now
        );
      }

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status: nextStatus,
          ...(nextStatus === 'DELIVERED' && {
            actualDeliveryTime: now,
            ...(order.paymentMethod === 'CASH' ? { paymentStatus: 'COMPLETED' } : {}),
          }),
          ...(nextStatus === 'PICKED_UP' && { actualPickupTime: now }),
          ...(nextStatus === 'CANCELLED' && {
            cancelledAt: now,
            cancelledBy: session.user.id,
            cancellationReason: validated.data.note || 'Cancelled by restaurant',
          }),
          statusHistory: {
            create: {
              status: nextStatus,
              note: validated.data.note || `Updated by ${order.restaurant.name}`,
              changedBy: session.user.id,
            },
          },
        },
      });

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

    return NextResponse.json({
      success: true,
      order: {
        id: updatedOrder.id,
        status: updatedOrder.status,
      },
    });
  } catch (error) {
    console.error('[RestaurantOrders PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
