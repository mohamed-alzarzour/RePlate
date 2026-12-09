// Cron Route: GET & POST /api/cron/rescue-lifecycle
// Runs every 15 minutes via Vercel Cron or system scheduler with Bearer CRON_SECRET auth.
// - Activates SCHEDULED rescue items entering their window & notifies favoriting customers
// - Expires past-window items & marks exhausted items SOLD_OUT
// - Syncs Restaurant.isRescueActive flags
// - Resets daily MenuItem.soldCount = 0 and prunes expired VerificationTokens at 04:00 Istanbul time
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getIstanbulRescueWindow } from '@/lib/rescue-utils';

export const runtime = 'nodejs';

function verifyCronSecret(request: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    return { ok: false, status: 503, error: 'CRON_SECRET is not configured on this server' };
  }

  const authHeader = request.headers.get('authorization') || '';
  const prefix = 'Bearer ';
  if (!authHeader.startsWith(prefix)) {
    return { ok: false, status: 401, error: 'Missing Bearer token' };
  }

  const provided = authHeader.slice(prefix.length).trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Invalid cron secret' };
  }

  return { ok: true };
}

async function runRescueLifecycle(request: NextRequest) {
  const authCheck = verifyCronSecret(request);
  if (!authCheck.ok) {
    return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const now = new Date();
    const { isDailyResetHour } = getIstanbulRescueWindow(now);
    const forceDailyReset = request.nextUrl.searchParams.get('forceDailyReset') === 'true';

    // 1. Find SCHEDULED rescue items ready to go ACTIVE right now
    const toActivate = await prisma.nightlyRescueItem.findMany({
      where: {
        status: 'SCHEDULED',
        listingStartTime: { lte: now },
        listingEndTime: { gt: now },
      },
      select: {
        id: true,
        restaurantId: true,
        restaurant: { select: { id: true, name: true, city: true } },
      },
    });

    let activatedCount = 0;
    let notifiedUsers = 0;

    if (toActivate.length > 0) {
      const activateIds = toActivate.map((item) => item.id);
      const activated = await prisma.nightlyRescueItem.updateMany({
        where: { id: { in: activateIds }, status: 'SCHEDULED' },
        data: { status: 'ACTIVE' },
      });
      activatedCount = activated.count;

      const activatedRestaurantMap = new Map<string, { id: string; name: string; city: string }>();
      for (const item of toActivate) {
        activatedRestaurantMap.set(item.restaurantId, item.restaurant);
      }
      const activatedRestaurantIds = Array.from(activatedRestaurantMap.keys());

      await prisma.restaurant.updateMany({
        where: { id: { in: activatedRestaurantIds } },
        data: { isRescueActive: true },
      });

      // Notify users who favorited these restaurants (deduplicated within last 12 hours)
      const favorites = await prisma.favorite.findMany({
        where: { restaurantId: { in: activatedRestaurantIds } },
        select: { userId: true, restaurantId: true },
      });

      if (favorites.length > 0) {
        const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);
        const recentAlerts = await prisma.notification.findMany({
          where: {
            type: 'RESCUE_AVAILABLE',
            userId: { in: Array.from(new Set(favorites.map((f) => f.userId))) },
            createdAt: { gte: twelveHoursAgo },
          },
          select: { userId: true, data: true },
        });

        const alreadyNotified = new Set<string>();
        for (const alert of recentAlerts) {
          const restId =
            alert.data && typeof alert.data === 'object' && 'restaurantId' in alert.data
              ? String((alert.data as { restaurantId?: string }).restaurantId || '')
              : '';
          if (restId) {
            alreadyNotified.add(`${alert.userId}:${restId}`);
          }
        }

        const newNotifications = favorites
          .filter((fav) => !alreadyNotified.has(`${fav.userId}:${fav.restaurantId}`))
          .map((fav) => {
            const rest = activatedRestaurantMap.get(fav.restaurantId)!;
            return {
              userId: fav.userId,
              type: 'RESCUE_AVAILABLE' as const,
              title: `🌙 Nightly Rescue Live at ${rest.name}!`,
              message: `Fresh surplus meals are now available at discounted rescue prices at ${rest.name}. Grab yours before they sell out!`,
              region: rest.city,
              data: { restaurantId: rest.id, url: '/rescue' },
            };
          });

        if (newNotifications.length > 0) {
          const created = await prisma.notification.createMany({
            data: newNotifications,
          });
          notifiedUsers = created.count;
        }
      }
    }

    // 2. Expire ACTIVE / SCHEDULED rescue items past their listingEndTime
    const expiredRes = await prisma.nightlyRescueItem.updateMany({
      where: {
        status: { in: ['ACTIVE', 'SCHEDULED'] },
        listingEndTime: { lte: now },
      },
      data: { status: 'EXPIRED' },
    });

    // 3. Mark exhausted ACTIVE items as SOLD_OUT (defensive sweep)
    const activeItemsCheck = await prisma.nightlyRescueItem.findMany({
      where: { status: 'ACTIVE', listingEndTime: { gt: now } },
      select: { id: true, quantityAvailable: true, quantityClaimed: true },
    });
    const exhaustedIds = activeItemsCheck
      .filter((i) => i.quantityClaimed >= i.quantityAvailable)
      .map((i) => i.id);

    let soldOutCount = 0;
    if (exhaustedIds.length > 0) {
      const soldOutRes = await prisma.nightlyRescueItem.updateMany({
        where: { id: { in: exhaustedIds } },
        data: { status: 'SOLD_OUT' },
      });
      soldOutCount = soldOutRes.count;
    }

    // 4. Sync Restaurant.isRescueActive = false for restaurants with zero remaining ACTIVE items
    const activeGroups = await prisma.nightlyRescueItem.groupBy({
      by: ['restaurantId'],
      where: {
        status: 'ACTIVE',
        listingEndTime: { gt: now },
      },
    });
    const stillActiveRestaurantIds = activeGroups.map((g) => g.restaurantId);

    const deactivatedRes = await prisma.restaurant.updateMany({
      where: {
        isRescueActive: true,
        ...(stillActiveRestaurantIds.length > 0
          ? { id: { notIn: stillActiveRestaurantIds } }
          : {}),
      },
      data: { isRescueActive: false },
    });

    // 5. Daily 04:00 Istanbul maintenance: reset daily menu soldCount & prune expired tokens
    let resetMenuItems = 0;
    let prunedTokens = 0;
    const dailyResetRan = isDailyResetHour || forceDailyReset;

    if (dailyResetRan) {
      const [resetRes, tokenRes] = await Promise.all([
        prisma.menuItem.updateMany({
          where: { soldCount: { gt: 0 } },
          data: { soldCount: 0 },
        }),
        prisma.verificationToken.deleteMany({
          where: { expires: { lt: now } },
        }),
      ]);
      resetMenuItems = resetRes.count;
      prunedTokens = tokenRes.count;
    }

    if (activatedCount > 0 || expiredRes.count > 0 || deactivatedRes.count > 0) {
      try {
        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');
        revalidateTag('restaurant-menu', 'default');
      } catch {
        // Ignore outside Next.js request cache context (e.g., unit tests)
      }
    }

    return NextResponse.json({
      success: true,
      timestamp: now.toISOString(),
      activatedCount,
      expiredCount: expiredRes.count,
      soldOutCount,
      deactivatedRestaurants: deactivatedRes.count,
      notifiedUsers,
      dailyResetRan,
      resetMenuItems,
      prunedTokens,
    });
  } catch (error) {
    console.error(
      '[Cron RescueLifecycle] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Rescue lifecycle cron failed' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return runRescueLifecycle(request);
}

export async function POST(request: NextRequest) {
  return runRescueLifecycle(request);
}
