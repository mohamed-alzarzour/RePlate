// Admin Couriers Directory API - City-scoped delivering carriers, live status & delivery counts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  canAdminAccessCity,
  parseAdminScopeMode,
  resolveCitiesForScope,
} from '@/lib/admin-auth';
import { areCitiesMatching } from '@/lib/city-match';

const ACTIVE_ORDER_STATUSES = new Set([
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'ON_THE_WAY',
]);

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const q = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    const statusFilter = (request.nextUrl.searchParams.get('status') || 'all').toLowerCase();
    const scopeMode = parseAdminScopeMode(request.nextUrl.searchParams.get('scope'));
    const cityFilter = (request.nextUrl.searchParams.get('city') || '').trim();
    const scopedAllowedCities = resolveCitiesForScope(ctx, scopeMode);

    const couriers = await prisma.user.findMany({
      where: { role: 'COURIER' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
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
        courierDeliveries: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            deliveryFee: true,
            tip: true,
            deliveryCity: true,
            updatedAt: true,
            restaurant: { select: { id: true, name: true, city: true } },
            customer: { select: { name: true } },
          },
          orderBy: { updatedAt: 'desc' },
          take: 100,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = couriers
      .map((courier) => {
        const knownCities = Array.from(
          new Set(
            [
              courier.courierProfile?.city,
              ...courier.addresses.map((a) => a.city),
              ...courier.courierDeliveries.map((o) => o.restaurant.city),
              ...courier.courierDeliveries.map((o) => o.deliveryCity),
            ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          )
        );

        // City / Region scoping: Global sees all; Regional/City sees couriers operating in their scoped cities
        const inScope =
          ctx.isGlobal ||
          (knownCities.length > 0 &&
            knownCities.some((city) => canAdminAccessCity(ctx, city, scopeMode)));

        if (!inScope) return null;

        if (cityFilter && !knownCities.some((c) => areCitiesMatching(c, cityFilter))) {
          return null;
        }

        const scopedDeliveries = ctx.isGlobal
          ? courier.courierDeliveries
          : courier.courierDeliveries.filter(
              (o) =>
                canAdminAccessCity(ctx, o.restaurant.city, scopeMode) ||
                (o.deliveryCity && canAdminAccessCity(ctx, o.deliveryCity, scopeMode))
            );

        const activeOrders = scopedDeliveries
          .filter((o) => ACTIVE_ORDER_STATUSES.has(o.status))
          .map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            status: o.status,
            total: o.total,
            restaurantName: o.restaurant.name,
            city: o.restaurant.city,
            customerName: o.customer.name,
            updatedAt: o.updatedAt.toISOString(),
          }));

        const deliveredCount = scopedDeliveries.filter((o) => o.status === 'DELIVERED').length;
        const notDeliveredCount = scopedDeliveries.filter(
          (o) => o.status === 'CANCELLED' || o.status === 'REFUNDED'
        ).length;

        const primaryCity =
          courier.courierProfile?.city ||
          knownCities.find((c) =>
            ctx.isGlobal ? true : scopedAllowedCities.some((j) => areCitiesMatching(j, c))
          ) ||
          knownCities[0] ||
          null;

        return {
          id: courier.id,
          name: courier.name,
          email: courier.email,
          phone: courier.phone,
          isActive: courier.isActive,
          lastLoginAt: courier.lastLoginAt ? courier.lastLoginAt.toISOString() : null,
          createdAt: courier.createdAt.toISOString(),
          city: primaryCity,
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
          lifetimeDeliveries: Math.max(courier.courierProfile?.totalDeliveries ?? 0, deliveredCount),
          activeCount: activeOrders.length,
          deliveredCount,
          notDeliveredCount,
          activeOrders,
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);

    const filtered = formatted.filter((c) => {
      if (statusFilter === 'online' && !c.isAvailable) return false;
      if (statusFilter === 'delivering' && c.activeCount === 0) return false;
      if (statusFilter === 'offline' && c.isAvailable) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        (c.licensePlate || '').toLowerCase().includes(q)
      );
    });

    const summary = {
      totalCouriers: formatted.length,
      onlineCouriers: formatted.filter((c) => c.isAvailable).length,
      activeDeliveringCouriers: formatted.filter((c) => c.activeCount > 0).length,
      totalDelivered: formatted.reduce((sum, c) => sum + c.deliveredCount, 0),
      totalNotDelivered: formatted.reduce((sum, c) => sum + c.notDeliveredCount, 0),
    };

    return NextResponse.json({
      couriers: filtered,
      summary,
      scope: {
        isGlobal: ctx.isGlobal,
        isReadOnlyOversight: ctx.isGlobal,
        adminTier: ctx.adminTier,
        adminScopeRegion: ctx.adminScopeRegion,
        jurisdictions: ctx.adminJurisdiction,
        effectiveCities: ctx.effectiveCities,
        scopeMode,
      },
    });
  } catch (error) {
    console.error('[AdminCouriers GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch couriers' }, { status: 500 });
  }
}
