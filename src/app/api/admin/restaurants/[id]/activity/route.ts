// Admin-Only API Route: GET /api/admin/restaurants/[id]/activity
// Returns immutable Restaurant Partner Portal activity logs strictly to City Admins (own cities),
// Regional Admins (their region), and Global Super Admins (read-only oversight).
// Never exposed to restaurant owners, couriers, or customers.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, canAdminAccessCity } from '@/lib/admin-auth';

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

    const { id: restaurantId } = await params;
    const actionFilter = request.nextUrl.searchParams.get('action')?.trim() || '';

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true,
        name: true,
        city: true,
        slug: true,
        autoOpenEnabled: true,
        manualOpenDate: true,
        closedEarlyUntil: true,
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (!ctx.isGlobal && !canAdminAccessCity(ctx, restaurant.city)) {
      return NextResponse.json(
        { error: 'Forbidden — This restaurant operates outside your administrative area' },
        { status: 403 }
      );
    }

    const logs = await prisma.portalActivityLog.findMany({
      where: {
        restaurantId,
        ...(actionFilter ? { action: actionFilter } : {}),
      },
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
    });

    return NextResponse.json({
      success: true,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        slug: restaurant.slug,
        autoOpenEnabled: restaurant.autoOpenEnabled,
        manualOpenDate: restaurant.manualOpenDate,
        closedEarlyUntil: restaurant.closedEarlyUntil
          ? restaurant.closedEarlyUntil.toISOString()
          : null,
        owner: restaurant.owner,
      },
      logs: logs.map((l) => {
        const detailObj =
          l.details && typeof l.details === 'object' && !Array.isArray(l.details)
            ? (l.details as Record<string, unknown>)
            : null;
        return {
          id: l.id,
          actorRole: l.actorRole,
          action: l.action,
          summary: l.summary,
          orderId: l.orderId,
          city: l.city,
          metadata: detailObj,
          ipAddress: typeof detailObj?.ipAddress === 'string' ? detailObj.ipAddress : null,
          createdAt: l.createdAt.toISOString(),
          actor: l.actor,
        };
      }),
    });
  } catch (error) {
    console.error(
      '[AdminRestaurantActivity GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json(
      { error: 'Failed to load restaurant partner activity logs' },
      { status: 500 }
    );
  }
}
