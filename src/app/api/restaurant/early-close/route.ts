// API Route: POST /api/restaurant/early-close
// Allows a restaurant owner to close their store early for the day (auto-reopens next opening day) or reopen immediately.
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { computeNextOpeningDate } from '@/lib/search-params';

const earlyCloseSchema = z.object({
  restaurantId: z.string().trim().min(1, 'Restaurant ID is required'),
  closeEarly: z.boolean(),
  reason: z
    .string()
    .trim()
    .max(250)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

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
    const parsed = earlyCloseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid early-close payload' },
        { status: 400 }
      );
    }

    const { restaurantId, closeEarly, reason } = parsed.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true,
        ownerId: true,
        name: true,
        slug: true,
        operatingHours: {
          select: {
            dayOfWeek: true,
            openTime: true,
            closeTime: true,
            isClosed: true,
          },
        },
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (session.user.role !== 'ADMIN' && restaurant.ownerId !== session.user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You do not own this restaurant' },
        { status: 403 }
      );
    }

    const now = new Date();
    const nextReopenAt = closeEarly
      ? computeNextOpeningDate(restaurant.operatingHours, now)
      : null;

    const updated = await prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        closedEarlyUntil: nextReopenAt,
        closedEarlyReason: closeEarly ? reason || 'Closed early for today' : null,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        closedEarlyUntil: true,
        closedEarlyReason: true,
      },
    });

    revalidateTag('homepage', 'default');
    revalidateTag('restaurants', 'default');
    revalidateTag('restaurant-menu', 'default');
    revalidateTag(`restaurant-${updated.slug}`, 'default');

    return NextResponse.json({
      success: true,
      isClosedEarly: closeEarly,
      closedEarlyUntil: updated.closedEarlyUntil ? updated.closedEarlyUntil.toISOString() : null,
      closedEarlyReason: updated.closedEarlyReason ?? null,
    });
  } catch (error) {
    console.error('[Restaurant EarlyClose POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update store closing status' }, { status: 500 });
  }
}
