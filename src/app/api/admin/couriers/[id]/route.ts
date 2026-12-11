// Admin Courier Detail & Moderation API - City-scoped history, activity logs, suspend & reinstate
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import {
  DEFAULT_LOG_PAGE_SIZE,
  paginateTimelineEntries,
  parseLogQueryParams,
} from '@/lib/log-pagination';

const moderateCourierSchema = z.object({
  action: z.enum(['SUSPEND', 'REINSTATE']),
  reason: z.string().trim().max(1000).optional(),
});

interface CourierActivityLogEntry {
  id: string;
  category:
    | 'DELIVERY_EVENT'
    | 'GPS_HEARTBEAT'
    | 'ACCOUNT_AUDIT'
    | 'COURIER_PORTAL'
    | 'COURIER_REQUEST';
  title: string;
  description: string;
  orderNumber?: string | null;
  status?: string | null;
  city?: string | null;
  timestamp: string;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { id: courierId } = await params;

    const courier = await prisma.user.findUnique({
      where: { id: courierId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        courierProfile: {
          select: {
            city: true,
            vehicleType: true,
            licensePlate: true,
            isAvailable: true,
            currentLatitude: true,
            currentLongitude: true,
            lastLocationAt: true,
            totalDeliveries: true,
            rating: true,
          },
        },
        addresses: {
          where: { isActive: true },
          select: { city: true },
          take: 3,
        },
        courierApplications: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            city: true,
            status: true,
            reviewNote: true,
            reviewedAt: true,
          },
        },
      },
    });

    const latestApp = Array.isArray(courier?.courierApplications)
      ? courier.courierApplications[0] ?? null
      : null;

    if (
      !courier ||
      (courier.role !== 'COURIER' && !courier.courierProfile && !latestApp)
    ) {
      return NextResponse.json({ error: 'Courier not found' }, { status: 404 });
    }

    const orders = await prisma.order.findMany({
      where: { courierId },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            note: true,
            changedBy: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    const knownCities = Array.from(
      new Set(
        [
          courier.courierProfile?.city,
          latestApp?.city,
          ...courier.addresses.map((a) => a.city),
          ...orders.map((o) => o.restaurant.city),
          ...orders.map((o) => o.deliveryCity),
        ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      )
    );

    const hasAccess =
      ctx.isGlobal ||
      (knownCities.length > 0 && knownCities.some((city) => canAdminAccessCity(ctx, city)));

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Forbidden — This courier operates outside your city jurisdiction' },
        { status: 403 }
      );
    }

    const scopedOrders = ctx.isGlobal
      ? orders
      : orders.filter(
          (o) =>
            canAdminAccessCity(ctx, o.restaurant.city) ||
            (o.deliveryCity && canAdminAccessCity(ctx, o.deliveryCity))
        );

    // Safely fetch courier area-change & quit requests + all courier application IDs
    const courierRequestDelegate = (
      prisma as unknown as {
        courierRequest?: {
          findMany?: (args: {
            where: { courierId: string };
            include: {
              reviewedByAdmin: { select: { name: true; employeeNumber: true } };
            };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              type: 'CITY_CHANGE' | 'QUIT_COURIER';
              currentCity: string | null;
              requestedCity: string | null;
              reason: string;
              status: string;
              reviewNote: string | null;
              reviewedAt: Date | null;
              createdAt: Date;
              reviewedByAdmin: { name: string; employeeNumber: string | null } | null;
            }>
          >;
        };
      }
    ).courierRequest;

    const rawCourierRequests =
      courierRequestDelegate && typeof courierRequestDelegate.findMany === 'function'
        ? await courierRequestDelegate.findMany({
            where: { courierId },
            include: {
              reviewedByAdmin: { select: { name: true, employeeNumber: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 150,
          })
        : [];
    const courierRequests = Array.isArray(rawCourierRequests) ? rawCourierRequests : [];

    const courierAppDelegate = (
      prisma as unknown as {
        courierApplication?: {
          findMany?: (args: {
            where: { userId: string };
            select: { id: true };
            take: number;
          }) => Promise<Array<{ id: string }>>;
        };
      }
    ).courierApplication;

    const rawAppRows =
      courierAppDelegate && typeof courierAppDelegate.findMany === 'function'
        ? await courierAppDelegate.findMany({
            where: { userId: courierId },
            select: { id: true },
            take: 20,
          })
        : [];
    const appIds = Array.from(
      new Set([
        ...(latestApp ? [latestApp.id] : []),
        ...(Array.isArray(rawAppRows) ? rawAppRows.map((a) => a.id) : []),
      ])
    );
    const requestIds = courierRequests.map((r) => r.id);

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        OR: [
          { targetId: courierId, targetType: 'USER' },
          ...(requestIds.length > 0
            ? [{ targetId: { in: requestIds }, targetType: 'COURIER_REQUEST' }]
            : []),
          ...(appIds.length > 0
            ? [{ targetId: { in: appIds }, targetType: 'COURIER_APPLICATION' }]
            : []),
        ],
      },
      include: {
        admin: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    let deliveredCount = 0;
    let notDeliveredCount = 0;
    let activeCount = 0;
    let totalDeliveryFeesEarned = 0;
    let totalTipsEarned = 0;

    const activityLogs: CourierActivityLogEntry[] = [];

    const deliveries = scopedOrders.map((order) => {
      const isDelivered = order.status === 'DELIVERED';
      const isNotDelivered = order.status === 'CANCELLED' || order.status === 'REFUNDED';
      if (isDelivered) {
        deliveredCount += 1;
        totalDeliveryFeesEarned += order.deliveryFee || 0;
        totalTipsEarned += order.tip || 0;
      } else if (isNotDelivered) {
        notDeliveredCount += 1;
      } else {
        activeCount += 1;
      }

      for (const hist of order.statusHistory || []) {
        activityLogs.push({
          id: hist.id,
          category: 'DELIVERY_EVENT',
          title: `Order #${order.orderNumber} → ${hist.status.replace(/_/g, ' ')}`,
          description:
            hist.note ||
            `${order.restaurant.name} (${order.restaurant.city}) — ${order.customer.name}`,
          orderNumber: order.orderNumber,
          status: hist.status,
          city: order.restaurant.city,
          timestamp: hist.createdAt.toISOString(),
        });
      }

      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        outcome: isDelivered
          ? ('DELIVERED' as const)
          : isNotDelivered
            ? ('NOT_DELIVERED' as const)
            : ('IN_PROGRESS' as const),
        total: order.total,
        deliveryFee: order.deliveryFee,
        tip: order.tip,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        deliveryAddress: order.deliveryAddress,
        deliveryCity: order.deliveryCity || order.restaurant.city,
        cancellationReason: order.cancellationReason,
        createdAt: order.createdAt.toISOString(),
        actualPickupTime: order.actualPickupTime ? order.actualPickupTime.toISOString() : null,
        actualDeliveryTime: order.actualDeliveryTime ? order.actualDeliveryTime.toISOString() : null,
        cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
        restaurant: order.restaurant,
        customer: order.customer,
        items: order.items,
      };
    });

    if (courier.courierProfile?.lastLocationAt) {
      activityLogs.push({
        id: `gps-${courier.id}`,
        category: 'GPS_HEARTBEAT',
        title: courier.courierProfile.isAvailable
          ? 'GPS Heartbeat (Online)'
          : 'Last Known GPS Position (Offline)',
        description:
          courier.courierProfile.currentLatitude !== null &&
          courier.courierProfile.currentLongitude !== null
            ? `Coordinates: ${courier.courierProfile.currentLatitude.toFixed(5)}, ${courier.courierProfile.currentLongitude.toFixed(5)}`
            : 'Location status updated',
        city: courier.courierProfile.city || knownCities[0] || null,
        timestamp: courier.courierProfile.lastLocationAt.toISOString(),
      });
    }

    for (const req of courierRequests) {
      const routeLabel =
        req.type === 'CITY_CHANGE'
          ? `Area Transfer Request (${req.status}): ${req.currentCity || 'Unassigned'} → ${req.requestedCity || 'Unspecified'}`
          : `Quit Courier Request (${req.status})`;
      const reviewSuffix = req.reviewedAt
        ? ` · Reviewed by ${req.reviewedByAdmin?.name || 'Admin'}${req.reviewNote ? `: "${req.reviewNote}"` : ''}`
        : '';
      activityLogs.push({
        id: `creq-${req.id}`,
        category: 'COURIER_REQUEST',
        title: routeLabel,
        description: `Reason: ${req.reason}${reviewSuffix}`,
        status: req.status,
        city: req.requestedCity || req.currentCity || courier.courierProfile?.city || null,
        timestamp: (req.reviewedAt ?? req.createdAt).toISOString(),
      });
    }

    for (const log of auditLogs) {
      const detailsObj =
        log.details && typeof log.details === 'object' && !Array.isArray(log.details)
          ? (log.details as Record<string, unknown>)
          : null;
      const summary =
        typeof detailsObj?.summary === 'string' && detailsObj.summary.trim().length > 0
          ? detailsObj.summary.trim()
          : null;
      const reason =
        typeof detailsObj?.reason === 'string' && detailsObj.reason.trim().length > 0
          ? detailsObj.reason.trim()
          : null;
      const detailCity =
        typeof detailsObj?.city === 'string' && detailsObj.city.trim().length > 0
          ? detailsObj.city.trim()
          : null;

      const adminLine = `By ${log.admin.name} (${log.admin.email})`;
      const description = summary
        ? `${summary}${reason ? ` · Note: ${reason}` : ''} — ${adminLine}`
        : reason
          ? `${reason} — ${adminLine}`
          : adminLine;

      activityLogs.push({
        id: log.id,
        category: 'ACCOUNT_AUDIT',
        title: log.action.replace(/_/g, ' '),
        description,
        city: detailCity,
        timestamp: log.createdAt.toISOString(),
      });
    }

    // Merge immutable courier portal activity logs (admin-only forensic trail)
    const portalLogModel = (
      prisma as unknown as {
        portalActivityLog?: {
          findMany?: (args: {
            where: { actorId: string; actorRole: string };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              action: string;
              summary: string;
              city: string | null;
              orderId: string | null;
              createdAt: Date;
            }>
          >;
        };
      }
    ).portalActivityLog;

    if (portalLogModel && typeof portalLogModel.findMany === 'function') {
      const rawPortalLogs = await portalLogModel.findMany({
        where: { actorId: courierId, actorRole: 'COURIER' },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      const portalLogs = Array.isArray(rawPortalLogs) ? rawPortalLogs : [];
      for (const pLog of portalLogs) {
        activityLogs.push({
          id: `portal-${pLog.id}`,
          category: 'COURIER_PORTAL',
          title: pLog.action.replace(/_/g, ' '),
          description: pLog.summary,
          city: pLog.city,
          timestamp: pLog.createdAt.toISOString(),
        });
      }
    }

    activityLogs.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // Unified 20-per-page & Day-by-Day log pagination + category/keyword filtering
    const logQuery = parseLogQueryParams(request.nextUrl.searchParams, {
      prefix: 'log',
      defaultLimit: DEFAULT_LOG_PAGE_SIZE,
    });
    const logCategory = (request.nextUrl.searchParams.get('logCategory') || 'ALL').trim().toUpperCase();

    const logCategoryCounts = {
      ALL: activityLogs.length,
      COURIER_PORTAL: activityLogs.filter(
        (l) => l.category === 'COURIER_PORTAL' || l.category === 'GPS_HEARTBEAT'
      ).length,
      COURIER_REQUEST: activityLogs.filter((l) => l.category === 'COURIER_REQUEST').length,
      DELIVERY_EVENT: activityLogs.filter((l) => l.category === 'DELIVERY_EVENT').length,
      ACCOUNT_AUDIT: activityLogs.filter((l) => l.category === 'ACCOUNT_AUDIT').length,
    };

    const categoryFilteredLogs =
      logCategory === 'ALL'
        ? activityLogs
        : logCategory === 'COURIER_PORTAL'
          ? activityLogs.filter(
              (l) => l.category === 'COURIER_PORTAL' || l.category === 'GPS_HEARTBEAT'
            )
          : activityLogs.filter((l) => l.category === logCategory);

    const paginatedLogs = paginateTimelineEntries(categoryFilteredLogs, {
      getTimestamp: (entry) => entry.timestamp,
      getSearchText: (entry) =>
        `${entry.title} ${entry.description} ${entry.orderNumber || ''} ${entry.city || ''} ${entry.status || ''}`,
      query: logQuery,
    });

    const terminalTotal = deliveredCount + notDeliveredCount;
    const successRatePercent =
      terminalTotal > 0 ? Math.round((deliveredCount / terminalTotal) * 100) : 100;

    return NextResponse.json({
      courier: {
        id: courier.id,
        name: courier.name,
        email: courier.email,
        phone: courier.phone,
        role: courier.role,
        isActive: courier.isActive,
        lastLoginAt: courier.lastLoginAt ? courier.lastLoginAt.toISOString() : null,
        createdAt: courier.createdAt.toISOString(),
        city: courier.courierProfile?.city || latestApp?.city || knownCities[0] || null,
        citiesOperated: knownCities,
        vehicleType: courier.courierProfile?.vehicleType || 'MOTORCYCLE',
        licensePlate: courier.courierProfile?.licensePlate || null,
        isAvailable: Boolean(courier.courierProfile?.isAvailable),
        currentLatitude: courier.courierProfile?.currentLatitude ?? null,
        currentLongitude: courier.courierProfile?.currentLongitude ?? null,
        lastLocationAt: courier.courierProfile?.lastLocationAt
          ? courier.courierProfile.lastLocationAt.toISOString()
          : null,
        rating: courier.courierProfile?.rating ?? 5.0,
        suspensionInfo:
          latestApp?.status === 'SUSPENDED'
            ? {
                isSuspended: true,
                applicationId: latestApp.id,
                reason: latestApp.reviewNote,
                suspendedAt: latestApp.reviewedAt ? latestApp.reviewedAt.toISOString() : null,
              }
            : null,
      },
      stats: {
        activeCount,
        deliveredCount,
        notDeliveredCount,
        successRatePercent,
        totalDeliveryFeesEarned: Math.round(totalDeliveryFeesEarned * 100) / 100,
        totalTipsEarned: Math.round(totalTipsEarned * 100) / 100,
      },
      deliveries,
      activityLogs: paginatedLogs.items,
      activityPagination: paginatedLogs.pagination,
      availableLogDays: paginatedLogs.availableDays,
      logCategoryCounts,
      activeLogDate: paginatedLogs.window.activeDate,
      activeLogRange: paginatedLogs.window.activeRange,
    });
  } catch (error) {
    console.error('[AdminCourierDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load courier details' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const { id: courierId } = await params;
    const body = await request.json();
    const parsed = moderateCourierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid courier moderation payload' },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const reason = (parsed.data.reason || '').trim();

    if (action === 'SUSPEND' && reason.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a clear reason explaining why this courier is being suspended.' },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: courierId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        courierProfile: {
          select: {
            city: true,
            vehicleType: true,
            licensePlate: true,
          },
        },
        addresses: {
          where: { isActive: true },
          select: { city: true },
          take: 3,
        },
      },
    });

    if (!target) {
      return NextResponse.json({ error: 'Courier user not found' }, { status: 404 });
    }
    if (target.role === 'ADMIN') {
      return NextResponse.json(
        { error: 'Administrator accounts cannot be moderated via courier controls' },
        { status: 403 }
      );
    }

    const latestApp = await prisma.courierApplication.findFirst({
      where: { userId: courierId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, city: true, status: true, vehicleType: true, licensePlate: true },
    });

    const recentOrders = await prisma.order.findMany({
      where: { courierId },
      select: { deliveryCity: true, restaurant: { select: { city: true } } },
      take: 25,
    });

    const knownCities = Array.from(
      new Set(
        [
          target.courierProfile?.city,
          latestApp?.city,
          ...target.addresses.map((a) => a.city),
          ...recentOrders.map((o) => o.restaurant.city),
          ...recentOrders.map((o) => o.deliveryCity),
        ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      )
    );

    const hasAccess =
      ctx.isGlobal ||
      (knownCities.length > 0 && knownCities.some((city) => canAdminAccessCity(ctx, city)));

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Forbidden — This courier operates outside your administrative area' },
        { status: 403 }
      );
    }

    const primaryCity = knownCities[0] || target.courierProfile?.city || latestApp?.city || 'Unknown';
    const clientIp = getClientIP(request);
    const now = new Date();

    if (action === 'SUSPEND') {
      if (target.role !== 'COURIER') {
        return NextResponse.json(
          { error: 'This user is not currently an active courier.' },
          { status: 400 }
        );
      }

      // Block suspension while carrying already picked-up food
      const pickedUpCount = await prisma.order.count({
        where: {
          courierId,
          status: { in: ['PICKED_UP', 'ON_THE_WAY'] },
        },
      });
      if (pickedUpCount > 0) {
        return NextResponse.json(
          {
            error:
              'Cannot suspend courier while they have an active order already picked up or on the way. Resolve the in-transit delivery first.',
          },
          { status: 409 }
        );
      }

      const result = await prisma.$transaction(async (tx) => {
        // Release any pre-pickup orders back into the queue so customers aren't stuck
        const prePickupOrders = await tx.order.findMany({
          where: {
            courierId,
            status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
          },
          select: { id: true, status: true },
        });

        for (const ord of prePickupOrders) {
          await tx.order.update({
            where: { id: ord.id },
            data: {
              courierId: null,
              courierAssignedAt: null,
              statusHistory: {
                create: {
                  status: ord.status,
                  note: 'Courier suspended before pickup — order returned to available courier queue',
                  changedBy: ctx.adminId,
                },
              },
            },
          });
        }

        await tx.user.update({
          where: { id: courierId },
          data: { role: 'CUSTOMER' },
        });

        if (target.courierProfile) {
          await tx.courierProfile.update({
            where: { userId: courierId },
            data: { isAvailable: false },
          });
        }

        let applicationId: string;
        if (latestApp) {
          const updatedApp = await tx.courierApplication.update({
            where: { id: latestApp.id },
            data: {
              status: 'SUSPENDED',
              // Keep latestApp.city synced with courier's actual operating city so appeals route to the suspending area admins
              ...(primaryCity !== 'Unknown' ? { city: primaryCity } : {}),
              reviewNote: reason,
              reviewedByAdminId: ctx.adminId,
              reviewedAt: now,
            },
          });
          applicationId = updatedApp.id;
          await tx.courierApplicationMessage.create({
            data: {
              applicationId,
              senderId: ctx.adminId,
              isFromAdmin: true,
              content: `Courier access suspended: ${reason}`,
            },
          });
        } else {
          const createdApp = await tx.courierApplication.create({
            data: {
              userId: courierId,
              city: primaryCity,
              phone: target.phone || 'Not provided',
              vehicleType: target.courierProfile?.vehicleType || 'MOTORCYCLE',
              licensePlate: target.courierProfile?.licensePlate || null,
              status: 'SUSPENDED',
              reviewNote: reason,
              reviewedByAdminId: ctx.adminId,
              reviewedAt: now,
              messages: {
                create: {
                  senderId: ctx.adminId,
                  isFromAdmin: true,
                  content: `Courier access suspended: ${reason}`,
                },
              },
            },
          });
          applicationId = createdApp.id;
        }

        await tx.notification.create({
          data: {
            userId: courierId,
            type: 'SYSTEM',
            title: 'Courier Access Suspended',
            message: `Your courier privileges were suspended: ${reason}. Visit "Become a Courier" in your profile to view details or contact your area admin.`,
            region: primaryCity,
            data: { applicationId, url: '/profile/become-courier' },
          },
        });

        return { applicationId, releasedPrePickupOrders: prePickupOrders.length };
      });

      await createAuditLog({
        action: 'COURIER_SUSPENDED',
        adminId: ctx.adminId,
        targetId: courierId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: `Suspended courier ${target.name} (${target.email}) in ${primaryCity} and reverted account to CUSTOMER`,
          entityName: target.name,
          city: primaryCity,
          reason,
          changes: [
            { field: 'role', label: 'Account Role', from: 'COURIER', to: 'CUSTOMER' },
            { field: 'courierStatus', label: 'Courier Status', from: 'APPROVED', to: 'SUSPENDED' },
          ],
          metadata: {
            email: target.email,
            applicationId: result.applicationId,
            releasedPrePickupOrders: result.releasedPrePickupOrders,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        message: 'Courier suspended and reverted to CUSTOMER role',
        applicationId: result.applicationId,
        releasedPrePickupOrders: result.releasedPrePickupOrders,
      });
    }

    // REINSTATE
    if (target.role === 'COURIER') {
      return NextResponse.json(
        { error: 'This user already has active COURIER privileges.' },
        { status: 400 }
      );
    }

    const reinstateNote = reason || 'Courier access reinstated by area administrator.';

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: courierId },
        data: { role: 'COURIER' },
      });

      await tx.courierProfile.upsert({
        where: { userId: courierId },
        create: {
          userId: courierId,
          city: primaryCity !== 'Unknown' ? primaryCity : null,
          vehicleType: latestApp?.vehicleType || 'MOTORCYCLE',
          licensePlate: latestApp?.licensePlate || null,
          isAvailable: false,
        },
        update: {
          isAvailable: false,
          ...(primaryCity !== 'Unknown' ? { city: primaryCity } : {}),
        },
      });

      if (latestApp) {
        await tx.courierApplication.update({
          where: { id: latestApp.id },
          data: {
            status: 'APPROVED',
            reviewNote: reinstateNote,
            reviewedByAdminId: ctx.adminId,
            reviewedAt: now,
          },
        });
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: latestApp.id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: `Courier access reinstated: ${reinstateNote}`,
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: courierId,
          type: 'SYSTEM',
          title: 'Courier Access Reinstated',
          message: `Your courier privileges for ${primaryCity} have been reinstated. You can open the Courier Portal again.`,
          region: primaryCity,
          data: { url: '/courier' },
        },
      });
    });

    await createAuditLog({
      action: 'COURIER_REINSTATED',
      adminId: ctx.adminId,
      targetId: courierId,
      targetType: 'USER',
      details: buildRichAuditDetails({
        summary: `Reinstated courier ${target.name} (${target.email}) in ${primaryCity}`,
        entityName: target.name,
        city: primaryCity,
        reason: reason || null,
        changes: [
          { field: 'role', label: 'Account Role', from: target.role, to: 'COURIER' },
          { field: 'courierStatus', label: 'Courier Status', from: 'SUSPENDED', to: 'APPROVED' },
        ],
        metadata: { email: target.email, applicationId: latestApp?.id ?? null },
      }),
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      message: 'Courier privileges reinstated',
    });
  } catch (error) {
    console.error('[AdminCourierDetail PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to moderate courier' }, { status: 500 });
  }
}
