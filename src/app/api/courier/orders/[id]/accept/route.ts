// API Route: POST /api/courier/orders/[id]/accept - Atomic race-safe delivery acceptance
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent } from '@/lib/services/order-status';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden — Courier role required' }, { status: 403 });
    }

    const { id: orderId } = await params;

    const assigned = await prisma.$transaction(async (tx) => {
      // Atomic claim: ONLY succeeds if courierId is STILL null
      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          courierId: null,
          deliveryType: 'DELIVERY',
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        data: {
          courierId: session.user.id,
        },
      });

      if (claimed.count === 0) {
        return null;
      }

      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          restaurant: { select: { id: true, name: true, city: true } },
          courier: {
            select: {
              id: true,
              name: true,
              phone: true,
              courierProfile: {
                select: { vehicleType: true, currentLatitude: true, currentLongitude: true },
              },
            },
          },
        },
      });

      if (!order) return null;

      await tx.courierProfile.upsert({
        where: { userId: session.user.id },
        update: order.restaurant.city ? { city: order.restaurant.city } : {},
        create: {
          userId: session.user.id,
          city: order.restaurant.city || null,
          isAvailable: true,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: order.status,
          note: `Courier ${session.user.name || 'Driver'} accepted the delivery`,
          changedBy: session.user.id,
        },
      });

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: `Courier Assigned — ${order.orderNumber}`,
          message: `${session.user.name || 'Your courier'} is heading to ${order.restaurant.name} to pick up your order.`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: `/tracking/${order.id}` },
        },
      });

      return order;
    });

    if (!assigned) {
      return NextResponse.json(
        { error: 'Order is no longer available or has already been claimed by another courier.' },
        { status: 409 }
      );
    }

    emitOrderEvent({
      type: 'courier_assigned',
      orderId: assigned.id,
      restaurantId: assigned.restaurant.id,
      courier: {
        id: session.user.id,
        name: assigned.courier?.name || session.user.name || 'Courier',
        phone: assigned.courier?.phone ?? null,
        vehicleType: assigned.courier?.courierProfile?.vehicleType ?? null,
        latitude: assigned.courier?.courierProfile?.currentLatitude ?? null,
        longitude: assigned.courier?.courierProfile?.currentLongitude ?? null,
      },
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      message: 'Delivery accepted!',
      orderId: assigned.id,
    });
  } catch (error) {
    console.error('[Courier Accept POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to accept delivery' }, { status: 500 });
  }
}
