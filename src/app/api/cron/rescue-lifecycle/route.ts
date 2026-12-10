// Cron Route: GET & POST /api/cron/rescue-lifecycle
// Runs every 15 minutes via Vercel Cron or system scheduler with Bearer CRON_SECRET auth.
// Self-healing watchdogs:
// 1. Activates SCHEDULED rescue items entering their window (skipping inactive/closed-early stores) & notifies favorites
// 2. Expires past-window items & marks exhausted items SOLD_OUT
// 3. Syncs Restaurant.isRescueActive flags (respecting SCHEDULED stores, disabling closed-early/inactive stores)
// 4. Deduplicated once-daily MenuItem.soldCount = 0 reset (stored in SystemSetting) + expired VerificationToken cleanup
// 5. Reaps unpaid PROCESSING card checkouts older than 15 minutes (cancels PaymentIntent + releases stock/coupon)
// 6. Auto-cancels & refunds unaccepted PENDING orders older than 30 minutes via cancelOrderWithRefund()
// 7. Auto-releases stale pre-pickup couriers assigned > 30 minutes ago back to the available queue
// 8. Sends 30-min RESCUE_EXPIRING reminder & sweeps post-window PICKUP-only rescue claims as NO_SHOW (NEVER DELIVERY)
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getIstanbulRescueWindow } from '@/lib/rescue-utils';
import { getZonedDateParts } from '@/lib/search-params';
import { getSystemSetting, setSystemSetting } from '@/lib/system-settings';
import { cancelOrderWithRefund, recomputeOrderGroupStatus } from '@/lib/services/order-cancellation';
import { emitOrderEvent } from '@/lib/services/order-status';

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

    // 1. Find SCHEDULED rescue items ready to go ACTIVE right now (skip inactive/unapproved/closed-early stores)
    const toActivate = await prisma.nightlyRescueItem.findMany({
      where: {
        status: 'SCHEDULED',
        listingStartTime: { lte: now },
        listingEndTime: { gt: now },
        restaurant: {
          isActive: true,
          isApproved: true,
          OR: [{ closedEarlyUntil: null }, { closedEarlyUntil: { lte: now } }],
        },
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
    const activeItemsCheck =
      (await prisma.nightlyRescueItem.findMany({
        where: { status: 'ACTIVE', listingEndTime: { gt: now } },
        select: { id: true, quantityAvailable: true, quantityClaimed: true },
      })) ?? [];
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

    // 4. Sync Restaurant.isRescueActive = false ONLY for restaurants with zero remaining ACTIVE/SCHEDULED open items
    const activeOrScheduledGroups =
      (await prisma.nightlyRescueItem.groupBy({
        by: ['restaurantId'],
        where: {
          status: { in: ['ACTIVE', 'SCHEDULED'] },
          listingEndTime: { gt: now },
          restaurant: {
            isActive: true,
            isApproved: true,
            OR: [{ closedEarlyUntil: null }, { closedEarlyUntil: { lte: now } }],
          },
        },
      })) ?? [];
    const stillActiveRestaurantIds = activeOrScheduledGroups.map((g) => g.restaurantId);

    const deactivatedRes = await prisma.restaurant.updateMany({
      where: {
        isRescueActive: true,
        ...(stillActiveRestaurantIds.length > 0
          ? { id: { notIn: stillActiveRestaurantIds } }
          : {}),
      },
      data: { isRescueActive: false },
    });

    // 5. Deduplicated once-daily 04:00 Istanbul maintenance: reset daily menu soldCount & prune expired tokens
    let resetMenuItems = 0;
    let prunedTokens = 0;
    const istParts = getZonedDateParts(now, 'Europe/Istanbul');
    const todayIstanbulStr = `${istParts.year}-${String(istParts.month).padStart(2, '0')}-${String(istParts.day).padStart(2, '0')}`;
    const lastDailyResetDate = await getSystemSetting<string>('lastDailyResetDate', '');
    const dailyResetRan =
      forceDailyReset || (isDailyResetHour && lastDailyResetDate !== todayIstanbulStr);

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
      await setSystemSetting('lastDailyResetDate', todayIstanbulStr, 'SYSTEM_CRON');
    }

    // 6. Self-healing Watchdog A: Reap unpaid PROCESSING card checkouts older than 15 minutes
    let expiredUnpaidCount = 0;
    const fifteenMinAgo = new Date(now.getTime() - 15 * 60 * 1000);
    const thirtyMinAgo = new Date(now.getTime() - 30 * 60 * 1000);

    if (typeof prisma.order?.findMany === 'function') {
      const staleUnpaidOrders =
        (await prisma.order.findMany({
          where: {
            status: 'PENDING',
            paymentMethod: { in: ['CREDIT_CARD', 'DEBIT_CARD'] },
            paymentStatus: 'PROCESSING',
            createdAt: { lte: fifteenMinAgo },
          },
          select: { id: true, orderNumber: true },
          take: 50,
        })) ?? [];

      for (const ord of staleUnpaidOrders) {
        try {
          await cancelOrderWithRefund({
            orderId: ord.id,
            actorId: 'SYSTEM_CRON',
            actorRole: 'SYSTEM',
            reason: 'Unpaid card checkout expired after 15 minutes.',
            allowedStatuses: ['PENDING'],
            notifyCustomer: true,
            notifyRestaurant: false,
          });
          expiredUnpaidCount += 1;
        } catch (err) {
          console.error(
            `[Cron] Failed reaping unpaid order ${ord.orderNumber}:`,
            err instanceof Error ? err.message : 'Unknown'
          );
        }
      }

      // 7. Self-healing Watchdog B: Auto-cancel & refund unaccepted PENDING orders older than 30 minutes
      let autoCancelledPendingCount = 0;
      const stalePendingOrders =
        (await prisma.order.findMany({
          where: {
            status: 'PENDING',
            paymentStatus: { not: 'PROCESSING' },
            createdAt: { lte: thirtyMinAgo },
          },
          select: { id: true, orderNumber: true },
          take: 50,
        })) ?? [];

      for (const ord of stalePendingOrders) {
        try {
          await cancelOrderWithRefund({
            orderId: ord.id,
            actorId: 'SYSTEM_CRON',
            actorRole: 'SYSTEM',
            reason:
              'Restaurant did not confirm this order within 30 minutes — automatically cancelled and refunded.',
            allowedStatuses: ['PENDING'],
            notifyCustomer: true,
            notifyRestaurant: true,
          });
          autoCancelledPendingCount += 1;
        } catch (err) {
          console.error(
            `[Cron] Failed auto-cancelling stale pending order ${ord.orderNumber}:`,
            err instanceof Error ? err.message : 'Unknown'
          );
        }
      }

      // 8. Self-healing Watchdog C: Auto-release stale pre-pickup couriers assigned > 30 minutes ago
      let releasedStaleCouriersCount = 0;
      const staleCourierOrders =
        (await prisma.order.findMany({
          where: {
            courierId: { not: null },
            courierAssignedAt: { lte: thirtyMinAgo },
            status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
          },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            courierId: true,
            restaurantId: true,
            restaurant: { select: { id: true, name: true, city: true, ownerId: true } },
          },
          take: 50,
        })) ?? [];

      for (const ord of staleCourierOrders) {
        if (!ord.courierId) continue;
        try {
          const released = await prisma.$transaction(async (tx) => {
            const upd = await tx.order.updateMany({
              where: {
                id: ord.id,
                courierId: ord.courierId,
                status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
              },
              data: {
                courierId: null,
                courierAssignedAt: null,
              },
            });
            if (upd.count === 0) return false;

            if (tx.orderStatusHistory?.create) {
              await tx.orderStatusHistory.create({
                data: {
                  orderId: ord.id,
                  status: ord.status,
                  note: 'Auto-released courier after 30 minutes without pickup — returned to available queue',
                  changedBy: 'SYSTEM_CRON',
                },
              });
            }

            await tx.notification.create({
              data: {
                userId: ord.courierId!,
                type: 'ORDER_UPDATE',
                title: `Delivery Auto-Released — #${ord.orderNumber}`,
                message: `Order #${ord.orderNumber} from ${ord.restaurant.name} was returned to the available queue because pickup was not confirmed within 30 minutes.`,
                region: ord.restaurant.city,
                data: { orderId: ord.id, url: '/courier' },
              },
            });

            if (ord.restaurant.ownerId) {
              await tx.notification.create({
                data: {
                  userId: ord.restaurant.ownerId,
                  type: 'ORDER_UPDATE',
                  title: `Courier Re-Queued — #${ord.orderNumber}`,
                  message: `The previously assigned courier did not pick up #${ord.orderNumber} within 30 minutes; it is back in the courier queue.`,
                  region: ord.restaurant.city,
                  data: { orderId: ord.id, url: '/restaurant/dashboard?tab=orders' },
                },
              });
            }
            return true;
          });

          if (released) {
            releasedStaleCouriersCount += 1;
            emitOrderEvent({
              type: 'status_updated',
              orderId: ord.id,
              restaurantId: ord.restaurantId,
              status: ord.status,
              note: 'Courier auto-released after 30 minutes without pickup',
              timestamp: now.toISOString(),
            });
          }
        } catch (err) {
          console.error(
            `[Cron] Failed releasing stale courier on order ${ord.orderNumber}:`,
            err instanceof Error ? err.message : 'Unknown'
          );
        }
      }

      // 9. Self-healing Watchdog D: 30-min RESCUE_EXPIRING reminder & post-window PICKUP-only NO_SHOW sweep
      let expiringRemindersSent = 0;
      let noShowPickupCount = 0;

      if (typeof prisma.nightlyRescueClaim?.findMany === 'function') {
        const thirtyMinAhead = new Date(now.getTime() + 30 * 60 * 1000);

        const [expiringSoonClaims, expiredClaims] = await Promise.all([
          prisma.nightlyRescueClaim.findMany({
            where: {
              status: 'CONFIRMED',
              rescueItem: {
                pickupWindowEnd: { gt: now, lte: thirtyMinAhead },
              },
            },
            select: {
              id: true,
              userId: true,
              orderId: true,
              quantity: true,
              rescueItem: {
                select: {
                  pickupWindowEnd: true,
                  menuItem: { select: { name: true } },
                  restaurant: { select: { name: true, city: true } },
                },
              },
            },
            take: 100,
          }),
          prisma.nightlyRescueClaim.findMany({
            where: {
              status: 'CONFIRMED',
              rescueItem: {
                pickupWindowEnd: { lte: now },
              },
            },
            select: {
              id: true,
              userId: true,
              orderId: true,
              quantity: true,
              rescueItem: {
                select: {
                  menuItem: { select: { name: true } },
                  restaurant: { select: { name: true, city: true } },
                },
              },
            },
            take: 100,
          }),
        ]);

        const safeExpiringSoon = expiringSoonClaims ?? [];
        const safeExpired = expiredClaims ?? [];

        const claimOrderIds = Array.from(
          new Set(
            [...safeExpiringSoon, ...safeExpired]
              .map((c) => c.orderId)
              .filter((id): id is string => Boolean(id))
          )
        );

        const claimOrders =
          claimOrderIds.length > 0
            ? ((await prisma.order.findMany({
                where: { id: { in: claimOrderIds } },
                select: { id: true, deliveryType: true, status: true, orderGroupId: true },
              })) ?? [])
            : [];
        const claimOrderById = new Map(claimOrders.map((o) => [o.id, o]));

        // 9a. Send 30-min RESCUE_EXPIRING reminders strictly for PICKUP claims (deduplicated in last 6h)
        const pickupExpiringSoon = safeExpiringSoon.filter((c) => {
          const linked = c.orderId ? claimOrderById.get(c.orderId) : undefined;
          return !linked || linked.deliveryType === 'PICKUP';
        });

        if (pickupExpiringSoon.length > 0) {
          const sixHoursAgo = new Date(now.getTime() - 6 * 60 * 60 * 1000);
          const recentExpiringAlerts =
            (await prisma.notification.findMany({
              where: {
                type: 'RESCUE_EXPIRING',
                userId: { in: Array.from(new Set(pickupExpiringSoon.map((c) => c.userId))) },
                createdAt: { gte: sixHoursAgo },
              },
              select: { userId: true, data: true },
            })) ?? [];

          const notifiedClaimIds = new Set<string>();
          for (const alert of recentExpiringAlerts) {
            const cid =
              alert.data && typeof alert.data === 'object' && 'claimId' in alert.data
                ? String((alert.data as { claimId?: string }).claimId || '')
                : '';
            if (cid) notifiedClaimIds.add(cid);
          }

          const reminders = pickupExpiringSoon
            .filter((c) => !notifiedClaimIds.has(c.id))
            .map((c) => ({
              userId: c.userId,
              type: 'RESCUE_EXPIRING' as const,
              title: '⏰ Rescue Pickup Window Closing Soon!',
              message: `Less than 30 minutes left to pick up your ${c.quantity}x ${c.rescueItem.menuItem.name} from ${c.rescueItem.restaurant.name}. Show your 6-digit PIN at the counter.`,
              region: c.rescueItem.restaurant.city,
              data: {
                claimId: c.id,
                orderId: c.orderId,
                url: c.orderId ? `/tracking/${c.orderId}` : '/profile/orders',
              },
            }));

          if (reminders.length > 0) {
            const created = await prisma.notification.createMany({ data: reminders });
            expiringRemindersSent = created.count;
          }
        }

        // 9b. Mark expired PICKUP-only claims NO_SHOW (NEVER mark DELIVERY rescue orders NO_SHOW!)
        for (const c of safeExpired) {
          const linked = c.orderId ? claimOrderById.get(c.orderId) : undefined;
          if (linked && linked.deliveryType === 'DELIVERY') {
            continue;
          }
          if (linked && (linked.status === 'DELIVERED' || linked.status === 'CANCELLED' || linked.status === 'REFUNDED')) {
            continue;
          }

          try {
            await prisma.$transaction(async (tx) => {
              await tx.nightlyRescueClaim.update({
                where: { id: c.id },
                data: { status: 'NO_SHOW' },
              });

              if (linked) {
                await tx.order.update({
                  where: { id: linked.id },
                  data: {
                    status: 'CANCELLED',
                    cancelledAt: now,
                    cancelledBy: 'SYSTEM_CRON',
                    cancellationReason: 'Nightly Rescue self-pickup window expired (No-Show)',
                    statusHistory: {
                      create: {
                        status: 'CANCELLED',
                        note: 'Marked NO_SHOW after Nightly Rescue pickup window closed without counter PIN verification',
                        changedBy: 'SYSTEM_CRON',
                      },
                    },
                  },
                });
                await recomputeOrderGroupStatus(tx, linked.orderGroupId);
              }

              await tx.notification.create({
                data: {
                  userId: c.userId,
                  type: 'ORDER_UPDATE',
                  title: 'Rescue Pickup Window Expired (No-Show)',
                  message: `The pickup window for your ${c.quantity}x ${c.rescueItem.menuItem.name} at ${c.rescueItem.restaurant.name} has closed without pickup.`,
                  region: c.rescueItem.restaurant.city,
                  data: {
                    claimId: c.id,
                    orderId: c.orderId,
                    url: c.orderId ? `/tracking/${c.orderId}` : '/profile/orders',
                  },
                },
              });
            });
            noShowPickupCount += 1;
          } catch (err) {
            console.error(
              `[Cron] Failed marking pickup claim ${c.id} NO_SHOW:`,
              err instanceof Error ? err.message : 'Unknown'
            );
          }
        }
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
        expiredUnpaidCount,
        autoCancelledPendingCount,
        releasedStaleCouriersCount,
        expiringRemindersSent,
        noShowPickupCount,
      });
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
      expiredUnpaidCount: 0,
      autoCancelledPendingCount: 0,
      releasedStaleCouriersCount: 0,
      expiringRemindersSent: 0,
      noShowPickupCount: 0,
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
