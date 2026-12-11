// Order Detail API - Get or update a specific order (strictly authenticated & authorized)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { canAccessRegion } from '@/lib/admin-jurisdiction';
import { canAdminAccessCity, requireAdmin, requireOperationalAdmin } from '@/lib/admin-auth';
import {
  emitOrderEvent,
  isValidOrderTransitionForDeliveryType,
} from '@/lib/services/order-status';
import {
  cancelOrderWithRefund,
  OrderCancellationError,
  recomputeOrderGroupStatus,
} from '@/lib/services/order-cancellation';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

interface RouteParams {
  params: Promise<{ orderId: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { orderId } = await params;
    if (!orderId) {
      return NextResponse.json({ error: 'Order ID required' }, { status: 400 });
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            ownerId: true,
            address: true,
            city: true,
            latitude: true,
            longitude: true,
            phone: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        courier: {
          select: {
            id: true,
            name: true,
            phone: true,
            courierProfile: {
              select: {
                vehicleType: true,
                currentLatitude: true,
                currentLongitude: true,
                rating: true,
              },
            },
          },
        },
        items: {
          select: {
            id: true,
            menuItemId: true,
            nightlyRescueItemId: true,
            name: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            selectedOptions: true,
            specialInstructions: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Strict RBAC & ownership check
    const isCustomer = order.customerId === session.user.id;
    const isRestaurantOwner = order.restaurant.ownerId === session.user.id;
    const isAssignedCourier = order.courierId === session.user.id;

    let isAuthorizedAdmin = false;
    if (session.user.role === 'ADMIN') {
      const adminUser = await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { adminJurisdiction: true },
      });
      isAuthorizedAdmin = canAccessRegion(adminUser?.adminJurisdiction, order.restaurant.city);
    }

    if (!isCustomer && !isRestaurantOwner && !isAssignedCourier && !isAuthorizedAdmin) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Payment-gated & role-gated Rescue Handoff PIN exposure:
    // ONLY visible to the Customer (and authorized Admin), NEVER to the Courier or Restaurant staff,
    // and NEVER exposed until payment is COMPLETED (or CASH) and order is non-terminal-negative.
    const canRevealRescuePin =
      order.isRescueOrder &&
      (isCustomer || isAuthorizedAdmin) &&
      (order.paymentMethod === 'CASH' || order.paymentStatus === 'COMPLETED') &&
      order.status !== 'CANCELLED' &&
      order.status !== 'REFUNDED';

    const rescueClaims = canRevealRescuePin
      ? await prisma.nightlyRescueClaim.findMany({
          where: { orderId: order.id },
          select: { pickupCode: true, status: true, quantity: true },
        })
      : [];

    const uniquePickupCodes = canRevealRescuePin
      ? Array.from(
          new Set(
            [
              order.handoffPin,
              ...rescueClaims.map((c) => c.pickupCode),
            ].filter((code): code is string => Boolean(code))
          )
        )
      : [];

    return NextResponse.json({
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        serviceFee: order.serviceFee,
        tax: order.tax,
        tip: order.tip,
        discount: order.discount,
        couponCode: order.couponCode,
        total: order.total,
        currency: order.currency,
        deliveryType: order.deliveryType,
        deliveryAddress: order.deliveryAddress,
        deliveryApartment: order.deliveryApartment,
        deliveryCity: order.deliveryCity,
        deliveryLatitude: order.deliveryLatitude,
        deliveryLongitude: order.deliveryLongitude,
        deliveryInstructions: order.deliveryInstructions,
        estimatedPrepTime: order.estimatedPrepTime,
        estimatedDeliveryTime: order.estimatedDeliveryTime,
        actualPickupTime: order.actualPickupTime,
        actualDeliveryTime: order.actualDeliveryTime,
        cancellationReason: order.cancellationReason,
        cancelledAt: order.cancelledAt,
        isRescueOrder: order.isRescueOrder,
        handoffPin: canRevealRescuePin ? (order.handoffPin ?? uniquePickupCodes[0] ?? null) : null,
        pickupCodes: uniquePickupCodes,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        restaurant: {
          id: order.restaurant.id,
          name: order.restaurant.name,
          slug: order.restaurant.slug,
          address: order.restaurant.address,
          city: order.restaurant.city,
          latitude: order.restaurant.latitude,
          longitude: order.restaurant.longitude,
          phone: order.restaurant.phone,
        },
        customer: order.customer,
        courier: order.courier
          ? {
              id: order.courier.id,
              name: order.courier.name,
              phone: order.courier.phone,
              vehicleType: order.courier.courierProfile?.vehicleType ?? null,
              latitude: order.courier.courierProfile?.currentLatitude ?? null,
              longitude: order.courier.courierProfile?.currentLongitude ?? null,
              rating: order.courier.courierProfile?.rating ?? 5.0,
            }
          : null,
        items: order.items,
        statusHistory: order.statusHistory,
      },
    });
  } catch (error) {
    console.error('[Orders GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch order' }, { status: 500 });
  }
}

const updateOrderSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { orderId } = await params;
    const body = await request.json();
    const validation = updateOrderSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { status, note } = validation.data;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: { select: { ownerId: true, city: true, name: true } } },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    let isAuthorizedAdmin = false;
    if (session.user.role === 'ADMIN') {
      const authResult = await requireAdmin();
      if (!authResult.ok) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
      }
      const opCheck = requireOperationalAdmin(authResult.ctx);
      if (!opCheck.ok) {
        return NextResponse.json({ error: opCheck.error }, { status: opCheck.status });
      }
      isAuthorizedAdmin = canAdminAccessCity(authResult.ctx, order.restaurant.city);
    }

    const isRestaurantOwner = order.restaurant.ownerId === session.user.id;
    const isAssignedCourier = order.courierId === session.user.id;

    if (!isAuthorizedAdmin && !isRestaurantOwner && !isAssignedCourier) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Disallow raw REFUNDED status mutations via generic PATCH — must use dedicated refund flow
    if (status === 'REFUNDED') {
      return NextResponse.json(
        { error: 'Refunds must be processed through the dedicated admin refund endpoint.' },
        { status: 400 }
      );
    }

    const actorRole = isAuthorizedAdmin
      ? 'ADMIN'
      : isRestaurantOwner
        ? 'RESTAURANT_OWNER'
        : 'COURIER';
    const deliveryType = order.deliveryType === 'PICKUP' ? 'PICKUP' : 'DELIVERY';

    // Enforce delivery-type-aware order status state machine
    if (!isValidOrderTransitionForDeliveryType(order.status, status, deliveryType, actorRole)) {
      return NextResponse.json(
        { error: `Invalid transition from ${order.status} to ${status}` },
        { status: 400 }
      );
    }

    // Route all cancellations through unified cancelOrderWithRefund (inventory + Stripe refund + courier release)
    if (status === 'CANCELLED') {
      if (actorRole === 'COURIER') {
        return NextResponse.json(
          { error: 'Couriers must use the dedicated courier portal release/cancellation flow.' },
          { status: 403 }
        );
      }
      const outcome = await cancelOrderWithRefund({
        orderId,
        actorId: session.user.id,
        actorRole,
        reason: note || 'Cancelled',
        autoRefundStripe: true,
        releaseStock: true,
        clearPrePickupCourier: true,
        notifyCustomer: true,
        notifyRestaurant: actorRole === 'ADMIN',
      });
      if (actorRole === 'RESTAURANT_OWNER') {
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_ORDER_CANCELLED',
          summary: `Cancelled order #${order.orderNumber} (from ${order.status})${note ? ` — ${note}` : ''}`,
          restaurantId: order.restaurantId,
          orderId: order.id,
          city: order.restaurant.city,
          metadata: {
            orderNumber: order.orderNumber,
            fromStatus: order.status,
            note: note || null,
            refundId: outcome.refundId ?? null,
          },
          ipAddress: getClientIP(request),
        });
      }
      return NextResponse.json({
        success: true,
        refundId: outcome.refundId,
        order: outcome.order,
      });
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status,
          ...(status === 'PICKED_UP' && { actualPickupTime: new Date() }),
          ...(status === 'DELIVERED' && { actualDeliveryTime: new Date() }),
          statusHistory: {
            create: {
              status,
              note: note || `Status updated to ${status}`,
              changedBy: session.user.id,
            },
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} updated`,
          message: `${order.restaurant.name}: Your order is now ${status.replace(/_/g, ' ').toLowerCase()}.`,
          region: order.restaurant.city,
          data: { orderId: order.id, status, url: `/tracking/${order.id}` },
        },
      });

      await recomputeOrderGroupStatus(tx, order.orderGroupId);

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: updatedOrder.id,
      restaurantId: order.restaurantId,
      status,
      note,
      timestamp: new Date().toISOString(),
    });

    if (actorRole === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_ORDER_STATUS_UPDATED',
        summary: `Updated order #${order.orderNumber} from ${order.status} to ${status}${note ? ` (${note})` : ''}`,
        restaurantId: order.restaurantId,
        orderId: order.id,
        city: order.restaurant.city,
        metadata: {
          orderNumber: order.orderNumber,
          fromStatus: order.status,
          toStatus: status,
          note: note || null,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, order: updatedOrder });
  } catch (error) {
    if (error instanceof OrderCancellationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('[Orders PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
