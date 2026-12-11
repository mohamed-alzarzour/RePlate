// Admin Unified Scoped Search API — Pyramid-Scoped (GLOBAL -> REGION -> CITY)
// Searches Orders, Customers/Users, Restaurants, Couriers, Support Tickets, and Admins,
// and hydrates connected entities (Order -> Customer + Restaurant + Courier + Cancellation Actor).
import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  buildScopedUserWhere,
  buildScopedRestaurantWhere,
  buildScopedOrderWhere,
  buildScopedTicketWhere,
  resolveCitiesForScope,
  expandCityMatchers,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';
import {
  getVisibleLogAdminIds,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim() || '';

    if (!query || query.length < 2 || query.length > 100) {
      return NextResponse.json(
        { error: 'Query must be between 2 and 100 characters' },
        { status: 400 }
      );
    }

    const normalizedQuery = query.replace(/^#/, '').trim();
    const effectiveQuery = normalizedQuery.length >= 2 ? normalizedQuery : query;

    const userScope = buildScopedUserWhere(ctx, 'region');
    const restaurantScope = buildScopedRestaurantWhere(ctx, 'region');
    const orderScope = buildScopedOrderWhere(ctx, 'region');
    const ticketScope = buildScopedTicketWhere(ctx, 'region');

    const allowedCities = ctx.isGlobal
      ? []
      : expandCityMatchers(resolveCitiesForScope(ctx, 'region'));

    // Build courier scope: active couriers or suspended/former couriers operating in admin's cities
    const courierBaseWhere: Prisma.UserWhereInput = ctx.isGlobal
      ? {
          OR: [
            { role: 'COURIER' as const },
            { courierProfile: { isNot: null } },
          ],
        }
      : allowedCities.length === 0
        ? { id: '__no_assigned_cities__' }
        : {
            AND: [
              {
                OR: [
                  { role: 'COURIER' as const },
                  { courierProfile: { isNot: null } },
                ],
              },
              {
                OR: [
                  {
                    courierProfile: {
                      is: {
                        OR: allowedCities.map((c) => ({
                          city: { equals: c, mode: 'insensitive' as const },
                        })),
                      },
                    },
                  },
                  {
                    courierDeliveries: {
                      some: {
                        restaurant: {
                          OR: allowedCities.map((c) => ({
                            city: { equals: c, mode: 'insensitive' as const },
                          })),
                        },
                      },
                    },
                  },
                ],
              },
            ],
          };

    const [ordersRaw, usersRaw, restaurantsRaw, couriersRaw, ticketsRaw, allAdminsRaw] =
      await Promise.all([
        // 1. Orders (match orderNumber, ID, reason, customer, restaurant, courier, or item name)
        prisma.order.findMany({
          where: andWhere(
            {
              OR: [
                { id: { contains: effectiveQuery, mode: 'insensitive' } },
                { orderNumber: { contains: effectiveQuery, mode: 'insensitive' } },
                { cancellationReason: { contains: effectiveQuery, mode: 'insensitive' } },
                { deliveryAddress: { contains: effectiveQuery, mode: 'insensitive' } },
                { deliveryCity: { contains: effectiveQuery, mode: 'insensitive' } },
                { customer: { name: { contains: effectiveQuery, mode: 'insensitive' } } },
                { customer: { email: { contains: effectiveQuery, mode: 'insensitive' } } },
                { customer: { phone: { contains: effectiveQuery, mode: 'insensitive' } } },
                { restaurant: { name: { contains: effectiveQuery, mode: 'insensitive' } } },
                { restaurant: { city: { contains: effectiveQuery, mode: 'insensitive' } } },
                { courier: { name: { contains: effectiveQuery, mode: 'insensitive' } } },
                { courier: { email: { contains: effectiveQuery, mode: 'insensitive' } } },
                { courier: { phone: { contains: effectiveQuery, mode: 'insensitive' } } },
                { items: { some: { name: { contains: effectiveQuery, mode: 'insensitive' } } } },
              ],
            },
            orderScope
          ),
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                isActive: true,
                banExpiresAt: true,
                banReason: true,
                createdAt: true,
              },
            },
            restaurant: {
              select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                phone: true,
                isActive: true,
                isApproved: true,
                rating: true,
                owner: { select: { id: true, name: true, email: true } },
              },
            },
            courier: {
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
                    isAvailable: true,
                    totalDeliveries: true,
                    rating: true,
                  },
                },
              },
            },
            items: {
              select: { id: true, name: true, quantity: true, totalPrice: true },
              take: 6,
            },
            statusHistory: {
              where: { status: { in: ['CANCELLED', 'REFUNDED'] } },
              orderBy: { createdAt: 'desc' },
              take: 2,
              select: { status: true, note: true, changedBy: true, createdAt: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),

        // 2. Customers & Users
        prisma.user.findMany({
          where: andWhere(
            {
              role: { not: 'ADMIN' },
              OR: [
                { name: { contains: effectiveQuery, mode: 'insensitive' } },
                { email: { contains: effectiveQuery, mode: 'insensitive' } },
                { phone: { contains: effectiveQuery, mode: 'insensitive' } },
                { id: effectiveQuery },
                {
                  addresses: {
                    some: { city: { contains: effectiveQuery, mode: 'insensitive' } },
                  },
                },
              ],
            },
            userScope
          ),
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            banExpiresAt: true,
            banReason: true,
            avatar: true,
            createdAt: true,
            addresses: {
              where: { isActive: true },
              select: { city: true },
              take: 2,
            },
            _count: { select: { orders: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),

        // 3. Restaurants
        prisma.restaurant.findMany({
          where: andWhere(
            {
              OR: [
                { name: { contains: effectiveQuery, mode: 'insensitive' } },
                { slug: { contains: effectiveQuery, mode: 'insensitive' } },
                { city: { contains: effectiveQuery, mode: 'insensitive' } },
                { address: { contains: effectiveQuery, mode: 'insensitive' } },
                { phone: { contains: effectiveQuery, mode: 'insensitive' } },
                { id: effectiveQuery },
                { owner: { name: { contains: effectiveQuery, mode: 'insensitive' } } },
                { owner: { email: { contains: effectiveQuery, mode: 'insensitive' } } },
              ],
            },
            restaurantScope
          ),
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            phone: true,
            isActive: true,
            isApproved: true,
            rating: true,
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { orders: true, menuItems: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 12,
        }),

        // 4. Couriers
        prisma.user.findMany({
          where: andWhere(
            {
              OR: [
                { name: { contains: effectiveQuery, mode: 'insensitive' } },
                { email: { contains: effectiveQuery, mode: 'insensitive' } },
                { phone: { contains: effectiveQuery, mode: 'insensitive' } },
                { id: effectiveQuery },
                {
                  courierProfile: {
                    is: { city: { contains: effectiveQuery, mode: 'insensitive' } },
                  },
                },
                {
                  courierProfile: {
                    is: { licensePlate: { contains: effectiveQuery, mode: 'insensitive' } },
                  },
                },
              ],
            },
            courierBaseWhere
          ),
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
                isAvailable: true,
                totalDeliveries: true,
                rating: true,
              },
            },
            courierApplications: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { status: true, city: true },
            },
          },
          take: 12,
        }),

        // 5. Support Tickets
        typeof prisma.supportTicket?.findMany === 'function'
          ? prisma.supportTicket.findMany({
              where: andWhere(
                {
                  OR: [
                    { id: { contains: effectiveQuery, mode: 'insensitive' } },
                    { subject: { contains: effectiveQuery, mode: 'insensitive' } },
                    { region: { contains: effectiveQuery, mode: 'insensitive' } },
                    { user: { name: { contains: effectiveQuery, mode: 'insensitive' } } },
                    { user: { email: { contains: effectiveQuery, mode: 'insensitive' } } },
                  ],
                },
                ctx.isGlobal ? {} : ticketScope
              ),
              select: {
                id: true,
                subject: true,
                status: true,
                priority: true,
                channel: true,
                region: true,
                orderId: true,
                createdAt: true,
                user: { select: { id: true, name: true, email: true, role: true } },
              },
              orderBy: { updatedAt: 'desc' },
              take: 10,
            })
          : Promise.resolve([]),

        // 6. Admins (for Global & Regional staff search — City admins do not browse other admins)
        ctx.adminTier === 'GLOBAL' || ctx.adminTier === 'REGION'
          ? prisma.user.findMany({
              where: { role: 'ADMIN' },
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                isActive: true,
                employeeNumber: true,
                jobTitle: true,
                adminTier: true,
                adminScopeRegion: true,
                supervisorId: true,
                adminJurisdiction: true,
              },
              take: 200,
            })
          : Promise.resolve([]),
      ]);

    const orders = Array.isArray(ordersRaw) ? ordersRaw : [];
    const users = Array.isArray(usersRaw) ? usersRaw : [];
    const restaurants = Array.isArray(restaurantsRaw) ? restaurantsRaw : [];
    const couriers = Array.isArray(couriersRaw) ? couriersRaw : [];
    const tickets = Array.isArray(ticketsRaw) ? ticketsRaw : [];
    const allAdmins = Array.isArray(allAdminsRaw) ? allAdminsRaw : [];

    // Resolve cancellation actors for any cancelled/refunded orders in the result set
    const cancelActorIds = Array.from(
      new Set(
        orders
          .flatMap((o) => [
            o.cancelledBy,
            ...(Array.isArray(o.statusHistory) ? o.statusHistory.map((h) => h.changedBy) : []),
          ])
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      )
    );

    const cancelActorMap = new Map<
      string,
      { id: string; name: string; email: string; role: string }
    >();
    if (cancelActorIds.length > 0) {
      const actorRows = await prisma.user.findMany({
        where: { id: { in: cancelActorIds } },
        select: { id: true, name: true, email: true, role: true },
      });
      for (const a of Array.isArray(actorRows) ? actorRows : []) {
        cancelActorMap.set(a.id, a);
      }
    }

    // Format orders with full Customer + Restaurant + Courier + Cancellation Actor
    const formattedOrders = orders.map((o) => {
      const cancelHist = Array.isArray(o.statusHistory) ? o.statusHistory[0] ?? null : null;
      const actorId = o.cancelledBy || cancelHist?.changedBy || null;
      let cancelledBy = actorId ? cancelActorMap.get(actorId) ?? null : null;

      if (!cancelledBy && (o.status === 'CANCELLED' || o.status === 'REFUNDED')) {
        const lowerReason = `${o.cancellationReason || ''} ${cancelHist?.note || ''}`.toLowerCase();
        if ((o.disputeStatus || lowerReason.includes('courier')) && o.courier) {
          cancelledBy = {
            id: o.courier.id,
            name: o.courier.name,
            email: o.courier.email,
            role: 'COURIER',
          };
        } else if (lowerReason.includes('customer') && o.customer) {
          cancelledBy = {
            id: o.customer.id,
            name: o.customer.name,
            email: o.customer.email,
            role: 'CUSTOMER',
          };
        }
      }

      return {
        type: 'order' as const,
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        deliveryType: o.deliveryType,
        disputeStatus: o.disputeStatus ?? null,
        total: o.total,
        refundedAmount: o.refundedAmount ?? 0,
        currency: o.currency || 'TRY',
        isRescueOrder: Boolean(o.isRescueOrder),
        cancellationReason: o.cancellationReason || cancelHist?.note || null,
        cancelledAt: o.cancelledAt ? o.cancelledAt.toISOString() : null,
        cancelledBy,
        createdAt: o.createdAt.toISOString(),
        customer: o.customer
          ? {
              id: o.customer.id,
              name: o.customer.name,
              email: o.customer.email,
              phone: o.customer.phone,
            }
          : null,
        restaurant: o.restaurant
          ? {
              id: o.restaurant.id,
              name: o.restaurant.name,
              slug: o.restaurant.slug,
              city: o.restaurant.city,
            }
          : null,
        courier: o.courier
          ? {
              id: o.courier.id,
              name: o.courier.name,
              email: o.courier.email,
              phone: o.courier.phone,
              vehicleType: o.courier.courierProfile?.vehicleType || 'MOTORCYCLE',
              licensePlate: o.courier.courierProfile?.licensePlate || null,
              city: o.courier.courierProfile?.city || null,
            }
          : null,
        items: o.items || [],
      };
    });

    // Connected-Entity Graph Hydration:
    // Searching an Order automatically surfaces its connected Customer, Restaurant, and Courier!
    type UserSearchRow = {
      type: 'user';
      id: string;
      name: string;
      email: string;
      phone: string | null;
      role: string;
      isActive: boolean;
      isBanned: boolean;
      banReason: string | null;
      city: string | null;
      orderCount: number;
      createdAt: string;
      linkedFromOrders: string[];
    };

    const userMap = new Map<string, UserSearchRow>();
    for (const u of users) {
      userMap.set(u.id, {
        type: 'user',
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone ?? null,
        role: u.role,
        isActive: u.isActive,
        isBanned: !u.isActive || Boolean(u.banExpiresAt && u.banExpiresAt > new Date()),
        banReason: u.banReason ?? null,
        city: u.addresses?.[0]?.city ?? null,
        orderCount: u._count?.orders ?? 0,
        createdAt: u.createdAt.toISOString(),
        linkedFromOrders: [],
      });
    }

    type RestaurantSearchRow = {
      type: 'restaurant';
      id: string;
      name: string;
      slug: string;
      city: string;
      phone: string | null;
      isActive: boolean;
      isApproved: boolean;
      rating: number;
      owner: { id: string; name: string; email: string } | null;
      orderCount: number;
      menuItemCount: number;
      linkedFromOrders: string[];
    };

    const restaurantMap = new Map<string, RestaurantSearchRow>();
    for (const r of restaurants) {
      restaurantMap.set(r.id, {
        type: 'restaurant',
        id: r.id,
        name: r.name,
        slug: r.slug,
        city: r.city,
        phone: r.phone ?? null,
        isActive: r.isActive,
        isApproved: r.isApproved,
        rating: r.rating,
        owner: r.owner ?? null,
        orderCount: r._count?.orders ?? 0,
        menuItemCount: r._count?.menuItems ?? 0,
        linkedFromOrders: [],
      });
    }

    type CourierSearchRow = {
      type: 'courier';
      id: string;
      name: string;
      email: string;
      phone: string | null;
      role: string;
      isActive: boolean;
      city: string | null;
      vehicleType: string;
      licensePlate: string | null;
      isAvailable: boolean;
      totalDeliveries: number;
      rating: number;
      isSuspended: boolean;
      linkedFromOrders: string[];
    };

    const courierMap = new Map<string, CourierSearchRow>();
    for (const c of couriers) {
      const latestApp = c.courierApplications?.[0] ?? null;
      courierMap.set(c.id, {
        type: 'courier',
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone ?? null,
        role: c.role,
        isActive: c.isActive,
        city: c.courierProfile?.city || latestApp?.city || null,
        vehicleType: c.courierProfile?.vehicleType || 'MOTORCYCLE',
        licensePlate: c.courierProfile?.licensePlate || null,
        isAvailable: Boolean(c.courierProfile?.isAvailable),
        totalDeliveries: c.courierProfile?.totalDeliveries ?? 0,
        rating: c.courierProfile?.rating ?? 5.0,
        isSuspended: latestApp?.status === 'SUSPENDED' && c.role !== 'COURIER',
        linkedFromOrders: [],
      });
    }

    // Hydrate connected Customer, Restaurant & Courier from matched orders
    for (const o of orders) {
      const orderTag = `#${o.orderNumber}`;
      if (o.customer) {
        const existing = userMap.get(o.customer.id);
        if (existing) {
          if (!existing.linkedFromOrders.includes(orderTag)) {
            existing.linkedFromOrders.push(orderTag);
          }
        } else {
          userMap.set(o.customer.id, {
            type: 'user',
            id: o.customer.id,
            name: o.customer.name,
            email: o.customer.email,
            phone: o.customer.phone ?? null,
            role: o.customer.role,
            isActive: o.customer.isActive,
            isBanned:
              !o.customer.isActive ||
              Boolean(o.customer.banExpiresAt && o.customer.banExpiresAt > new Date()),
            banReason: o.customer.banReason ?? null,
            city: o.deliveryCity || o.restaurant?.city || null,
            orderCount: 1,
            createdAt: o.customer.createdAt.toISOString(),
            linkedFromOrders: [orderTag],
          });
        }
      }

      if (o.restaurant) {
        const existing = restaurantMap.get(o.restaurant.id);
        if (existing) {
          if (!existing.linkedFromOrders.includes(orderTag)) {
            existing.linkedFromOrders.push(orderTag);
          }
        } else {
          restaurantMap.set(o.restaurant.id, {
            type: 'restaurant',
            id: o.restaurant.id,
            name: o.restaurant.name,
            slug: o.restaurant.slug,
            city: o.restaurant.city,
            phone: o.restaurant.phone ?? null,
            isActive: o.restaurant.isActive,
            isApproved: o.restaurant.isApproved,
            rating: o.restaurant.rating,
            owner: o.restaurant.owner ?? null,
            orderCount: 1,
            menuItemCount: 0,
            linkedFromOrders: [orderTag],
          });
        }
      }

      if (o.courier) {
        const existing = courierMap.get(o.courier.id);
        if (existing) {
          if (!existing.linkedFromOrders.includes(orderTag)) {
            existing.linkedFromOrders.push(orderTag);
          }
        } else {
          courierMap.set(o.courier.id, {
            type: 'courier',
            id: o.courier.id,
            name: o.courier.name,
            email: o.courier.email,
            phone: o.courier.phone ?? null,
            role: o.courier.role,
            isActive: o.courier.isActive,
            city: o.courier.courierProfile?.city || o.restaurant?.city || null,
            vehicleType: o.courier.courierProfile?.vehicleType || 'MOTORCYCLE',
            licensePlate: o.courier.courierProfile?.licensePlate || null,
            isAvailable: Boolean(o.courier.courierProfile?.isAvailable),
            totalDeliveries: o.courier.courierProfile?.totalDeliveries ?? 0,
            rating: o.courier.courierProfile?.rating ?? 5.0,
            isSuspended: o.courier.role !== 'COURIER',
            linkedFromOrders: [orderTag],
          });
        }
      }
    }

    // Filter scoped admins for Global & Regional admins
    let matchedAdmins: Array<{
      type: 'admin';
      id: string;
      name: string;
      email: string;
      phone: string | null;
      employeeNumber: string | null;
      jobTitle: string | null;
      tier: 'GLOBAL' | 'REGION' | 'CITY';
      adminScopeRegion: string | null;
      adminJurisdiction: string[];
      isActive: boolean;
    }> = [];

    if (allAdmins.length > 0 && (ctx.adminTier === 'GLOBAL' || ctx.adminTier === 'REGION')) {
      const callerNode: AdminHierarchyNode = allAdmins.find((a) => a.id === ctx.adminId) ?? {
        id: ctx.adminId,
        name: 'Current Admin',
        email: '',
        adminTier: ctx.adminTier,
        adminScopeRegion: ctx.adminScopeRegion,
        supervisorId: ctx.supervisorId,
        adminJurisdiction: ctx.adminJurisdiction,
      };
      const visibleIds = getVisibleLogAdminIds(callerNode, allAdmins);
      const qLower = effectiveQuery.toLowerCase();

      matchedAdmins = allAdmins
        .filter((a) => visibleIds === null || visibleIds.includes(a.id))
        .filter((a) => {
          const hay = [
            a.name,
            a.email,
            a.phone || '',
            a.employeeNumber || '',
            a.jobTitle || '',
            a.adminScopeRegion || '',
            ...(a.adminJurisdiction || []),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(qLower);
        })
        .slice(0, 10)
        .map((a) => ({
          type: 'admin' as const,
          id: a.id,
          name: a.name,
          email: a.email,
          phone: a.phone ?? null,
          employeeNumber: a.employeeNumber ?? null,
          jobTitle: a.jobTitle ?? null,
          tier: resolveAdminTier(a),
          adminScopeRegion: a.adminScopeRegion ?? null,
          adminJurisdiction: a.adminJurisdiction || [],
          isActive: a.isActive,
        }));
    }

    const formattedTickets = tickets.map((t) => ({
      type: 'ticket' as const,
      id: t.id,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      channel: t.channel,
      region: t.region,
      orderId: t.orderId ?? null,
      createdAt: t.createdAt.toISOString(),
      user: t.user,
    }));

    const finalUsers = Array.from(userMap.values());
    const finalRestaurants = Array.from(restaurantMap.values());
    const finalCouriers = Array.from(courierMap.values());

    return NextResponse.json({
      query,
      scope: {
        tier: ctx.adminTier,
        isGlobal: ctx.isGlobal,
        region: ctx.adminScopeRegion,
        cities: ctx.isGlobal ? ['ALL'] : resolveCitiesForScope(ctx, 'region'),
      },
      results: {
        orders: formattedOrders,
        users: finalUsers,
        restaurants: finalRestaurants,
        couriers: finalCouriers,
        tickets: formattedTickets,
        admins: matchedAdmins,
      },
      counts: {
        orders: formattedOrders.length,
        users: finalUsers.length,
        restaurants: finalRestaurants.length,
        couriers: finalCouriers.length,
        tickets: formattedTickets.length,
        admins: matchedAdmins.length,
      },
      total:
        formattedOrders.length +
        finalUsers.length +
        finalRestaurants.length +
        finalCouriers.length +
        formattedTickets.length +
        matchedAdmins.length,
    });
  } catch (error) {
    console.error('[AdminSearch GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
