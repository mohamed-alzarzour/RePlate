import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { RescueReason } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

const bulkRescueSchema = z.object({
  restaurantId: z.string().min(1, 'restaurantId is required'),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        enabled: z.boolean(),
        discount: z.number().min(10, 'Discount must be between 10% and 90%').max(90, 'Discount must be between 10% and 90%'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1').max(500).nullable().optional(),
        reason: z.nativeEnum(RescueReason).optional(),
        conditionNotes: z.string().trim().max(300).optional(),
      })
    )
    .min(1, 'At least one item is required')
    .max(100),
});

function computeRescueWindow(now: Date) {
  const listingDate = new Date(now);
  listingDate.setHours(0, 0, 0, 0);

  // Determine Istanbul hour to know whether the nightly 21:00–02:00 window is currently active
  const istanbulHour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Istanbul',
      hour: '2-digit',
      hour12: false,
    }).format(now)
  );
  const isWithinNightWindow = istanbulHour >= 21 || istanbulHour < 2;

  const startTime = new Date(now);
  if (isWithinNightWindow) {
    // Active right now until 02:00 (or +5h)
    startTime.setMinutes(0, 0, 0);
  } else {
    startTime.setHours(21, 0, 0, 0);
  }
  const endTime = new Date(startTime.getTime() + 5 * 60 * 60 * 1000);

  return {
    listingDate,
    startTime,
    endTime,
    status: isWithinNightWindow ? ('ACTIVE' as const) : ('SCHEDULED' as const),
  };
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

    const { items, restaurantId } = parsed.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, ownerId: true },
    });

    if (!restaurant || (restaurant.ownerId !== session.user.id && session.user.role !== 'ADMIN')) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    const now = new Date();
    const window = computeRescueWindow(now);

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        // Security: strictly scope MenuItem lookup to THIS restaurantId (prevents cross-restaurant IDOR)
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
    console.error('[RescueBulk] Error:', msg || 'Unknown');
    return NextResponse.json({ error: 'Failed to update rescue items' }, { status: 500 });
  }
}
