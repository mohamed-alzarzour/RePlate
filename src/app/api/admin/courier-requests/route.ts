// Admin API Route: GET /api/admin/courier-requests
// Lists courier City-Change and Quit/Resignation requests scoped to admin's cities/region.
// Tier-1 Global Super Admin gets read-only visibility across all requests.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  parseAdminScopeMode,
  resolveCitiesForScope,
} from '@/lib/admin-auth';
import { areCitiesMatching } from '@/lib/city-match';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const statusParam = (request.nextUrl.searchParams.get('status') || 'ALL').toUpperCase();
    const typeParam = (request.nextUrl.searchParams.get('type') || 'ALL').toUpperCase();
    const scopeMode = parseAdminScopeMode(request.nextUrl.searchParams.get('scope'));
    const allowedCities = resolveCitiesForScope(ctx, scopeMode);

    const allRequests = await prisma.courierRequest.findMany({
      include: {
        courier: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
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
        reviewedByAdmin: {
          select: { id: true, name: true, employeeNumber: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
    });

    const inScope = allRequests.filter((r) => {
      if (ctx.isGlobal) return true;
      const candidates = [r.currentCity, r.requestedCity, r.courier.courierProfile?.city].filter(
        (c): c is string => typeof c === 'string' && c.trim().length > 0
      );
      if (candidates.length === 0) return false;
      return candidates.some((city) =>
        allowedCities.some((allowed) => areCitiesMatching(allowed, city))
      );
    });

    const counts = {
      ALL: inScope.length,
      PENDING: inScope.filter((r) => r.status === 'PENDING').length,
      APPROVED: inScope.filter((r) => r.status === 'APPROVED').length,
      REJECTED: inScope.filter((r) => r.status === 'REJECTED').length,
      CANCELLED: inScope.filter((r) => r.status === 'CANCELLED').length,
      CITY_CHANGE_PENDING: inScope.filter(
        (r) => r.status === 'PENDING' && r.type === 'CITY_CHANGE'
      ).length,
      QUIT_PENDING: inScope.filter((r) => r.status === 'PENDING' && r.type === 'QUIT_COURIER')
        .length,
    };

    const filtered = inScope.filter((r) => {
      if (statusParam !== 'ALL' && r.status !== statusParam) return false;
      if (typeParam !== 'ALL' && r.type !== typeParam) return false;
      return true;
    });

    // Attach live active order counts for pending couriers so admin immediately sees if they have deliveries
    const pendingCourierIds = Array.from(
      new Set(filtered.filter((r) => r.status === 'PENDING').map((r) => r.courierId))
    );
    const activeOrdersByCourier = new Map<string, number>();
    if (pendingCourierIds.length > 0 && typeof prisma.order?.findMany === 'function') {
      const activeOrders = await prisma.order.findMany({
        where: {
          courierId: { in: pendingCourierIds },
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
        select: { courierId: true },
      });
      for (const ord of activeOrders) {
        if (ord.courierId) {
          activeOrdersByCourier.set(
            ord.courierId,
            (activeOrdersByCourier.get(ord.courierId) || 0) + 1
          );
        }
      }
    }

    return NextResponse.json({
      success: true,
      isReadOnlyOversight: ctx.isGlobal,
      counts,
      requests: filtered.map((r) => ({
        id: r.id,
        type: r.type,
        currentCity: r.currentCity,
        requestedCity: r.requestedCity,
        reason: r.reason,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        reviewedByAdmin: r.reviewedByAdmin,
        createdAt: r.createdAt.toISOString(),
        activeDeliveryCount: activeOrdersByCourier.get(r.courierId) || 0,
        courier: {
          id: r.courier.id,
          name: r.courier.name,
          email: r.courier.email,
          phone: r.courier.phone,
          role: r.courier.role,
          city: r.courier.courierProfile?.city ?? r.currentCity,
          vehicleType: r.courier.courierProfile?.vehicleType ?? 'MOTORCYCLE',
          licensePlate: r.courier.courierProfile?.licensePlate ?? null,
          isAvailable: Boolean(r.courier.courierProfile?.isAvailable),
          totalDeliveries: r.courier.courierProfile?.totalDeliveries ?? 0,
          rating: r.courier.courierProfile?.rating ?? 5.0,
        },
      })),
    });
  } catch (error) {
    console.error(
      '[AdminCourierRequests GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to load courier requests' }, { status: 500 });
  }
}
