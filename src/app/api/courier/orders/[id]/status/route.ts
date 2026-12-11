// API Route: PATCH /api/courier/orders/[id]/status - Courier pre-pickup release, PIN-verified rescue delivery & post-pickup dispute reporting
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent, isValidOrderTransition } from '@/lib/services/order-status';
import { recomputeOrderGroupStatus } from '@/lib/services/order-cancellation';
import { normalizePickupCode } from '@/lib/rescue-utils';
import { areCitiesMatching } from '@/lib/city-match';
import { getEffectiveAdminCities, resolveAdminTier } from '@/lib/admin-hierarchy';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const courierStatusSchema = z.object({
  status: z.enum(['RELEASE', 'PICKED_UP', 'ON_THE_WAY', 'DELIVERED', 'CANCELLED']),
  note: z.string().trim().max(300).optional(),
  handoffPin: z.string().trim().max(16).optional(),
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
    const rawHandoffPin = parsed.data.handoffPin?.trim() || '';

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

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        order.restaurant.city,
        'update courier delivery status'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (order.courierId !== session.user.id) {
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
            courierAssignedAt: null,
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

      if (session.user.role === 'COURIER') {
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'COURIER',
          action: 'COURIER_ORDER_RELEASED',
          summary: `Released pre-pickup delivery for order #${order.orderNumber} back to queue: ${note}`,
          restaurantId: order.restaurant.id,
          orderId: order.id,
          city: order.restaurant.city,
          metadata: { orderNumber: order.orderNumber, reason: note },
          ipAddress: getClientIP(request),
        });
      }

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

    // PIN-Verified Nightly Rescue Delivery Gate:
    // Couriers MUST enter the customer's 6-digit handoff PIN to complete a Nightly Rescue delivery (zero courier self-bypass).
    let verifiedRescuePin: string | null = null;
    if (nextStatus === 'DELIVERED' && order.isRescueOrder && session.user.role !== 'ADMIN') {
      if (!rawHandoffPin) {
        return NextResponse.json(
          {
            error:
              'Customer 6-digit Rescue PIN is required to complete delivery of a Nightly Rescue order. Ask the customer for their PIN or contact City Admin support if their phone is unavailable.',
          },
          { status: 400 }
        );
      }
      const normalizedSubmitted = normalizePickupCode(rawHandoffPin);
      if (!normalizedSubmitted) {
        return NextResponse.json(
          { error: 'Invalid Rescue PIN format. Expected 6 digits (e.g. RP-482910 or 482910).' },
          { status: 400 }
        );
      }

      let expectedRaw = order.handoffPin || null;
      if (!expectedRaw) {
        const claimDelegate = prisma.nightlyRescueClaim as
          | { findFirst?: typeof prisma.nightlyRescueClaim.findFirst }
          | undefined;
        if (claimDelegate?.findFirst) {
          const fallbackClaim = await claimDelegate.findFirst({
            where: { orderId: order.id, pickupCode: { not: null } },
            select: { pickupCode: true },
          });
          expectedRaw = fallbackClaim?.pickupCode ?? null;
        }
      }

      const normalizedExpected = expectedRaw ? normalizePickupCode(expectedRaw) : null;
      if (!normalizedExpected || normalizedSubmitted !== normalizedExpected) {
        return NextResponse.json(
          {
            error:
              'Incorrect Customer Rescue PIN. Please double-check the 6-digit PIN with the customer.',
          },
          { status: 400 }
        );
      }
      verifiedRescuePin = normalizedSubmitted;
    }

    // Lookup local City/Regional Admins to notify on post-pickup delivery dispute (best-effort)
    let disputeAdminIds: string[] = [];
    if (nextStatus === 'CANCELLED') {
      const userFindMany = (prisma.user as { findMany?: typeof prisma.user.findMany } | undefined)
        ?.findMany;
      if (userFindMany) {
        const allAdmins = await userFindMany({
          where: { role: 'ADMIN', isActive: true },
          select: {
            id: true,
            name: true,
            email: true,
            adminTier: true,
            adminScopeRegion: true,
            supervisorId: true,
            adminJurisdiction: true,
            isActive: true,
          },
        });
        if (Array.isArray(allAdmins)) {
          disputeAdminIds = allAdmins
            .filter((adm) => {
              const tier = resolveAdminTier(adm);
              if (tier === 'GLOBAL') return false;
              const cities = getEffectiveAdminCities(adm, allAdmins, 'region');
              return cities.some((c) => areCitiesMatching(c, order.restaurant.city));
            })
            .map((a) => a.id);
        }
      }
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
            disputeStatus: 'PENDING_REVIEW',
          }),
          statusHistory: {
            create: {
              status: nextStatus,
              note: verifiedRescuePin
                ? `Nightly Rescue delivery verified via customer PIN ${verifiedRescuePin}`
                : note ||
                  `Courier marked order ${nextStatus.replace(/_/g, ' ').toLowerCase()}`,
              changedBy: session.user.id,
            },
          },
        },
      });

      // Mark rescue claims PICKED_UP on PIN-verified delivery, or CANCELLED on failed delivery
      const claimDelegate = tx.nightlyRescueClaim as
        | { updateMany?: typeof tx.nightlyRescueClaim.updateMany }
        | undefined;
      if (order.isRescueOrder && claimDelegate?.updateMany) {
        if (nextStatus === 'DELIVERED') {
          await claimDelegate.updateMany({
            where: { orderId: order.id, status: { in: ['PENDING', 'CONFIRMED'] } },
            data: { status: 'PICKED_UP', pickedUpAt: now },
          });
        } else if (nextStatus === 'CANCELLED') {
          await claimDelegate.updateMany({
            where: { orderId: order.id, status: { in: ['PENDING', 'CONFIRMED'] } },
            data: {
              status: 'CANCELLED',
              cancelledAt: now,
              cancellationReason: note || 'Courier could not complete delivery',
            },
          });
        }
      }

      // Increment totalDeliveries WITHOUT overwriting courierProfile.city!
      if (nextStatus === 'DELIVERED') {
        await tx.courierProfile.upsert({
          where: { userId: session.user.id },
          update: {
            totalDeliveries: { increment: 1 },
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
        DELIVERED: verifiedRescuePin
          ? `Your Nightly Rescue order from ${order.restaurant.name} has been delivered and PIN-verified. Enjoy your meal!`
          : `Your order from ${order.restaurant.name} has been delivered. Enjoy your meal!`,
        CANCELLED: `Delivery could not be completed for order ${order.orderNumber}: ${note}. Local City Admin support has been alerted to review and assist you.`,
      };

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title:
            nextStatus === 'CANCELLED'
              ? `Order ${order.orderNumber} — Not Delivered (Under Review)`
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

      // Notify area City/Regional Admins immediately so post-pickup failed deliveries enter dispute review
      for (const adminId of disputeAdminIds) {
        await tx.notification.create({
          data: {
            userId: adminId,
            type: 'SYSTEM',
            title: `Delivery Dispute Review Needed — #${order.orderNumber}`,
            message: `Courier reported post-pickup delivery failure for #${order.orderNumber} (${order.restaurant.name}, ${order.restaurant.city}): ${note}`,
            region: order.restaurant.city,
            data: { orderId: order.id, disputeStatus: 'PENDING_REVIEW', url: '/admin/orders' },
          },
        });
      }

      await recomputeOrderGroupStatus(tx, order.orderGroupId);

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: updatedOrder.id,
      restaurantId: order.restaurant.id,
      status: nextStatus,
      note: verifiedRescuePin
        ? `PIN-verified rescue delivery (${verifiedRescuePin})`
        : note || undefined,
      timestamp: now.toISOString(),
    });

    if (session.user.role === 'COURIER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'COURIER',
        action:
          nextStatus === 'CANCELLED'
            ? 'COURIER_DELIVERY_FAILED_DISPUTE'
            : 'COURIER_DELIVERY_STATUS_UPDATED',
        summary:
          nextStatus === 'CANCELLED'
            ? `Reported post-pickup delivery failure for #${order.orderNumber}: ${note}`
            : verifiedRescuePin
              ? `Completed PIN-verified Nightly Rescue delivery for #${order.orderNumber} (${order.restaurant.name})`
              : `Marked order #${order.orderNumber} as ${nextStatus.replace(/_/g, ' ')} (${order.restaurant.name})`,
        restaurantId: order.restaurant.id,
        orderId: order.id,
        city: order.restaurant.city,
        metadata: {
          orderNumber: order.orderNumber,
          fromStatus: order.status,
          toStatus: nextStatus,
          pinVerified: Boolean(verifiedRescuePin),
          note: note || null,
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
    console.error('[Courier Status PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update delivery status' }, { status: 500 });
  }
}
