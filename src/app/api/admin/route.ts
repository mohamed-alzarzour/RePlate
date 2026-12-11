// Admin API Routes - Regional jurisdiction enforced & all mutations audit-logged
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { UserRole, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
  parseAdminScopeMode,
  expandCityMatchers,
  buildScopedRestaurantWhere,
  buildScopedOrderWhere,
  buildScopedUserWhere,
  buildScopedModRequestWhere,
  buildScopedCustomerTicketWhere,
} from '@/lib/admin-auth';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import { areCitiesMatching } from '@/lib/city-match';
import { andWhere } from '@/lib/admin-jurisdiction';
import { paymentService } from '@/lib/payment';
import {
  InventoryReactivationError,
  releaseOrderInventory,
  reserveOrderInventoryForReactivation,
} from '@/lib/services/order-inventory';
import {
  cancelOrderWithRefund,
  OrderCancellationError,
  recomputeOrderGroupStatus,
} from '@/lib/services/order-cancellation';
import { emitOrderEvent } from '@/lib/services/order-status';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'pending';
    const scopeMode = parseAdminScopeMode(searchParams.get('scope'));
    const cityParam = searchParams.get('city')?.trim() || '';

    const cityFilterClause: Prisma.RestaurantWhereInput =
      cityParam && canAdminAccessCity(ctx, cityParam, scopeMode)
        ? {
            OR: expandCityMatchers([cityParam]).map((c) => ({
              city: { equals: c, mode: 'insensitive' as const },
            })),
          }
        : {};

    const restaurantScope = andWhere(
      buildScopedRestaurantWhere(ctx, scopeMode),
      cityFilterClause
    ) as Prisma.RestaurantWhereInput;
    const orderScope: Prisma.OrderWhereInput =
      Object.keys(cityFilterClause).length > 0
        ? { restaurant: restaurantScope }
        : buildScopedOrderWhere(ctx, scopeMode);
    const baseUserScope = buildScopedUserWhere(ctx, scopeMode);
    const userCityFilterClause: Prisma.UserWhereInput =
      cityParam && canAdminAccessCity(ctx, cityParam, scopeMode)
        ? (() => {
            const matchers = expandCityMatchers([cityParam]).map((c) => ({
              city: { equals: c, mode: 'insensitive' as const },
            }));
            return {
              OR: [
                { addresses: { some: { isActive: true, OR: matchers } } },
                { ownedRestaurants: { some: { OR: matchers } } },
                { courierProfile: { is: { OR: matchers } } },
                { orders: { some: { restaurant: { OR: matchers } } } },
                { courierDeliveries: { some: { restaurant: { OR: matchers } } } },
              ],
            };
          })()
        : {};
    const userScope = andWhere(baseUserScope, userCityFilterClause) as Prisma.UserWhereInput;

    const meta = {
      isReadOnlyOversight: ctx.isGlobal,
      callerIsGlobalAdmin: ctx.isGlobal,
      adminTier: ctx.adminTier,
      adminScopeRegion: ctx.adminScopeRegion,
      directCities: ctx.adminJurisdiction,
      effectiveCities: ctx.effectiveCities,
      scopeMode,
    };

    switch (tab) {
      case 'pending': {
        const pendingRestaurants = await prisma.restaurant.findMany({
          where: andWhere({ isApproved: false, isActive: true }, restaurantScope),
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { menuItems: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json({ pendingRestaurants, ...meta });
      }

      case 'restaurants': {
        const restaurants = await prisma.restaurant.findMany({
          where: restaurantScope,
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { menuItems: true, orders: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 150,
        });
        return NextResponse.json({ restaurants, ...meta });
      }

      case 'orders': {
        const orders = await prisma.order.findMany({
          where: orderScope,
          include: {
            customer: { select: { id: true, name: true, email: true } },
            restaurant: { select: { id: true, name: true, city: true } },
            items: { select: { name: true, quantity: true, totalPrice: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 150,
        });
        return NextResponse.json({ orders, ...meta });
      }

      case 'users': {
        const q = searchParams.get('q')?.trim() || '';
        const roleParam = searchParams.get('role')?.trim() || '';
        const statusParam = searchParams.get('status')?.trim() || '';
        const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
        const rawLimit = Number.parseInt(searchParams.get('limit') || '25', 10);
        const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
        const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 25;

        const filterWhere: Prisma.UserWhereInput = {};
        if (q) {
          filterWhere.OR = [
            { name: { contains: q, mode: 'insensitive' } },
            { surname: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q, mode: 'insensitive' } },
            { employeeNumber: { contains: q, mode: 'insensitive' } },
          ];
        }
        const validRoles = new Set<string>(Object.values(UserRole));
        if (roleParam && validRoles.has(roleParam)) {
          // Non-global admins never manage ADMIN rows in Users Directory
          if (ctx.isGlobal || roleParam !== 'ADMIN') {
            filterWhere.role = roleParam as UserRole;
          }
        }
        if (statusParam === 'active') filterWhere.isActive = true;
        if (statusParam === 'banned') filterWhere.isActive = false;

        const where = andWhere(userScope, filterWhere) as Prisma.UserWhereInput;

        const [users, total] = await Promise.all([
          prisma.user.findMany({
            where,
            select: {
              id: true,
              name: true,
              surname: true,
              email: true,
              phone: true,
              employeeNumber: true,
              department: true,
              jobTitle: true,
              adminJurisdiction: true,
              role: true,
              isActive: true,
              bannedAt: true,
              banExpiresAt: true,
              banReason: true,
              bannedByAdmin: {
                select: { id: true, name: true, employeeNumber: true },
              },
              emailVerified: true,
              createdAt: true,
              lastLoginAt: true,
              addresses: {
                where: { isActive: true },
                orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { city: true },
              },
              ownedRestaurants: {
                take: 1,
                select: { city: true },
              },
              courierProfile: {
                select: { city: true },
              },
              _count: { select: { orders: true } },
            },
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
          }),
          prisma.user.count({ where }),
        ]);

        return NextResponse.json({
          users: users.map((u) => ({
            ...u,
            primaryCity:
              u.courierProfile?.city ||
              u.ownedRestaurants?.[0]?.city ||
              u.addresses?.[0]?.city ||
              (u.adminJurisdiction?.[0] ?? null),
          })),
          ...meta,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
          },
        });
      }

      case 'contacts': {
        const [users, restaurants] = await Promise.all([
          prisma.user.findMany({
            where: userScope,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
          prisma.restaurant.findMany({
            where: restaurantScope,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              city: true,
              owner: { select: { name: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
        ]);
        return NextResponse.json({ users, restaurants, ...meta });
      }

      case 'stats': {
        const fourteenDaysAgo = new Date();
        fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
        fourteenDaysAgo.setHours(0, 0, 0, 0);

        const modRequestScope = buildScopedModRequestWhere(ctx, scopeMode);
        const ticketCountWhere: Prisma.SupportTicketWhereInput = ctx.isGlobal
          ? {
              channel: 'ADMIN_INTERNAL',
              targetAdminId: ctx.adminId,
              status: { in: ['OPEN', 'IN_PROGRESS'] },
            }
          : (andWhere(
              buildScopedCustomerTicketWhere(ctx, scopeMode),
              { status: { in: ['OPEN', 'IN_PROGRESS'] } }
            ) as Prisma.SupportTicketWhereInput);

        const [
          totalUsers,
          totalRestaurants,
          pendingCount,
          totalOrders,
          totalRevenue,
          recentOrdersForCharts,
          rescueOrderCount,
          activeRescueListings,
          openTickets,
          pendingModRequests,
          pendingInternalInbox,
          adminRoster,
        ] = await Promise.all([
          prisma.user.count({ where: userScope }),
          prisma.restaurant.count({ where: restaurantScope }),
          prisma.restaurant.count({
            where: andWhere({ isApproved: false, isActive: true }, restaurantScope),
          }),
          prisma.order.count({ where: orderScope }),
          prisma.order.aggregate({
            where: andWhere({ paymentStatus: 'COMPLETED' }, orderScope),
            _sum: { total: true },
          }),
          prisma.order.findMany({
            where: andWhere(
              { createdAt: { gte: fourteenDaysAgo }, status: { notIn: ['CANCELLED', 'REFUNDED'] } },
              orderScope
            ),
            select: {
              total: true,
              currency: true,
              createdAt: true,
              isRescueOrder: true,
              restaurant: { select: { city: true } },
            },
          }),
          prisma.order.count({
            where: andWhere({ isRescueOrder: true, status: { notIn: ['CANCELLED', 'REFUNDED'] } }, orderScope),
          }),
          prisma.nightlyRescueItem.count({
            where: { status: 'ACTIVE', restaurant: restaurantScope },
          }),
          prisma.supportTicket.count({ where: ticketCountWhere }),
          prisma.modificationRequest.count({
            where: andWhere(
              { status: { in: ['PENDING', 'CHANGES_REQUESTED'] } },
              modRequestScope
            ),
          }),
          ctx.adminTier === 'GLOBAL' || ctx.adminTier === 'REGION'
            ? prisma.supportTicket.count({
                where: {
                  channel: 'ADMIN_INTERNAL',
                  targetAdminId: ctx.adminId,
                  status: { in: ['OPEN', 'IN_PROGRESS'] },
                },
              })
            : Promise.resolve(0),
          ctx.isGlobal
            ? prisma.user.findMany({
                where: { role: 'ADMIN', isActive: true },
                select: {
                  id: true,
                  name: true,
                  email: true,
                  adminTier: true,
                  adminJurisdiction: true,
                  adminScopeRegion: true,
                  supervisorId: true,
                },
              })
            : Promise.resolve([]),
        ]);

        let superAdminCount = 0;
        let regionAdminCount = 0;
        let cityAdminCount = 0;
        const coveredCities: string[] = [];
        for (const a of adminRoster) {
          const t = resolveAdminTier(a);
          if (t === 'GLOBAL') superAdminCount += 1;
          else if (t === 'REGION') {
            regionAdminCount += 1;
            coveredCities.push(
              ...getEffectiveAdminCities(
                a as AdminHierarchyNode,
                adminRoster as AdminHierarchyNode[],
                'region'
              )
            );
          } else {
            cityAdminCount += 1;
            coveredCities.push(...(a.adminJurisdiction || []));
          }
        }

        // 14-day daily trend map
        const trendMap = new Map<string, { date: string; revenue: number; orders: number }>();
        for (let i = 0; i < 14; i++) {
          const d = new Date(fourteenDaysAgo);
          d.setDate(d.getDate() + i);
          const key = d.toISOString().split('T')[0];
          trendMap.set(key, { date: key, revenue: 0, orders: 0 });
        }
        const cityMap = new Map<string, { city: string; orders: number; revenue: number }>();

        for (const o of recentOrdersForCharts) {
          const key = o.createdAt.toISOString().split('T')[0];
          const day = trendMap.get(key);
          if (day) {
            day.orders += 1;
            day.revenue = Math.round((day.revenue + o.total) * 100) / 100;
          }
          const city = o.restaurant?.city || 'Other';
          const curr = cityMap.get(city) || { city, orders: 0, revenue: 0 };
          curr.orders += 1;
          curr.revenue = Math.round((curr.revenue + o.total) * 100) / 100;
          cityMap.set(city, curr);
        }

        const primaryCurrency =
          recentOrdersForCharts.find((o) => Boolean(o.currency))?.currency || 'TRY';

        const uncoveredRegions = ctx.isGlobal
          ? Array.from(cityMap.keys()).filter(
              (city) =>
                city !== 'Other' && !coveredCities.some((covered) => areCitiesMatching(covered, city))
            )
          : [];

        return NextResponse.json({
          stats: {
            totalUsers,
            totalRestaurants,
            pendingApprovals: pendingCount,
            totalOrders,
            totalRevenue: totalRevenue._sum.total || 0,
            primaryCurrency,
            adminJurisdiction: ctx.adminJurisdiction,
            effectiveCities: ctx.effectiveCities,
            adminTier: ctx.adminTier,
            adminScopeRegion: ctx.adminScopeRegion,
            isReadOnlyOversight: ctx.isGlobal,
            scopeMode,
            uncoveredRegions,
            openTickets,
            pendingInternalInbox,
            pendingModRequests,
            adminSummary: ctx.isGlobal
              ? {
                  totalAdmins: adminRoster.length,
                  superAdminCount,
                  regionAdminCount,
                  cityAdminCount,
                }
              : undefined,
            rescueSummary: {
              totalRescueOrders: rescueOrderCount,
              activeListings: activeRescueListings,
              estimatedCo2SavedKg: Math.round(rescueOrderCount * 2.5 * 10) / 10,
            },
            trend: Array.from(trendMap.values()),
            regionalBreakdown: Array.from(cityMap.values())
              .sort((a, b) => b.revenue - a.revenue)
              .slice(0, 6),
          },
          ...meta,
        });
      }

      case 'changes':
        return NextResponse.json({ success: true });

      default:
        return NextResponse.json({ error: 'Invalid tab' }, { status: 400 });
    }
  } catch (error) {
    console.error('[Admin GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
  }
}

const adminActionSchema = z.object({
  action: z.enum([
    'approve_restaurant',
    'reject_restaurant',
    'suspend_restaurant',
    'reinstate_restaurant',
    'cancel_order',
    'reactivate_order',
    'refund_order',
  ]),
  id: z.string().min(1, 'Target ID is required'),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const parsed = adminActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid action payload' },
        { status: 400 }
      );
    }

    const { action, id, reason } = parsed.data;
    const clientIp = getClientIP(request);

    if (
      action === 'approve_restaurant' ||
      action === 'reject_restaurant' ||
      action === 'suspend_restaurant' ||
      action === 'reinstate_restaurant'
    ) {
      const targetRestaurant = await prisma.restaurant.findUnique({
        where: { id },
        select: { id: true, name: true, slug: true, city: true, ownerId: true },
      });
      if (!targetRestaurant) {
        return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
      }
      if (!canAdminAccessCity(ctx, targetRestaurant.city)) {
        return NextResponse.json(
          { error: 'Restaurant is outside your administrative jurisdiction' },
          { status: 403 }
        );
      }

      if (action === 'approve_restaurant') {
        // Set BOTH isApproved and isVerified so restaurant immediately appears on homepage & search
        const approved = await prisma.$transaction(async (tx) => {
          const rest = await tx.restaurant.update({
            where: { id },
            data: { isApproved: true, isVerified: true, isActive: true },
          });
          await tx.notification.create({
            data: {
              userId: targetRestaurant.ownerId,
              type: 'SYSTEM',
              title: 'Restaurant Approved!',
              message: `${targetRestaurant.name} has been approved and is now live on RePlate.`,
              region: targetRestaurant.city,
              data: { restaurantId: id, url: '/restaurant/dashboard' },
            },
          });
          return rest;
        });

        await createAuditLog({
          action: 'RESTAURANT_APPROVED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: buildRichAuditDetails({
            summary: `Approved and published restaurant "${approved.name}" in ${targetRestaurant.city}`,
            entityName: approved.name,
            city: targetRestaurant.city,
            changes: [
              { field: 'isApproved', label: 'Approval Status', from: false, to: true },
              { field: 'isVerified', label: 'Verified Badge', from: false, to: true },
            ],
            metadata: { restaurantName: approved.name },
          }),
          ipAddress: clientIp,
        });

        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');

        return NextResponse.json({
          success: true,
          message: 'Restaurant approved and verified',
          restaurant: approved,
        });
      }

      if (action === 'reject_restaurant') {
        const rejected = await prisma.$transaction(async (tx) => {
          const rest = await tx.restaurant.update({
            where: { id },
            data: { isApproved: false, isVerified: false, isActive: false },
          });
          await tx.notification.create({
            data: {
              userId: targetRestaurant.ownerId,
              type: 'SYSTEM',
              title: 'Restaurant Application Rejected',
              message: reason
                ? `${targetRestaurant.name} was not approved: ${reason}`
                : `${targetRestaurant.name} was not approved. Please contact support for details.`,
              region: targetRestaurant.city,
              data: { restaurantId: id, url: '/restaurant/dashboard' },
            },
          });
          return rest;
        });

        await createAuditLog({
          action: 'RESTAURANT_REJECTED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: buildRichAuditDetails({
            summary: `Rejected restaurant application "${rejected.name}" (${targetRestaurant.city})${reason ? ` — ${reason}` : ''}`,
            entityName: rejected.name,
            city: targetRestaurant.city,
            reason: reason ?? null,
            changes: [{ field: 'isActive', label: 'Store Active', from: true, to: false }],
            metadata: { restaurantName: rejected.name },
          }),
          ipAddress: clientIp,
        });

        return NextResponse.json({
          success: true,
          message: 'Restaurant rejected',
          restaurant: rejected,
        });
      }

      if (action === 'suspend_restaurant') {
        const suspended = await prisma.restaurant.update({
          where: { id },
          data: { isActive: false },
        });
        await createAuditLog({
          action: 'RESTAURANT_SUSPENDED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: buildRichAuditDetails({
            summary: `Suspended restaurant "${suspended.name}" (${targetRestaurant.city})${reason ? ` — ${reason}` : ''}`,
            entityName: suspended.name,
            city: targetRestaurant.city,
            reason: reason ?? null,
            changes: [{ field: 'isActive', label: 'Store Active', from: true, to: false }],
            metadata: { restaurantName: suspended.name },
          }),
          ipAddress: clientIp,
        });
        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');
        return NextResponse.json({ success: true, message: 'Restaurant suspended', restaurant: suspended });
      }

      const reinstated = await prisma.restaurant.update({
        where: { id },
        data: { isActive: true, isApproved: true, isVerified: true },
      });
      await createAuditLog({
        action: 'RESTAURANT_REINSTATED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'RESTAURANT',
        details: buildRichAuditDetails({
          summary: `Reinstated restaurant "${reinstated.name}" (${targetRestaurant.city})`,
          entityName: reinstated.name,
          city: targetRestaurant.city,
          changes: [{ field: 'isActive', label: 'Store Active', from: false, to: true }],
          metadata: { restaurantName: reinstated.name },
        }),
        ipAddress: clientIp,
      });
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      return NextResponse.json({ success: true, message: 'Restaurant reinstated', restaurant: reinstated });
    }

    // Order actions
    const targetOrder = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true } },
        restaurant: { select: { id: true, name: true, city: true, ownerId: true } },
        items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
      },
    });

    if (!targetOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (!canAdminAccessCity(ctx, targetOrder.restaurant.city)) {
      return NextResponse.json(
        { error: 'Order is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    if (action === 'cancel_order') {
      if (targetOrder.status === 'DELIVERED' || targetOrder.status === 'CANCELLED' || targetOrder.status === 'REFUNDED') {
        return NextResponse.json(
          { error: `Cannot cancel an order in ${targetOrder.status} state` },
          { status: 400 }
        );
      }

      const outcome = await cancelOrderWithRefund({
        orderId: id,
        actorId: ctx.adminId,
        actorRole: 'ADMIN',
        reason: reason || 'Cancelled by administrator',
        autoRefundStripe: true,
        releaseStock: true,
        clearPrePickupCourier: true,
        notifyCustomer: true,
        notifyRestaurant: true,
      });

      await createAuditLog({
        action: 'ORDER_CANCELLED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Cancelled order ${outcome.order.orderNumber} (₺${outcome.order.total.toFixed(2)}) from "${targetOrder.restaurant.name}" for ${targetOrder.customer.name}${outcome.refundId ? ` with automatic Stripe refund ${outcome.refundId}` : ''}`,
          entityName: outcome.order.orderNumber,
          city: targetOrder.restaurant.city,
          reason: reason ?? null,
          changes: [
            { field: 'status', label: 'Order Status', from: targetOrder.status, to: 'CANCELLED' },
            ...(outcome.refundId
              ? [{ field: 'paymentStatus', label: 'Payment Status', from: targetOrder.paymentStatus, to: 'REFUNDED' }]
              : []),
          ],
          metadata: {
            orderNumber: outcome.order.orderNumber,
            total: outcome.order.total,
            stripeRefundId: outcome.refundId,
            releasedCourierId: outcome.releasedCourierId,
            customerName: targetOrder.customer.name,
            restaurantName: targetOrder.restaurant.name,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        message: outcome.refundId ? 'Order cancelled and refunded' : 'Order cancelled',
        refundId: outcome.refundId,
        order: outcome.order,
      });
    }

    if (action === 'reactivate_order') {
      if (targetOrder.status !== 'CANCELLED') {
        return NextResponse.json(
          { error: `Only cancelled orders can be reactivated (current status: ${targetOrder.status})` },
          { status: 400 }
        );
      }
      if (targetOrder.paymentStatus === 'REFUNDED') {
        return NextResponse.json(
          { error: 'Refunded orders cannot be reactivated. Please ask the customer to place a new order.' },
          { status: 400 }
        );
      }
      if (targetOrder.paymentStatus === 'FAILED' || targetOrder.paymentStatus === 'PROCESSING') {
        return NextResponse.json(
          {
            error:
              'Unpaid or failed card orders cannot be reactivated. Please ask the customer to place a new order.',
          },
          { status: 400 }
        );
      }

      const reactivateNote = reason
        ? `Order reactivated by administrator: ${reason}`
        : 'Order reactivated by administrator upon customer request';
      const now = new Date();

      const reactivatedOrder = await prisma.$transaction(async (tx) => {
        await reserveOrderInventoryForReactivation(tx, id, targetOrder.items, now);

        const updated = await tx.order.update({
          where: { id },
          data: {
            status: 'CONFIRMED',
            cancelledAt: null,
            cancelledBy: null,
            cancellationReason: null,
            courierId: null,
            courierAssignedAt: null,
            statusHistory: {
              create: {
                status: 'CONFIRMED',
                note: reactivateNote,
                changedBy: ctx.adminId,
              },
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: targetOrder.customerId,
            type: 'ORDER_UPDATE',
            title: `Order ${targetOrder.orderNumber} Reactivated`,
            message: `Good news! Support reactivated your order ${targetOrder.orderNumber} from ${targetOrder.restaurant.name}. It is now CONFIRMED.`,
            region: targetOrder.restaurant.city,
            data: { orderId: id, status: 'CONFIRMED', url: `/tracking/${id}` },
          },
        });

        if (targetOrder.restaurant.ownerId) {
          await tx.notification.create({
            data: {
              userId: targetOrder.restaurant.ownerId,
              type: 'ORDER_UPDATE',
              title: `Order Reactivated — ${targetOrder.orderNumber}`,
              message: `Administrator reactivated cancelled order ${targetOrder.orderNumber} (${reactivateNote}). Please resume preparation.`,
              region: targetOrder.restaurant.city,
              data: { orderId: id, status: 'CONFIRMED', url: '/restaurant/dashboard?tab=orders' },
            },
          });
        }

        await recomputeOrderGroupStatus(tx, targetOrder.orderGroupId);

        return updated;
      });

      await createAuditLog({
        action: 'ORDER_REACTIVATED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Reactivated cancelled order ${reactivatedOrder.orderNumber} (₺${reactivatedOrder.total.toFixed(2)}) from "${targetOrder.restaurant.name}" for ${targetOrder.customer.name}`,
          entityName: reactivatedOrder.orderNumber,
          city: targetOrder.restaurant.city,
          reason: reason ?? null,
          changes: [{ field: 'status', label: 'Order Status', from: 'CANCELLED', to: 'CONFIRMED' }],
          metadata: {
            orderNumber: reactivatedOrder.orderNumber,
            total: reactivatedOrder.total,
            customerName: targetOrder.customer.name,
            restaurantName: targetOrder.restaurant.name,
          },
        }),
        ipAddress: clientIp,
      });

      emitOrderEvent({
        type: 'status_updated',
        orderId: reactivatedOrder.id,
        restaurantId: targetOrder.restaurant.id,
        status: 'CONFIRMED',
        note: reactivateNote,
        timestamp: now.toISOString(),
      });

      return NextResponse.json({
        success: true,
        message: 'Order reactivated',
        order: reactivatedOrder,
      });
    }

    // refund_order — calls real Stripe Refund API when order was paid via Stripe
    if (targetOrder.paymentStatus === 'REFUNDED') {
      return NextResponse.json({ error: 'Order already refunded' }, { status: 400 });
    }

    const existingRefunded =
      typeof targetOrder.refundedAmount === 'number' ? targetOrder.refundedAmount : 0;
    const remainingRefundable = Math.max(
      0,
      Math.round((targetOrder.total - existingRefunded) * 100) / 100
    );

    let stripeRefundId: string | null = null;
    if (
      targetOrder.paymentIntentId &&
      targetOrder.paymentStatus === 'COMPLETED' &&
      remainingRefundable > 0 &&
      (targetOrder.paymentMethod === 'CREDIT_CARD' || targetOrder.paymentMethod === 'DEBIT_CARD')
    ) {
      try {
        const refund = await paymentService.refundPayment({
          paymentIntentId: targetOrder.paymentIntentId,
          amountTry: remainingRefundable,
          currency: targetOrder.currency || 'TRY',
          reason: 'requested_by_customer',
          metadata: {
            orderId: targetOrder.id,
            ...(targetOrder.orderGroupId ? { orderGroupId: targetOrder.orderGroupId } : {}),
            adminId: ctx.adminId,
          },
          idempotencyKey: `admin-refund-${targetOrder.id}-${Math.round(remainingRefundable * 100)}`,
        });
        stripeRefundId = refund.refundId;
      } catch (err) {
        console.error(
          '[Admin Refund] Stripe refund failed:',
          err instanceof Error ? err.message : 'Unknown'
        );
        return NextResponse.json(
          {
            error:
              'Stripe refund failed. Verify Stripe keys and PaymentIntent status before retrying.',
          },
          { status: 502 }
        );
      }
    }

    const now = new Date();
    const isPreDeliveryRefund = !['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(targetOrder.status);
    const isPrePickupCourier =
      Boolean(targetOrder.courierId) &&
      ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'].includes(targetOrder.status);

    const refundedOrder = await prisma.$transaction(async (tx) => {
      if (isPreDeliveryRefund) {
        await releaseOrderInventory(
          tx,
          id,
          targetOrder.items,
          reason || 'Refunded by administrator',
          now,
          { couponId: targetOrder.couponId ?? null }
        );
      }

      const updated = await tx.order.update({
        where: { id },
        data: {
          status: 'REFUNDED',
          paymentStatus: 'REFUNDED',
          refundedAmount: targetOrder.total,
          ...(isPrePickupCourier ? { courierId: null, courierAssignedAt: null } : {}),
          statusHistory: {
            create: {
              status: 'REFUNDED',
              note: stripeRefundId
                ? `Stripe refund ${stripeRefundId} processed by admin (₺${remainingRefundable.toFixed(2)})${reason ? `: ${reason}` : ''}`
                : reason
                  ? `Refund processed by admin (₺${targetOrder.total.toFixed(2)}): ${reason}`
                  : `Refund processed by admin (₺${targetOrder.total.toFixed(2)})`,
              changedBy: ctx.adminId,
            },
          },
        },
      });

      if (stripeRefundId) {
        await tx.payment.create({
          data: {
            orderId: id,
            provider: 'STRIPE',
            externalId: stripeRefundId,
            amount: remainingRefundable,
            currency: targetOrder.currency || 'TRY',
            status: 'REFUNDED',
            metadata: {
              paymentIntentId: targetOrder.paymentIntentId,
              orderId: targetOrder.id,
              adminId: ctx.adminId,
              reason: reason ?? null,
            },
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: targetOrder.customerId,
          type: 'ORDER_UPDATE',
          title: 'Refund Processed',
          message: `Your refund of ₺${remainingRefundable.toFixed(2)} for order from ${targetOrder.restaurant.name} has been processed.`,
          data: { orderId: id, type: 'refund', refundId: stripeRefundId, url: `/tracking/${id}` },
          region: targetOrder.restaurant.city,
        },
      });

      if (isPrePickupCourier && targetOrder.courierId) {
        await tx.notification.create({
          data: {
            userId: targetOrder.courierId,
            type: 'ORDER_UPDATE',
            title: `Delivery Released — Order ${targetOrder.orderNumber}`,
            message: `Order ${targetOrder.orderNumber} from ${targetOrder.restaurant.name} was refunded before pickup. You have been released from this delivery.`,
            region: targetOrder.restaurant.city,
            data: { orderId: id, url: '/courier' },
          },
        });
      }

      await recomputeOrderGroupStatus(tx, targetOrder.orderGroupId);

      return updated;
    });

    emitOrderEvent({
      type: 'status_updated',
      orderId: refundedOrder.id,
      restaurantId: targetOrder.restaurant.id,
      status: 'REFUNDED',
      note: reason || 'Refund processed by administrator',
      timestamp: now.toISOString(),
    });

    await createAuditLog({
      action: 'ORDER_REFUNDED',
      adminId: ctx.adminId,
      targetId: id,
      targetType: 'ORDER',
      details: buildRichAuditDetails({
        summary: `Refunded ₺${refundedOrder.total.toFixed(2)} for order ${refundedOrder.orderNumber} (${targetOrder.restaurant.name}) to ${targetOrder.customer.name}${stripeRefundId ? ` via Stripe ${stripeRefundId}` : ''}`,
        entityName: refundedOrder.orderNumber,
        city: targetOrder.restaurant.city,
        reason: reason ?? null,
        changes: [
          { field: 'status', label: 'Order Status', from: targetOrder.status, to: 'REFUNDED' },
          { field: 'paymentStatus', label: 'Payment Status', from: targetOrder.paymentStatus, to: 'REFUNDED' },
        ],
        metadata: {
          orderNumber: refundedOrder.orderNumber,
          total: refundedOrder.total,
          stripeRefundId,
          customerName: targetOrder.customer.name,
          restaurantName: targetOrder.restaurant.name,
        },
      }),
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      refundId: stripeRefundId,
      message: `Refund of ₺${targetOrder.total.toFixed(2)} processed`,
      order: refundedOrder,
    });
  } catch (error) {
    if (error instanceof OrderCancellationError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    if (error instanceof InventoryReactivationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[Admin POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Action failed' }, { status: 500 });
  }
}
