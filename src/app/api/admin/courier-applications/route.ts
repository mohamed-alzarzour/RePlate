// API Route: GET /api/admin/courier-applications
// Area-scoped courier application review queue for City & Regional Admins (read-only oversight for Global).
import { NextRequest, NextResponse } from 'next/server';
import { CourierApplicationStatus, Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  canAdminAccessCity,
  parseAdminScopeMode,
} from '@/lib/admin-auth';
import { areCitiesMatching } from '@/lib/city-match';

const VALID_APP_STATUSES = new Set<string>(Object.values(CourierApplicationStatus));

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const statusParam = (request.nextUrl.searchParams.get('status') || 'ALL').toUpperCase();
    const scopeMode = parseAdminScopeMode(request.nextUrl.searchParams.get('scope'));
    const cityFilter = (request.nextUrl.searchParams.get('city') || '').trim();
    const q = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

    // Push status & search filters directly into Prisma WHERE so SUSPENDED appeals are never truncated by take limits
    const baseWhere: Prisma.CourierApplicationWhereInput = {};
    if (statusParam !== 'ALL' && VALID_APP_STATUSES.has(statusParam)) {
      baseWhere.status = statusParam as CourierApplicationStatus;
    }
    if (q) {
      baseWhere.OR = [
        { city: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
        { licensePlate: { contains: q, mode: 'insensitive' } },
        { user: { name: { contains: q, mode: 'insensitive' } } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [raw, statusSummaryRows] = await Promise.all([
      prisma.courierApplication.findMany({
        where: baseWhere,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              avatar: true,
              role: true,
              createdAt: true,
            },
          },
          reviewedByAdmin: {
            select: { id: true, name: true, email: true, employeeNumber: true, adminTier: true },
          },
          messages: {
            orderBy: { createdAt: 'asc' },
            include: {
              sender: { select: { id: true, name: true, role: true } },
            },
          },
        },
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        take: 200,
      }),
      // Lightweight status-only scan (no joins/messages) for accurate area-scoped badge counts
      prisma.courierApplication.findMany({
        select: { status: true, city: true },
        take: 2000,
      }),
    ]);

    // Strict area-independent filtering
    const filtered = raw.filter((app) => {
      if (!canAdminAccessCity(ctx, app.city, scopeMode)) return false;
      if (cityFilter && !areCitiesMatching(app.city, cityFilter)) return false;
      if (!q) return true;
      return (
        app.user.name.toLowerCase().includes(q) ||
        app.user.email.toLowerCase().includes(q) ||
        app.city.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        (app.licensePlate || '').toLowerCase().includes(q)
      );
    });

    const summaryInScope = (statusSummaryRows || []).filter((row) => {
      if (!canAdminAccessCity(ctx, row.city, scopeMode)) return false;
      if (cityFilter && !areCitiesMatching(row.city, cityFilter)) return false;
      return true;
    });

    const counts = {
      ALL: summaryInScope.length,
      PENDING: summaryInScope.filter((a) => a.status === 'PENDING').length,
      MORE_INFO_REQUESTED: summaryInScope.filter((a) => a.status === 'MORE_INFO_REQUESTED').length,
      APPROVED: summaryInScope.filter((a) => a.status === 'APPROVED').length,
      REJECTED: summaryInScope.filter((a) => a.status === 'REJECTED').length,
      SUSPENDED: summaryInScope.filter((a) => a.status === 'SUSPENDED').length,
    };

    return NextResponse.json({
      applications: filtered,
      counts,
      isReadOnlyOversight: ctx.isGlobal,
      adminTier: ctx.adminTier,
      scopeMode,
    });
  } catch (error) {
    console.error(
      '[AdminCourierApplications GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to load courier applications' }, { status: 500 });
  }
}
