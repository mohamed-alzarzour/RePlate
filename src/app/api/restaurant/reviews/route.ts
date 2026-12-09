// API Route: GET /api/restaurant/reviews - List customer reviews for partner's restaurant
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requestedRestaurantId = request.nextUrl.searchParams.get('restaurantId');
    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
      },
      select: { id: true, name: true, rating: true, reviewCount: true },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const reviews = await prisma.review.findMany({
      where: { restaurantId: restaurant.id },
      include: {
        user: { select: { id: true, name: true, avatar: true } },
        response: { select: { id: true, message: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return NextResponse.json({
      success: true,
      restaurant,
      reviews,
    });
  } catch (error) {
    console.error('[RestaurantReviews GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load reviews' }, { status: 500 });
  }
}
