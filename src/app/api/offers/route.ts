// API Route: GET /api/offers - Get active offers for homepage and restaurant pages
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId');
    const limit = parseInt(searchParams.get('limit') || '20');

    const now = new Date();

    // Build where clause
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {
      isActive: true,
      startDate: { lte: now },
      endDate: { gte: now },
    };

    // Filter by restaurant if specified
    if (restaurantId) {
      where.restaurantId = restaurantId;
    }

    const offers = await prisma.offer.findMany({
      where,
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
          },
        },
        menuItem: {
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            imageUrl: true,
          },
        },
      },
      orderBy: { discountPercentage: 'desc' },
      take: limit,
    });

    // Transform offers
    const transformedOffers = offers.map(offer => ({
      id: offer.id,
      title: offer.title,
      description: offer.description,
      discountPercentage: offer.discountPercentage,
      startDate: offer.startDate.toISOString(),
      endDate: offer.endDate.toISOString(),
      restaurant: offer.restaurant,
      menuItem: offer.menuItem ? {
        ...offer.menuItem,
        originalPrice: offer.menuItem.price,
        discountedPrice: Math.round(offer.menuItem.price * (1 - offer.discountPercentage / 100) * 100) / 100,
      } : null,
    }));

    return NextResponse.json({ offers: transformedOffers });

  } catch (error) {
    console.error('Fetch offers error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch offers' },
      { status: 500 }
    );
  }
}
