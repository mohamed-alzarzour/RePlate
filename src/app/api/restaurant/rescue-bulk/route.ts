import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { RescueReason } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getIstanbulRescueWindow } from '@/lib/rescue-utils';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const bulkRescueSchema = z.object({
  restaurantId: z.string().min(1, 'restaurantId is required'),
  pickupStart: z.string().regex(HHMM_REGEX, 'Invalid pickup start time').optional(),
  pickupEnd: z.string().regex(HHMM_REGEX, 'Invalid pickup end time').optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        enabled: z.boolean(),
        discount: z
          .number()
          .min(10, 'Discount must be between 10% and 90%')
          .max(90, 'Discount must be between 10% and 90%'),
        quantity: z
          .number()
          .int()
          .min(1, 'Quantity must be at least 1')
          .max(500)
          .nullable()
          .optional(),
        reason: z.nativeEnum(RescueReason).optional(),
        conditionNotes: z.string().trim().max(300).optional(),
      })
    )
    .min(1, 'At least one item is required')
    .max(100),
});

function computeWindowWithOptionalOverride(
  now: Date,
  pickupStart?: string,
  pickupEnd?: string
) {
  const istanbul = getIstanbulRescueWindow(now);
  const listingDate = new Date(now);
  listingDate.setHours(0, 0, 0, 0);

  let startTime = istanbul.windowStart;
  let endTime = istanbul.windowEnd;

  if (pickupStart && pickupEnd) {
    const [sh, sm] = pickupStart.split(':').map(Number);
    const [eh, em] = pickupEnd.split(':').map(Number);
    const IST_OFFSET = 3 * 60 * 60 * 1000;
    const shifted = new Date(now.getTime() + IST_OFFSET);
    const y = shifted.getUTCFullYear();
    const m = shifted.getUTCMonth();
    const d = shifted.getUTCDate();

    const customStart = new Date(Date.UTC(y, m, d, sh, sm, 0, 0) - IST_OFFSET);
    let customEnd = new Date(Date.UTC(y, m, d, eh, em, 0, 0) - IST_OFFSET);
    if (customEnd <= customStart) {
      // Crosses midnight (e.g., 21:00 -> 02:00)
      customEnd = new Date(customEnd.getTime() + 24 * 60 * 60 * 1000);
    }
    startTime = customStart;
    endTime = customEnd;
  }

  const isCurrentlyActive = now >= startTime && now < endTime;

  return {
    listingDate,
    startTime,
    endTime,
    status: isCurrentlyActive || istanbul.isActive ? ('ACTIVE' as const) : ('SCHEDULED' as const),
  };
}

// GET /api/restaurant/rescue-bulk?restaurantId=... - Preload currently active/scheduled rescue items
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
    if (!restaurantId) {
      return NextResponse.json({ error: 'restaurantId is required' }, { status: 400 });
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, ownerId: true },
    });
    if (!restaurant || (restaurant.ownerId !== session.user.id && session.user.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    const activeItems = await prisma.nightlyRescueItem.findMany({
      where: {
        restaurantId,
        status: { in: ['ACTIVE', 'SCHEDULED'] },
      },
      select: {
        id: true,
        menuItemId: true,
        discountPercent: true,
        quantityAvailable: true,
        quantityClaimed: true,
        reason: true,
        conditionNotes: true,
        status: true,
        pickupWindowStart: true,
        pickupWindowEnd: true,
      },
    });

    return NextResponse.json({
      success: true,
      items: activeItems,
    });
  } catch (error) {
    console.error('[RescueBulk GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load rescue settings' }, { status: 500 });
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
    const parsed = bulkRescueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid rescue request' },
        { status: 400 }
      );
    }

    const { items, restaurantId, pickupStart, pickupEnd } = parsed.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, ownerId: true },
    });

    if (!restaurant || (restaurant.ownerId !== session.user.id && session.user.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    const now = new Date();
    const window = computeWindowWithOptionalOverride(now, pickupStart, pickupEnd);

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const menuItem = await tx.menuItem.findFirst({
          where: { id: item.menuItemId, restaurantId },
          select: { id: true, price: true, maxDailyQuantity: true },
        });

        if (!menuItem) {
          throw new Error(`FORBIDDEN_ITEM:${item.menuItemId}`);
        }

        if (!item.enabled) {
          await tx.nightlyRescueItem.updateMany({
            where: {
              restaurantId,
              menuItemId: menuItem.id,
              status: { in: ['ACTIVE', 'SCHEDULED'] },
            },
            data: { status: 'CANCELLED' },
          });
          continue;
        }

        const effectiveQty = item.quantity ?? menuItem.maxDailyQuantity ?? 10;
        if (menuItem.maxDailyQuantity && effectiveQty > menuItem.maxDailyQuantity) {
          throw new Error(
            `STOCK_LIMIT:Rescue quantity cannot exceed the maximum daily stock limit of ${menuItem.maxDailyQuantity}`
          );
        }

        const rescuePrice = Math.round(menuItem.price * (1 - item.discount / 100) * 100) / 100;

        const existingRescue = await tx.nightlyRescueItem.findFirst({
          where: {
            restaurantId,
            menuItemId: menuItem.id,
            status: { in: ['ACTIVE', 'SCHEDULED'] },
          },
        });

        if (existingRescue) {
          await tx.nightlyRescueItem.update({
            where: { id: existingRescue.id },
            data: {
              originalPrice: menuItem.price,
              discountPercent: item.discount,
              rescuePrice,
              quantityAvailable: effectiveQty,
              listingDate: window.listingDate,
              listingStartTime: window.startTime,
              listingEndTime: window.endTime,
              pickupWindowStart: window.startTime,
              pickupWindowEnd: window.endTime,
              reason: item.reason ?? existingRescue.reason,
              conditionNotes: item.conditionNotes ?? existingRescue.conditionNotes,
              status: window.status,
            },
          });
        } else {
          await tx.nightlyRescueItem.create({
            data: {
              restaurantId,
              menuItemId: menuItem.id,
              originalPrice: menuItem.price,
              rescuePrice,
              discountPercent: item.discount,
              quantityAvailable: effectiveQty,
              listingDate: window.listingDate,
              listingStartTime: window.startTime,
              listingEndTime: window.endTime,
              pickupWindowStart: window.startTime,
              pickupWindowEnd: window.endTime,
              reason: item.reason ?? 'END_OF_DAY',
              conditionNotes: item.conditionNotes,
              estimatedCO2Saved: 1.4,
              estimatedWasteSaved: 0.5,
              status: window.status,
            },
          });
        }
      }

      const activeCount = await tx.nightlyRescueItem.count({
        where: {
          restaurantId,
          status: { in: ['ACTIVE', 'SCHEDULED'] },
        },
      });

      await tx.restaurant.update({
        where: { id: restaurantId },
        data: { isRescueActive: activeCount > 0 },
      });
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('FORBIDDEN_ITEM:')) {
      return NextResponse.json(
        { error: 'One or more menu items do not belong to your restaurant' },
        { status: 403 }
      );
    }
    if (msg.startsWith('STOCK_LIMIT:')) {
      return NextResponse.json({ error: msg.slice('STOCK_LIMIT:'.length) }, { status: 400 });
    }
    console.error('[RescueBulk POST] Error:', msg || 'Unknown');
    return NextResponse.json({ error: 'Failed to update rescue items' }, { status: 500 });
  }
}
