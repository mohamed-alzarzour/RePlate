// API Route: GET /api/admin/reviews
// Area-scoped review moderation queue for City & Regional Admins (read-only oversight for Global)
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

    const filter = (request.nextUrl.searchParams.get('filter') || 'reported').toLowerCase();
    const scopeMode = parseAdminScopeMode(request.nextUrl.searchParams.get('scope'));
    const cityFilter = (request.nextUrl.searchParams.get('city') || '').trim();
    const q = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

    const raw = await prisma.review.findMany({
      where:
        filter === 'reported'
          ? { reportCount: { gt: 0 } }
          : filter === 'hidden'
            ? { isVisible: false }
            : {},
      include: {
        user: { select: { id: true, name: true, email: true } },
        restaurant: { select: { id: true, name: true, slug: true, city: true } },
        response: { select: { id: true, message: true, createdAt: true } },
      },
      orderBy: [{ reportCount: 'desc' }, { createdAt: 'desc' }],
      take: 150,
    });

    const inScope = raw.filter((rev) => {
      if (!canAdminAccessCity(ctx, rev.restaurant.city, scopeMode)) return false;
      if (cityFilter && !areCitiesMatching(rev.restaurant.city, cityFilter)) return false;
      if (!q) return true;
      return (
        rev.restaurant.name.toLowerCase().includes(q) ||
        rev.user.name.toLowerCase().includes(q) ||
        rev.user.email.toLowerCase().includes(q) ||
        (rev.comment || '').toLowerCase().includes(q) ||
        (rev.reportedReason || '').toLowerCase().includes(q)
      );
    });

    const allScopeReviews = await prisma.review.findMany({
      select: { isVisible: true, reportCount: true, restaurant: { select: { city: true } } },
      take: 1500,
    });
    const scopedCounts = allScopeReviews.filter((r) =>
      canAdminAccessCity(ctx, r.restaurant.city, scopeMode)
    );

    return NextResponse.json({
      reviews: inScope,
      counts: {
        reported: scopedCounts.filter((r) => r.reportCount > 0 && r.isVisible).length,
        hidden: scopedCounts.filter((r) => !r.isVisible).length,
        all: scopedCounts.length,
      },
      isReadOnlyOversight: ctx.isGlobal,
      adminTier: ctx.adminTier,
    });
  } catch (error) {
    console.error('[AdminReviews GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load reviews for moderation' }, { status: 500 });
  }
}
