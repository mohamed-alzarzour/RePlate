// API Route: POST /api/restaurant/reviews/[reviewId]/reply - Partner response to customer review
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const replySchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, 'Reply must be at least 2 characters')
    .max(1000, 'Reply must be under 1000 characters'),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ reviewId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { reviewId } = await params;
    const body = await request.json();
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid reply message' },
        { status: 400 }
      );
    }

    const review = await prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        restaurant: { select: { ownerId: true, name: true, city: true, slug: true } },
      },
    });

    if (!review) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        review.restaurant.city,
        'reply to restaurant reviews'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (review.restaurant.ownerId !== session.user.id) {
      return NextResponse.json(
        { error: 'Forbidden — You can only reply to reviews for your own restaurant' },
        { status: 403 }
      );
    }

    const response = await prisma.reviewResponse.upsert({
      where: { reviewId },
      update: { message: parsed.data.message },
      create: {
        reviewId,
        message: parsed.data.message,
      },
    });

    await prisma.notification
      .create({
        data: {
          userId: review.userId,
          type: 'REVIEW_REQUEST',
          title: `${review.restaurant.name} replied to your review`,
          message: parsed.data.message.slice(0, 140),
          region: review.restaurant.city,
          data: {
            reviewId,
            url: `/restaurants/${review.restaurant.slug}`,
          },
        },
      })
      .catch(() => {});

    try {
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (session.user.role === 'ADMIN') {
      await createAuditLog({
        action: 'RESTAURANT_EDITED_BY_ADMIN',
        adminId: session.user.id,
        adminScopeRegion: review.restaurant.city,
        targetId: reviewId,
        targetType: 'REVIEW',
        details: buildRichAuditDetails({
          summary: `Posted review reply on behalf of "${review.restaurant.name}" (${review.restaurant.city})`,
          entityName: review.restaurant.name,
          city: review.restaurant.city,
        }),
        ipAddress: getClientIP(request),
      });
    } else {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_REVIEW_REPLIED',
        summary: `Replied to customer review (${review.overallRating}★): "${parsed.data.message.slice(0, 120)}"`,
        restaurantId: review.restaurantId,
        city: review.restaurant.city,
        metadata: { reviewId, rating: review.overallRating },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, response });
  } catch (error) {
    console.error('[ReviewReply POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to save review reply' }, { status: 500 });
  }
}
