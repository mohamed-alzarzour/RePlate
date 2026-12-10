// API Route: GET /api/admin/courier-applications
// Area-scoped courier application review queue for City & Regional Admins (read-only oversight for Global).
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  canAdminAccessCity,
  parseAdminScopeMode,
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
    const scopeMode = parseAdminScopeMode(request.nextUrl.searchParams.get('scope'));
    const cityFilter = (request.nextUrl.searchParams.get('city') || '').trim();
    const q = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

    const raw = await prisma.courierApplication.findMany({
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
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
      take: 150,
    });

    // Strict area-independent filtering
    const inScope = raw.filter((app) => {
      if (!canAdminAccessCity(ctx, app.city, scopeMode)) return false;
      if (cityFilter && !areCitiesMatching(app.city, cityFilter)) return false;
      return true;
    });

    const counts = {
      ALL: inScope.length,
      PENDING: inScope.filter((a) => a.status === 'PENDING').length,
      MORE_INFO_REQUESTED: inScope.filter((a) => a.status === 'MORE_INFO_REQUESTED').length,
      APPROVED: inScope.filter((a) => a.status === 'APPROVED').length,
      REJECTED: inScope.filter((a) => a.status === 'REJECTED').length,
      SUSPENDED: inScope.filter((a) => a.status === 'SUSPENDED').length,
    };

    const filtered = inScope.filter((app) => {
      if (statusParam !== 'ALL' && app.status !== statusParam) return false;
      if (!q) return true;
      return (
        app.user.name.toLowerCase().includes(q) ||
        app.user.email.toLowerCase().includes(q) ||
        app.city.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        (app.licensePlate || '').toLowerCase().includes(q)
      );
    });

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
