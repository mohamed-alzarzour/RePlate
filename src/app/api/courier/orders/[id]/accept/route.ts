// API Route: POST /api/courier/orders/[id]/accept - Atomic city-isolated, race-safe delivery acceptance
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent } from '@/lib/services/order-status';
import { areCitiesMatching } from '@/lib/city-match';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const MAX_CONCURRENT_ACTIVE_DELIVERIES = 3;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER') {
      return NextResponse.json(
        {
          error:
            session.user.role === 'ADMIN'
              ? 'Administrators cannot self-accept courier deliveries. Use Reassign Courier inside Admin Orders instead.'
              : 'Forbidden — Courier role required',
        },
        { status: 403 }
      );
    }

    const { id: orderId } = await params;

    // Strict courier readiness, city isolation, and concurrent delivery cap checks
    {
      const profile = await prisma.courierProfile.findUnique({
        where: { userId: session.user.id },
        select: { city: true, isAvailable: true },
      });

      if (!profile || !profile.isAvailable) {
        return NextResponse.json(
          { error: 'You must switch Online (Available) before accepting delivery orders.' },
          { status: 400 }
        );
      }

      if (!profile.city || !profile.city.trim()) {
        return NextResponse.json(
          { error: 'Please set your operating city before accepting delivery orders.' },
          { status: 400 }
        );
      }

      const targetOrder = await prisma.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          deliveryType: true,
          deliveryCity: true,
          restaurant: { select: { id: true, name: true, city: true } },
        },
      });

      if (!targetOrder) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404 });
      }

      const orderCity = targetOrder.restaurant?.city || targetOrder.deliveryCity;
      if (orderCity && !areCitiesMatching(orderCity, profile.city)) {
        return NextResponse.json(
          {
            error: `This order is in ${orderCity}, which is outside your operating city (${profile.city}).`,
          },
          { status: 403 }
        );
      }

      const activeCount = await prisma.order.count({
        where: {
          courierId: session.user.id,
          status: {
            in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'],
          },
        },
      });

      if (activeCount >= MAX_CONCURRENT_ACTIVE_DELIVERIES) {
        return NextResponse.json(
          {
            error: `You already have ${activeCount} active deliveries (max ${MAX_CONCURRENT_ACTIVE_DELIVERIES}). Complete an active order before accepting another.`,
          },
          { status: 409 }
        );
      }
    }

    const now = new Date();
    const assigned = await prisma.$transaction(async (tx) => {
      // Atomic claim: ONLY succeeds if courierId is STILL null & payment isn't still PROCESSING
      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          courierId: null,
          deliveryType: 'DELIVERY',
          paymentStatus: { not: 'PROCESSING' },
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        data: {
          courierId: session.user.id,
          courierAssignedAt: now,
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

      // Ensure courier profile exists without overwriting an existing operating city
      await tx.courierProfile.upsert({
        where: { userId: session.user.id },
        update: {},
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
      timestamp: now.toISOString(),
    });

    await recordPortalActivity({
      actorId: session.user.id,
      actorRole: 'COURIER',
      action: 'COURIER_ORDER_ACCEPTED',
      summary: `Accepted delivery for order #${assigned.orderNumber} from ${assigned.restaurant.name}`,
      restaurantId: assigned.restaurant.id,
      orderId: assigned.id,
      city: assigned.restaurant.city,
      metadata: {
        orderNumber: assigned.orderNumber,
        restaurantName: assigned.restaurant.name,
      },
      ipAddress: getClientIP(request),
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
