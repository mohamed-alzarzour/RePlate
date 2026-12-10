// Partner Rescue Pickup PIN Verification API
// GET  /api/restaurant/rescue/verify-pickup?restaurantId=...  -> List recent & pending rescue claims
// POST /api/restaurant/rescue/verify-pickup { pickupCode }    -> Verify 6-digit PIN & hand off meal
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { normalizePickupCode } from '@/lib/rescue-utils';

const verifySchema = z.object({
  pickupCode: z.string().trim().min(6, 'Enter a valid 6-digit pickup PIN').max(16),
});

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

    return NextResponse.json({
      success: true,
      claims: claims.map((c) => ({
        id: c.id,
        pickupCode: c.pickupCode,
        status: c.status,
        quantity: c.quantity,
        totalPrice: c.totalPrice,
        itemName: c.rescueItem.menuItem.name,
        customerName: c.user.name || 'Customer',
        customerPhone: c.user.phone || null,
        restaurantId: c.rescueItem.restaurant.id,
        restaurantName: c.rescueItem.restaurant.name,
        orderId: c.orderId,
        pickedUpAt: c.pickedUpAt?.toISOString() ?? null,
        createdAt: c.claimedAt.toISOString(),
      })),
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
        { error: parsed.error.issues[0]?.message || 'Invalid pickup code' },
        { status: 400 }
      );
    }

    const normalizedCode = normalizePickupCode(parsed.data.pickupCode);
    if (!normalizedCode) {
      return NextResponse.json(
        { error: 'Invalid pickup PIN format. Expected 6 digits (e.g. RP-482910).' },
        { status: 400 }
      );
    }

    const claim = await prisma.nightlyRescueClaim.findFirst({
      where: { pickupCode: normalizedCode },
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

    // Strict ownership check (prevents another restaurant from claiming/completing foreign PINs)
    if (
      session.user.role !== 'ADMIN' &&
      claim.rescueItem.restaurant.ownerId !== session.user.id
    ) {
      return NextResponse.json(
        { error: 'This pickup PIN belongs to another restaurant.' },
        { status: 403 }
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

    const now = new Date();
    const verified = await prisma.$transaction(async (tx) => {
      const updatedClaim = await tx.nightlyRescueClaim.update({
        where: { id: claim.id },
        data: {
          status: 'PICKED_UP',
          pickedUpAt: now,
        },
      });

      let orderNumber: string | null = null;
      if (claim.orderId) {
        const linkedOrder = await tx.order.findUnique({
          where: { id: claim.orderId },
          select: { id: true, orderNumber: true, status: true, paymentMethod: true, paymentStatus: true },
        });
        if (linkedOrder) {
          orderNumber = linkedOrder.orderNumber;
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
          data: { orderId: claim.orderId, url: '/profile?tab=orders' },
        },
      });

      return { updatedClaim, orderNumber };
    });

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
