// Reviews API - Submit and fetch restaurant reviews
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

// GET - Fetch reviews for a restaurant
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '10');

    if (!restaurantId) {
      return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });
    }

    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { 
          restaurantId,
          isVisible: true,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatar: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.review.count({
        where: { restaurantId, isVisible: true },
      }),
    ]);

    return NextResponse.json({
      reviews,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {
    console.error('Get reviews error:', error);
    return NextResponse.json({ error: 'Failed to fetch reviews' }, { status: 500 });
  }
}

// POST - Submit a new review
import { z } from 'zod';

const createReviewSchema = z.object({
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  rating: z.number().min(1).max(5),
  title: z.string().optional(),
  comment: z.string().optional(),
  orderId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    
    // Validate with Zod
    const validation = createReviewSchema.safeParse(body);
    
    if (!validation.success) {
      return NextResponse.json({ 
        error: 'Invalid input',
        details: validation.error.flatten().fieldErrors,
      }, { status: 400 });
    }

    const { restaurantId, rating, title, comment, orderId } = validation.data;

    // Check if user has a DELIVERED order from this restaurant
    const deliveredOrder = await prisma.order.findFirst({
      where: {
        customerId: session.user.id,
        restaurantId,
        status: 'DELIVERED',
      },
    });

    if (!deliveredOrder) {
      return NextResponse.json({ 
        error: 'You can only review restaurants where you have completed orders' 
      }, { status: 403 });
    }

    // Check if user already reviewed this restaurant
    const existingReview = await prisma.review.findFirst({
      where: {
        userId: session.user.id,
        restaurantId,
      },
    });

    if (existingReview) {
      return NextResponse.json({ 
        error: 'You have already reviewed this restaurant' 
      }, { status: 400 });
    }

    // Check if order was a rescue order
    const wasRescue = deliveredOrder.isRescueOrder;

    // Create the review
    const review = await prisma.review.create({
      data: {
        userId: session.user.id,
        restaurantId,
        orderId: orderId || deliveredOrder.id,
        overallRating: rating,
        title,
        comment,
        isVerifiedPurchase: true,
        wasRescueOrder: wasRescue,
      },
    });

    // Recalculate restaurant's average rating
    const aggregation = await prisma.review.aggregate({
      where: { restaurantId, isVisible: true },
      _avg: { overallRating: true },
      _count: true,
    });

    await prisma.restaurant.update({
      where: { id: restaurantId },
      data: {
        rating: aggregation._avg.overallRating || 0,
        reviewCount: aggregation._count,
      },
    });

    return NextResponse.json({
      success: true,
      review,
      newRating: aggregation._avg.overallRating,
      newReviewCount: aggregation._count,
    });

  } catch (error) {
    console.error('Submit review error:', error);
    return NextResponse.json({ error: 'Failed to submit review' }, { status: 500 });
  }
}
