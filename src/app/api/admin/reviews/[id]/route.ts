// API Route: PATCH /api/admin/reviews/[id]
// City & Regional Admin hide/restore review moderation with atomic restaurant rating recalculation
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const moderateReviewSchema = z.object({
  action: z.enum(['hide', 'restore']),
  reason: z.string().trim().max(500).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id: reviewId } = await params;
    const body = await request.json();
    const parsed = moderateReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid moderation payload' },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const reason = parsed.data.reason?.trim() || '';

    if (action === 'hide' && reason.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a moderation reason (at least 3 characters) when hiding a review.' },
        { status: 400 }
      );
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        restaurant: { select: { id: true, name: true, city: true } },
      },
    });

    if (!review) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, review.restaurant.city)) {
      return NextResponse.json(
        { error: 'Review belongs to a restaurant outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    const nextVisible = action === 'restore';

    const { updatedReview, newRating, newReviewCount } = await prisma.$transaction(async (tx) => {
      const upd = await tx.review.update({
        where: { id: reviewId },
        data: nextVisible
          ? {
              isVisible: true,
              hiddenReason: null,
              hiddenByAdminId: null,
              reportCount: 0,
              reportedReason: null,
            }
          : {
              isVisible: false,
              hiddenReason: reason,
              hiddenByAdminId: ctx.adminId,
            },
      });

      const agg = await tx.review.aggregate({
        where: { restaurantId: review.restaurantId, isVisible: true },
        _avg: { overallRating: true },
        _count: true,
      });

      const avg = Math.round((agg._avg.overallRating ?? 0) * 10) / 10;

      await tx.restaurant.update({
        where: { id: review.restaurantId },
        data: { rating: avg, reviewCount: agg._count },
      });

      if (!nextVisible) {
        await tx.notification.create({
          data: {
            userId: review.userId,
            type: 'SYSTEM',
            title: `Review Moderated — ${review.restaurant.name}`,
            message: `Your review on ${review.restaurant.name} was hidden by an area moderator: ${reason}`,
            region: review.restaurant.city,
            data: { reviewId, restaurantId: review.restaurantId, url: '/profile/support' },
          },
        });
      }

      return { updatedReview: upd, newRating: avg, newReviewCount: agg._count };
    });

    await createAuditLog({
      action: nextVisible ? 'REVIEW_RESTORED' : 'REVIEW_HIDDEN',
      adminId: ctx.adminId,
      targetId: reviewId,
      targetType: 'REVIEW',
      details: buildRichAuditDetails({
        summary: nextVisible
          ? `Restored review on "${review.restaurant.name}" (${review.restaurant.city})`
          : `Hid review on "${review.restaurant.name}" (${review.restaurant.city}): ${reason}`,
        entityName: review.restaurant.name,
        city: review.restaurant.city,
        reason: reason || null,
        changes: [
          { field: 'isVisible', label: 'Review Visible', from: review.isVisible, to: nextVisible },
        ],
        metadata: {
          restaurantId: review.restaurantId,
          newRating,
          newReviewCount,
        },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({
      success: true,
      review: updatedReview,
      newRating,
      newReviewCount,
    });
  } catch (error) {
    console.error('[AdminReviews PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to moderate review' }, { status: 500 });
  }
}
