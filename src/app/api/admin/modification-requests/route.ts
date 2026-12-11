import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  parseAdminScopeMode,
  buildScopedModRequestWhere,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';

function buildStatusFilter(rawStatus: string | null): Prisma.ModificationRequestWhereInput {
  switch ((rawStatus || 'queue').toLowerCase()) {
    case 'pending':
    case 'queue':
      return { status: { in: ['PENDING', 'CHANGES_REQUESTED'] } };
    case 'pending_only':
      return { status: 'PENDING' };
    case 'changes_requested':
      return { status: 'CHANGES_REQUESTED' };
    case 'approved':
      return { status: 'APPROVED' };
    case 'rejected':
      return { status: 'REJECTED' };
    case 'reverted':
      return { status: 'REVERTED' };
    case 'all':
      return {};
    default:
      return { status: { in: ['PENDING', 'CHANGES_REQUESTED'] } };
  }
}

export async function GET(request?: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const statusParam = request?.nextUrl?.searchParams.get('status') ?? 'pending';
    const scopeMode = parseAdminScopeMode(request?.nextUrl?.searchParams.get('scope'));
    const statusFilter = buildStatusFilter(statusParam);
    const regionFilter = buildScopedModRequestWhere(ctx, scopeMode);
    // Global Super Admins and Regional Admins see ALL requests in their scope (including subordinate City Admins' claimed items).
    // City Admins only see unassigned requests or those claimed by themselves.
    const assignmentFilter =
      ctx.isGlobal || ctx.adminTier === 'REGION'
        ? {}
        : {
            OR: [{ assignedAdminId: null }, { assignedAdminId: ctx.adminId }],
          };

    const baseScopeWhere = andWhere(regionFilter, assignmentFilter);

    const [requests, statusBuckets] = await Promise.all([
      prisma.modificationRequest.findMany({
        where: andWhere(statusFilter, regionFilter, assignmentFilter),
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              slug: true,
              description: true,
              city: true,
              address: true,
              buildingNo: true,
              phone: true,
              email: true,
              website: true,
              imageUrl: true,
              coverImage: true,
              cuisineTypes: true,
              priceRange: true,
              isApproved: true,
              isActive: true,
              rating: true,
              reviewCount: true,
              deliveryFee: true,
              minimumOrderAmount: true,
              estimatedPrepTime: true,
              owner: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  phone: true,
                },
              },
              _count: {
                select: {
                  menuItems: true,
                  orders: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.modificationRequest.groupBy({
        by: ['status'],
        where: baseScopeWhere,
        _count: { _all: true },
      }),
    ]);

    // Batch-hydrate related menu items and assigned admin staff profiles (zero N+1)
    const menuItemIds = Array.from(
      new Set(
        requests
          .map((r) => r.relatedMenuItemId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      )
    );
    const adminIds = Array.from(
      new Set(
        requests
          .flatMap((r) => [r.assignedAdminId, r.revertedByAdminId])
          .filter((id): id is string => typeof id === 'string' && id.length > 0)
      )
    );

    const [menuItems, assignedAdmins] = await Promise.all([
      menuItemIds.length > 0
        ? prisma.menuItem.findMany({
            where: { id: { in: menuItemIds } },
            select: {
              id: true,
              name: true,
              price: true,
              category: true,
              imageUrl: true,
              approvalStatus: true,
              isAvailable: true,
              isVisible: true,
            },
          })
        : Promise.resolve([]),
      adminIds.length > 0
        ? prisma.user.findMany({
            where: { id: { in: adminIds } },
            select: {
              id: true,
              name: true,
              email: true,
              employeeNumber: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const menuMap = new Map(menuItems.map((m) => [m.id, m]));
    const adminMap = new Map(assignedAdmins.map((a) => [a.id, a]));

    const counts = {
      pending: 0,
      changesRequested: 0,
      approved: 0,
      rejected: 0,
      reverted: 0,
    };
    for (const bucket of statusBuckets) {
      if (bucket.status === 'PENDING') counts.pending = bucket._count._all;
      if (bucket.status === 'CHANGES_REQUESTED') counts.changesRequested = bucket._count._all;
      if (bucket.status === 'APPROVED') counts.approved = bucket._count._all;
      if (bucket.status === 'REJECTED') counts.rejected = bucket._count._all;
      if (bucket.status === 'REVERTED') counts.reverted = bucket._count._all;
    }

    const enrichedRequests = requests.map((req) => ({
      ...req,
      relatedMenuItem: req.relatedMenuItemId ? menuMap.get(req.relatedMenuItemId) ?? null : null,
      assignedAdmin: req.assignedAdminId ? adminMap.get(req.assignedAdminId) ?? null : null,
      revertedByAdmin: req.revertedByAdminId ? adminMap.get(req.revertedByAdminId) ?? null : null,
    }));

    return NextResponse.json({
      requests: enrichedRequests,
      counts,
      isReadOnlyOversight: ctx.isGlobal,
      adminTier: ctx.adminTier,
      currentAdminId: ctx.adminId,
      directCities: ctx.adminJurisdiction,
      scopeMode,
    });
  } catch (error) {
    console.error('[ModRequests GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}
