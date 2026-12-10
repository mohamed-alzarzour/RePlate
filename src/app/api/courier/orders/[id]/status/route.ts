// API Route: PATCH /api/courier/orders/[id]/status - Courier pre-pickup release, delivery progression & post-pickup not-delivered reporting
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent, isValidOrderTransition } from '@/lib/services/order-status';

const courierStatusSchema = z.object({
  status: z.enum(['RELEASE', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED', 'CANCELLED']),
  note: z.string().trim().max(300).optional(),
});

const PRE_PICKUP_STATUSES = new Set<OrderStatus>([
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
]);

const POST_PICKUP_STATUSES = new Set<OrderStatus>([
  'PICKED_UP',
  'ON_THE_WAY',
]);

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

    const actionStatus = parsed.data.status;
    const note = parsed.data.note?.trim() || '';

    if (actionStatus === 'RELEASE' && note.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a short reason for releasing this assignment.' },
        { status: 400 }
      );
    }

    if (actionStatus === 'CANCELLED' && note.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a reason explaining why this order could not be delivered.' },
        { status: 400 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { id: true, name: true, city: true, ownerId: true } },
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

    const now = new Date();

    // Pre-pickup assignment release: keeps order active & returns it to available courier queue
    if (actionStatus === 'RELEASE') {
      if (!PRE_PICKUP_STATUSES.has(order.status)) {
        return NextResponse.json(
          {
            error:
              'Order has already been picked up and cannot be released back to the queue.',
          },
          { status: 400 }
        );
      }

      const releasedOrder = await prisma.$transaction(async (tx) => {
        const updated = await tx.order.update({
          where: { id: orderId },
          data: {
            courierId: null,
            statusHistory: {
              create: {
                status: order.status,
                note: `Courier released assignment before pickup: ${note}`,
                changedBy: session.user.id,
              },
            },
          },
        });

        if (order.restaurant.ownerId) {
          await tx.notification.create({
            data: {
              userId: order.restaurant.ownerId,
              type: 'ORDER_UPDATE',
              title: `Courier Reassignment — Order ${order.orderNumber}`,
              message: `Assigned courier released order ${order.orderNumber} before pickup (${note}). The order remains active and available for another courier.`,
              region: order.restaurant.city,
              data: {
                orderId: order.id,
                status: order.status,
                url: '/restaurant/dashboard?tab=orders',
              },
            },
          });
        }

        return updated;
      });

      emitOrderEvent({
        type: 'status_updated',
        orderId: releasedOrder.id,
        restaurantId: order.restaurant.id,
        status: releasedOrder.status,
        note: `Courier released assignment before pickup: ${note}`,
        timestamp: now.toISOString(),
      });

      return NextResponse.json({
        success: true,
        released: true,
        order: {
          id: releasedOrder.id,
          status: releasedOrder.status,
          courierId: null,
        },
      });
    }

    const nextStatus = actionStatus as OrderStatus;

    // Courier cannot cancel an order they have not picked up yet
    if (nextStatus === 'CANCELLED' && PRE_PICKUP_STATUSES.has(order.status)) {
      return NextResponse.json(
        {
          error:
            "You have not picked up this order yet. Use 'Release Order' so another courier can deliver it.",
        },
        { status: 400 }
      );
    }

    const valid =
      nextStatus === 'CANCELLED'
        ? POST_PICKUP_STATUSES.has(order.status)
        : isValidOrderTransition(order.status, nextStatus) ||
          (order.status === 'PREPARING' && nextStatus === 'PICKED_UP');

    if (!valid) {
      return NextResponse.json(
        { error: `Cannot move order from ${order.status} to ${nextStatus}` },
        { status: 400 }
      );
    }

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
          ...(nextStatus === 'CANCELLED' && {
            cancelledAt: now,
            cancelledBy: session.user.id,
            cancellationReason: note,
          }),
          statusHistory: {
            create: {
              status: nextStatus,
              note:
                note ||
                `Courier marked order ${nextStatus.replace(/_/g, ' ').toLowerCase()}`,
              changedBy: session.user.id,
            },
          },
        },
      });

      if (nextStatus === 'DELIVERED') {
        await tx.courierProfile.upsert({
          where: { userId: session.user.id },
          update: {
            totalDeliveries: { increment: 1 },
            ...(order.restaurant.city ? { city: order.restaurant.city } : {}),
          },
          create: {
            userId: session.user.id,
            city: order.restaurant.city || null,
            totalDeliveries: 1,
            isAvailable: true,
          },
        });
      }

      const notifMessages: Record<'PICKED_UP' | 'ON_THE_WAY' | 'DELIVERED' | 'CANCELLED', string> = {
        PICKED_UP: `Your courier picked up your order from ${order.restaurant.name}.`,
        ON_THE_WAY: `Your order from ${order.restaurant.name} is on the way! Watch live on the map.`,
        DELIVERED: `Your order from ${order.restaurant.name} has been delivered. Enjoy your meal!`,
        CANCELLED: `Delivery could not be completed for order ${order.orderNumber}: ${note}`,
      };

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title:
            nextStatus === 'CANCELLED'
              ? `Order ${order.orderNumber} — Not Delivered`
              : `Order ${order.orderNumber} — ${nextStatus.replace(/_/g, ' ')}`,
          message: notifMessages[actionStatus],
          region: order.restaurant.city,
          data: { orderId: order.id, status: nextStatus, url: `/tracking/${order.id}` },
        },
      });

      if (nextStatus === 'CANCELLED' && order.restaurant.ownerId) {
        await tx.notification.create({
          data: {
            userId: order.restaurant.ownerId,
            type: 'ORDER_UPDATE',
            title: `Delivery Failed — Order ${order.orderNumber}`,
            message: `Courier reported order ${order.orderNumber} could not be delivered: ${note}`,
            region: order.restaurant.city,
            data: { orderId: order.id, status: nextStatus, url: '/restaurant/dashboard?tab=orders' },
          },
        });
      }

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: updatedOrder.id,
      restaurantId: order.restaurant.id,
      status: nextStatus,
      note: note || undefined,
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
