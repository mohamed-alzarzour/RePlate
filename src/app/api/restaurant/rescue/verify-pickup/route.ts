// Partner Rescue Pickup PIN Verification API
// GET  /api/restaurant/rescue/verify-pickup?restaurantId=...  -> List recent & pending rescue claims (NEVER leaks plaintext PIN)
// POST /api/restaurant/rescue/verify-pickup { pickupCode, restaurantId? } OR { manualOverride: { orderNumber, phoneLast4, reason }, restaurantId? }
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { normalizePickupCode } from '@/lib/rescue-utils';
import { emitOrderEvent } from '@/lib/services/order-status';
import { recomputeOrderGroupStatus } from '@/lib/services/order-cancellation';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const verifySchema = z.union([
  z.object({
    pickupCode: z.string().trim().min(6, 'Enter a valid 6-digit pickup PIN').max(16),
    restaurantId: z.string().trim().min(1).optional(),
  }),
  z.object({
    restaurantId: z.string().trim().min(1).optional(),
    manualOverride: z.object({
      orderNumber: z.string().trim().min(3, 'Order number is required').max(64),
      phoneLast4: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'Enter the last 4 digits of the customer phone number'),
      reason: z.string().trim().min(5, 'Enter a reason (at least 5 characters)').max(300),
    }),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const restaurantId = request.nextUrl.searchParams.get('restaurantId');
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const claims = await prisma.nightlyRescueClaim.findMany({
      where: {
        claimedAt: { gte: since },
        status: { not: 'PENDING' }, // Exclude unpaid PROCESSING card drafts from counter queue
        rescueItem: {
          ...(restaurantId ? { restaurantId } : {}),
          ...(session.user.role === 'ADMIN'
            ? {}
            : { restaurant: { ownerId: session.user.id } }),
        },
      },
      include: {
        user: { select: { name: true, phone: true } },
        rescueItem: {
          select: {
            pickupWindowEnd: true,
            menuItem: { select: { name: true, imageUrl: true } },
            restaurant: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { claimedAt: 'desc' },
      take: 50,
    });

    const orderIds = Array.from(
      new Set(claims.map((c) => c.orderId).filter((id): id is string => Boolean(id)))
    );
    const linkedOrders =
      orderIds.length > 0 && typeof prisma.order?.findMany === 'function'
        ? await prisma.order.findMany({
            where: { id: { in: orderIds } },
            select: { id: true, orderNumber: true, deliveryType: true, currency: true },
          })
        : [];
    const orderById = new Map(linkedOrders.map((o) => [o.id, o]));

    // Security invariant: NEVER leak plaintext pickupCode to the partner UI!
    return NextResponse.json({
      success: true,
      claims: claims.map((c) => {
        const linked = c.orderId ? orderById.get(c.orderId) : undefined;
        return {
          id: c.id,
          pinMasked: 'RP-••••••',
          status: c.status,
          quantity: c.quantity,
          totalPrice: c.totalPrice,
          currency: linked?.currency || 'TRY',
          deliveryType: linked?.deliveryType || 'PICKUP',
          orderNumber: linked?.orderNumber || null,
          itemName: c.rescueItem.menuItem.name,
          customerName: c.user.name || 'Customer',
          customerPhone: c.user.phone || null,
          restaurantId: c.rescueItem.restaurant.id,
          restaurantName: c.rescueItem.restaurant.name,
          orderId: c.orderId,
          pickedUpAt: c.pickedUpAt?.toISOString() ?? null,
          createdAt: c.claimedAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    console.error('[RescueVerify GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load rescue pickups' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid verification payload' },
        { status: 400 }
      );
    }

    const now = new Date();
    const requestedRestaurantId = parsed.data.restaurantId;

    // Branch A: Audited Manual Counter Override (dead phone emergency for PICKUP rescue orders)
    if ('manualOverride' in parsed.data) {
      const { orderNumber, phoneLast4, reason } = parsed.data.manualOverride;
      const order = await prisma.order.findFirst({
        where: {
          orderNumber: { equals: orderNumber.trim(), mode: 'insensitive' },
          isRescueOrder: true,
          ...(requestedRestaurantId ? { restaurantId: requestedRestaurantId } : {}),
        },
        include: {
          customer: { select: { id: true, name: true, phone: true } },
          restaurant: { select: { id: true, ownerId: true, name: true, city: true } },
        },
      });

      if (!order) {
        return NextResponse.json(
          { error: `No Nightly Rescue order found matching #${orderNumber}.` },
          { status: 404 }
        );
      }

      const orderRescueClaims =
        typeof prisma.nightlyRescueClaim?.findMany === 'function'
          ? await prisma.nightlyRescueClaim.findMany({
              where: { orderId: order.id },
              include: {
                rescueItem: { include: { menuItem: { select: { name: true } } } },
              },
            })
          : [];

      if (session.user.role !== 'ADMIN' && order.restaurant.ownerId !== session.user.id) {
        return NextResponse.json(
          { error: 'This rescue order belongs to another restaurant.' },
          { status: 403 }
        );
      }

      if (order.deliveryType !== 'PICKUP') {
        return NextResponse.json(
          { error: 'Manual counter override is only allowed for Self-Pickup rescue orders.' },
          { status: 400 }
        );
      }

      if (order.paymentMethod !== 'CASH' && order.paymentStatus !== 'COMPLETED') {
        return NextResponse.json(
          { error: 'Card payment for this rescue order is not completed yet.' },
          { status: 400 }
        );
      }

      if (order.status === 'DELIVERED') {
        return NextResponse.json(
          { error: 'This rescue order was already handed over.' },
          { status: 409 }
        );
      }

      if (order.status === 'CANCELLED' || order.status === 'REFUNDED') {
        return NextResponse.json(
          { error: 'Cancelled or refunded rescue orders cannot be handed over.' },
          { status: 400 }
        );
      }

      const digitsOnly = (order.customer.phone || '').replace(/\D/g, '');
      if (digitsOnly.length < 4 || !digitsOnly.endsWith(phoneLast4)) {
        return NextResponse.json(
          { error: 'The last 4 digits do not match the customer phone number on file.' },
          { status: 400 }
        );
      }

      const overrideNote = `Manual counter handoff override (phone last-4 verified): ${reason}`;
      await prisma.$transaction(async (tx) => {
        if (tx.nightlyRescueClaim?.updateMany) {
          await tx.nightlyRescueClaim.updateMany({
            where: { orderId: order.id, status: { in: ['PENDING', 'CONFIRMED'] } },
            data: { status: 'PICKED_UP', pickedUpAt: now },
          });
        }
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'DELIVERED',
            actualDeliveryTime: now,
            paymentStatus: order.paymentMethod === 'CASH' ? 'COMPLETED' : order.paymentStatus,
            statusHistory: {
              create: {
                status: 'DELIVERED',
                note: overrideNote,
                changedBy: session.user.id,
              },
            },
          },
        });
        await tx.notification.create({
          data: {
            userId: order.customerId,
            type: 'ORDER_UPDATE',
            title: 'Rescue Meal Handed Over! 🌱',
            message: `${order.restaurant.name} completed counter handoff for your rescue order ${order.orderNumber} via manual phone verification.`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: `/tracking/${order.id}` },
          },
        });
        await recomputeOrderGroupStatus(tx, order.orderGroupId);
      });

      emitOrderEvent({
        type: 'status_updated',
        orderId: order.id,
        restaurantId: order.restaurant.id,
        status: 'DELIVERED',
        note: overrideNote,
        timestamp: now.toISOString(),
      });

      if (session.user.role === 'RESTAURANT_OWNER') {
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_RESCUE_MANUAL_OVERRIDE',
          summary: `Completed manual counter handoff for rescue order #${order.orderNumber} (phone last-4 verified): ${reason}`,
          restaurantId: order.restaurant.id,
          orderId: order.id,
          city: order.restaurant.city,
          metadata: { orderNumber: order.orderNumber, reason },
          ipAddress: getClientIP(request),
        });
      }

      return NextResponse.json({
        success: true,
        manualOverride: true,
        message: `Manual counter handoff verified for order #${order.orderNumber}!`,
        claim: {
          id: orderRescueClaims[0]?.id ?? order.id,
          pickupCode: 'MANUAL-OVERRIDE',
          itemName: orderRescueClaims[0]?.rescueItem.menuItem.name ?? 'Rescue Order',
          quantity: orderRescueClaims.reduce((s, c) => s + c.quantity, 0) || 1,
          totalPrice: order.total,
          customerName: order.customer.name || 'Customer',
          orderNumber: order.orderNumber,
          pickedUpAt: now,
        },
      });
    }

    // Branch B: Standard 6-digit Rescue PIN verification
    const normalizedCode = normalizePickupCode(parsed.data.pickupCode);
    if (!normalizedCode) {
      return NextResponse.json(
        { error: 'Invalid pickup PIN format. Expected 6 digits (e.g. RP-482910).' },
        { status: 400 }
      );
    }

    const claim = await prisma.nightlyRescueClaim.findFirst({
      where: {
        pickupCode: normalizedCode,
        ...(requestedRestaurantId ? { rescueItem: { restaurantId: requestedRestaurantId } } : {}),
      },
      orderBy: { claimedAt: 'desc' },
      include: {
        user: { select: { name: true } },
        rescueItem: {
          include: {
            menuItem: { select: { name: true } },
            restaurant: { select: { id: true, ownerId: true, name: true, city: true } },
          },
        },
      },
    });

    if (!claim) {
      return NextResponse.json(
        { error: `No rescue order found for PIN ${normalizedCode}.` },
        { status: 404 }
      );
    }

    // Strict ownership & branch check (prevents cross-restaurant or cross-branch handoff)
    if (
      session.user.role !== 'ADMIN' &&
      claim.rescueItem.restaurant.ownerId !== session.user.id
    ) {
      return NextResponse.json(
        { error: 'This pickup PIN belongs to another restaurant.' },
        { status: 403 }
      );
    }

    if (requestedRestaurantId && claim.rescueItem.restaurant.id !== requestedRestaurantId) {
      return NextResponse.json(
        { error: 'This pickup PIN belongs to a different restaurant branch.' },
        { status: 403 }
      );
    }

    if (claim.status === 'PENDING') {
      return NextResponse.json(
        {
          error: `Card payment for rescue claim ${normalizedCode} is still pending and has not completed yet.`,
        },
        { status: 400 }
      );
    }

    if (claim.status === 'NO_SHOW') {
      return NextResponse.json(
        { error: `Rescue claim ${normalizedCode} expired as a no-show and cannot be handed off.` },
        { status: 400 }
      );
    }

    if (claim.status === 'CANCELLED') {
      return NextResponse.json(
        { error: `Rescue claim ${normalizedCode} was cancelled and cannot be handed off.` },
        { status: 400 }
      );
    }

    if (claim.status === 'PICKED_UP') {
      return NextResponse.json(
        {
          error: `Rescue claim ${normalizedCode} was already picked up${
            claim.pickedUpAt ? ` at ${claim.pickedUpAt.toLocaleTimeString('en-GB')}` : ''
          }.`,
        },
        { status: 409 }
      );
    }

    const verified = await prisma.$transaction(async (tx) => {
      const updatedClaim = await tx.nightlyRescueClaim.update({
        where: { id: claim.id },
        data: {
          status: 'PICKED_UP',
          pickedUpAt: now,
        },
      });

      // Mark any sibling rescue claims sharing the same orderId as PICKED_UP too
      if (claim.orderId) {
        const claimUpdateMany = (
          tx.nightlyRescueClaim as { updateMany?: typeof tx.nightlyRescueClaim.updateMany } | undefined
        )?.updateMany;
        if (claimUpdateMany) {
          await claimUpdateMany({
            where: {
              orderId: claim.orderId,
              id: { not: claim.id },
              status: 'CONFIRMED',
            },
            data: { status: 'PICKED_UP', pickedUpAt: now },
          });
        }
      }

      let orderNumber: string | null = null;
      let orderGroupId: string | null = null;
      if (claim.orderId) {
        const linkedOrder = await tx.order.findUnique({
          where: { id: claim.orderId },
          select: {
            id: true,
            orderNumber: true,
            orderGroupId: true,
            status: true,
            paymentMethod: true,
            paymentStatus: true,
          },
        });
        if (linkedOrder) {
          orderNumber = linkedOrder.orderNumber;
          orderGroupId = linkedOrder.orderGroupId ?? null;
          if (linkedOrder.status !== 'DELIVERED' && linkedOrder.status !== 'CANCELLED') {
            await tx.order.update({
              where: { id: linkedOrder.id },
              data: {
                status: 'DELIVERED',
                actualDeliveryTime: now,
                paymentStatus:
                  linkedOrder.paymentMethod === 'CASH' ? 'COMPLETED' : linkedOrder.paymentStatus,
                statusHistory: {
                  create: {
                    status: 'DELIVERED',
                    note: `Nightly Rescue pickup verified via PIN ${normalizedCode}`,
                    changedBy: session.user.id,
                  },
                },
              },
            });
          }
        }
      }

      await tx.notification.create({
        data: {
          userId: claim.userId,
          type: 'ORDER_UPDATE',
          title: 'Rescue Meal Picked Up! 🌱',
          message: `You rescued ${claim.quantity}x ${claim.rescueItem.menuItem.name} from ${claim.rescueItem.restaurant.name}. Thanks for fighting food waste!`,
          region: claim.rescueItem.restaurant.city,
          data: { orderId: claim.orderId, url: '/profile/orders' },
        },
      });

      await recomputeOrderGroupStatus(tx, orderGroupId);

      return { updatedClaim, orderNumber };
    });

    if (claim.orderId) {
      emitOrderEvent({
        type: 'status_updated',
        orderId: claim.orderId,
        restaurantId: claim.rescueItem.restaurant.id,
        status: 'DELIVERED',
        note: `Nightly Rescue pickup verified via PIN ${normalizedCode}`,
        timestamp: now.toISOString(),
      });
    }

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_RESCUE_PIN_VERIFIED',
        summary: `Verified Rescue Pickup PIN for ${claim.quantity}x ${claim.rescueItem.menuItem.name}${verified.orderNumber ? ` (#${verified.orderNumber})` : ''}`,
        restaurantId: claim.rescueItem.restaurant.id,
        orderId: claim.orderId ?? null,
        city: claim.rescueItem.restaurant.city,
        metadata: {
          claimId: claim.id,
          orderNumber: verified.orderNumber,
          quantity: claim.quantity,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      success: true,
      message: `Pickup verified for ${claim.quantity}x ${claim.rescueItem.menuItem.name}!`,
      claim: {
        id: verified.updatedClaim.id,
        pickupCode: normalizedCode,
        itemName: claim.rescueItem.menuItem.name,
        quantity: claim.quantity,
        totalPrice: claim.totalPrice,
        customerName: claim.user.name || 'Customer',
        orderNumber: verified.orderNumber,
        pickedUpAt: verified.updatedClaim.pickedUpAt,
      },
    });
  } catch (error) {
    console.error('[RescueVerify POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to verify pickup PIN' }, { status: 500 });
  }
}
