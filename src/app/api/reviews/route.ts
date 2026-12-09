// Reviews API - Submit and fetch verified restaurant reviews (with sub-ratings & partner responses)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId')?.trim();
    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '10', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 50) : 10;

    if (!restaurantId) {
      return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });
    }

    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { restaurantId, isVisible: true },
        include: {
          user: { select: { id: true, name: true, avatar: true } },
          response: { select: { id: true, message: true, createdAt: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({ where: { restaurantId, isVisible: true } }),
    ]);

    return NextResponse.json({
      reviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[Reviews GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch reviews' }, { status: 500 });
  }
}

const createReviewSchema = z.object({
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  rating: z.number().int('Rating must be a whole number').min(1).max(5),
  foodQualityRating: z.number().int().min(1).max(5).optional(),
  deliveryRating: z.number().int().min(1).max(5).optional(),
  valueRating: z.number().int().min(1).max(5).optional(),
  sustainabilityRating: z.number().int().min(1).max(5).optional(),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().max(1500).optional(),
  images: z.array(z.string().url()).max(4).optional(),
  rescueExperience: z.string().trim().max(500).optional(),
  orderId: z.string().trim().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validation = createReviewSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: validation.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const d = validation.data;

    // Verify the customer actually has a DELIVERED order for this restaurant (and owns orderId if provided)
    const deliveredOrder = await prisma.order.findFirst({
      where: {
        customerId: session.user.id,
        restaurantId: d.restaurantId,
        status: 'DELIVERED',
        ...(d.orderId ? { id: d.orderId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, isRescueOrder: true },
    });

    if (!deliveredOrder) {
      return NextResponse.json(
        { error: 'You can only review restaurants where you have a delivered order' },
        { status: 403 }
      );
    }

    const existingReview = await prisma.review.findFirst({
      where: {
        userId: session.user.id,
        restaurantId: d.restaurantId,
        orderId: deliveredOrder.id,
      },
      select: { id: true },
    });

    if (existingReview) {
      return NextResponse.json(
        { error: 'You have already reviewed this order' },
        { status: 409 }
      );
    }

    const { review, newRating, newReviewCount } = await prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          userId: session.user.id,
          restaurantId: d.restaurantId,
          orderId: deliveredOrder.id,
          overallRating: d.rating,
          foodQualityRating: d.foodQualityRating ?? null,
          deliveryRating: d.deliveryRating ?? null,
          valueRating: d.valueRating ?? null,
          sustainabilityRating: d.sustainabilityRating ?? null,
          title: d.title || null,
          comment: d.comment || null,
          images: d.images ?? [],
          rescueExperience: d.rescueExperience || null,
          isVerifiedPurchase: true,
          wasRescueOrder: deliveredOrder.isRescueOrder,
        },
        include: {
          user: { select: { id: true, name: true, avatar: true } },
        },
      });

      const aggregation = await tx.review.aggregate({
        where: { restaurantId: d.restaurantId, isVisible: true },
        _avg: { overallRating: true },
        _count: true,
      });

      const avg = Math.round((aggregation._avg.overallRating ?? 0) * 10) / 10;

      await tx.restaurant.update({
        where: { id: d.restaurantId },
        data: { rating: avg, reviewCount: aggregation._count },
      });

      return { review: created, newRating: avg, newReviewCount: aggregation._count };
    });

    revalidateTag('homepage', 'default');
    revalidateTag('restaurants', 'default');
    revalidateTag('restaurant-menu', 'default');

    return NextResponse.json({
      success: true,
      review,
      newRating,
      newReviewCount,
    });
  } catch (error) {
    console.error('[Reviews POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
  }
}
