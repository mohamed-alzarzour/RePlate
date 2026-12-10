// API Route: PATCH / DELETE / POST /api/reviews/[id]
// Author edit/delete (with atomic restaurant rating recalculation) & authenticated abuse reporting
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching } from '@/lib/city-match';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

const editReviewSchema = z.object({
  rating: z.number().int().min(1).max(5).optional(),
  foodQualityRating: z.number().int().min(1).max(5).nullable().optional(),
  deliveryRating: z.number().int().min(1).max(5).nullable().optional(),
  valueRating: z.number().int().min(1).max(5).nullable().optional(),
  sustainabilityRating: z.number().int().min(1).max(5).nullable().optional(),
  title: z.string().trim().max(120).nullable().optional(),
  comment: z.string().trim().max(1500).nullable().optional(),
  images: z.array(z.string().url()).max(4).optional(),
});

const reportReviewSchema = z.object({
  action: z.literal('report'),
  reason: z.string().trim().min(5, 'Please provide a reason (at least 5 characters)').max(500),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: reviewId } = await params;
    const body = await request.json();
    const parsed = editReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review update' },
        { status: 400 }
      );
    }

    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
      include: { restaurant: { select: { id: true, name: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    if (existing.userId !== session.user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only edit your own reviews' },
        { status: 403 }
      );
    }

    const d = parsed.data;
    const { review, newRating, newReviewCount } = await prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id: reviewId },
        data: {
          ...(d.rating !== undefined && { overallRating: d.rating }),
          ...(d.foodQualityRating !== undefined && { foodQualityRating: d.foodQualityRating }),
          ...(d.deliveryRating !== undefined && { deliveryRating: d.deliveryRating }),
          ...(d.valueRating !== undefined && { valueRating: d.valueRating }),
          ...(d.sustainabilityRating !== undefined && {
            sustainabilityRating: d.sustainabilityRating,
          }),
          ...(d.title !== undefined && { title: d.title || null }),
          ...(d.comment !== undefined && { comment: d.comment || null }),
          ...(d.images !== undefined && { images: d.images }),
        },
        include: {
          user: { select: { id: true, name: true, avatar: true } },
          response: { select: { id: true, message: true, createdAt: true } },
        },
      });

      const agg = await tx.review.aggregate({
        where: { restaurantId: existing.restaurantId, isVisible: true },
        _avg: { overallRating: true },
        _count: true,
      });

      const avg = Math.round((agg._avg.overallRating ?? 0) * 10) / 10;
      await tx.restaurant.update({
        where: { id: existing.restaurantId },
        data: { rating: avg, reviewCount: agg._count },
      });

      return { review: updated, newRating: avg, newReviewCount: agg._count };
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, review, newRating, newReviewCount });
  } catch (error) {
    console.error('[Review PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update review' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: reviewId } = await params;
    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
      select: { id: true, userId: true, restaurantId: true },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    if (existing.userId !== session.user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only delete your own reviews' },
        { status: 403 }
      );
    }

    const { newRating, newReviewCount } = await prisma.$transaction(async (tx) => {
      await tx.review.delete({ where: { id: reviewId } });

      const agg = await tx.review.aggregate({
        where: { restaurantId: existing.restaurantId, isVisible: true },
        _avg: { overallRating: true },
        _count: true,
      });

      const avg = Math.round((agg._avg.overallRating ?? 0) * 10) / 10;
      await tx.restaurant.update({
        where: { id: existing.restaurantId },
        data: { rating: avg, reviewCount: agg._count },
      });

      return { newRating: avg, newReviewCount: agg._count };
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, newRating, newReviewCount });
  } catch (error) {
    console.error('[Review DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id: reviewId } = await params;
    const body = await request.json();
    const parsed = reportReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid report payload' },
        { status: 400 }
      );
    }

    const existing = await prisma.review.findUnique({
      where: { id: reviewId },
      include: { restaurant: { select: { id: true, name: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: {
        reportCount: { increment: 1 },
        reportedReason: parsed.data.reason,
      },
      select: { id: true, reportCount: true },
    });

    // Notify local City & Regional Admins covering this restaurant's city
    if (typeof prisma.user?.findMany === 'function' && typeof prisma.notification?.createMany === 'function') {
      const allAdmins = await prisma.user.findMany({
        where: { role: 'ADMIN', isActive: true },
        select: {
          id: true,
          name: true,
          email: true,
          adminTier: true,
          adminScopeRegion: true,
          supervisorId: true,
          adminJurisdiction: true,
        },
      });
      const areaAdmins = allAdmins.filter((a) => {
        if (resolveAdminTier(a) === 'GLOBAL') return false;
        const cities = getEffectiveAdminCities(a as AdminHierarchyNode, allAdmins, 'region');
        return cities.some((c) => areCitiesMatching(c, existing.restaurant.city));
      });
      if (areaAdmins.length > 0) {
        await prisma.notification.createMany({
          data: areaAdmins.map((admin) => ({
            userId: admin.id,
            type: 'SYSTEM' as const,
            title: `Review Reported — ${existing.restaurant.name}`,
            message: `A review on ${existing.restaurant.name} (${existing.restaurant.city}) was flagged for moderation: ${parsed.data.reason}`,
            region: existing.restaurant.city,
            data: { reviewId, restaurantId: existing.restaurantId, url: '/admin/restaurants?tab=reviews' },
          })),
        });
      }
    }

    return NextResponse.json({
      success: true,
      reportCount: updated.reportCount,
      message: 'Review reported to local moderation team.',
    });
  } catch (error) {
    console.error('[Review POST report] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to report review' }, { status: 500 });
  }
}
