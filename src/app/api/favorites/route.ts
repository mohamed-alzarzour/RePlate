// Canonical Favorites API - Unified CRUD for user's favorite restaurants
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { isRestaurantOpenNow, mapPriceRangeToLevel } from '@/lib/search-params';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const now = new Date();
    const favorites = await prisma.favorite.findMany({
      where: { userId: session.user.id },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            imageUrl: true,
            priceRange: true,
            rating: true,
            reviewCount: true,
            cuisineTypes: true,
            estimatedPrepTime: true,
            deliveryFee: true,
            isRescueActive: true,
            closedEarlyUntil: true,
            autoOpenEnabled: true,
            manualOpenDate: true,
            timezone: true,
            operatingHours: {
              select: { dayOfWeek: true, openTime: true, closeTime: true, isClosed: true },
            },
            nightlyRescueItems: {
              where: { status: 'ACTIVE', listingEndTime: { gt: now } },
              select: { id: true, quantityAvailable: true, quantityClaimed: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      success: true,
      favorites: favorites.map((f) => {
        const r = f.restaurant;
        const prep = r.estimatedPrepTime || 30;
        const hasRescueDeals =
          r.isRescueActive ||
          r.nightlyRescueItems.some((item) => item.quantityAvailable - item.quantityClaimed > 0);
        return {
          favoriteId: f.id,
          createdAt: f.createdAt,
          addedAt: f.createdAt,
          id: r.id,
          name: r.name,
          slug: r.slug,
          description: r.description,
          imageUrl: r.imageUrl || '/images/placeholder-restaurant.svg',
          rating: r.rating,
          reviewCount: r.reviewCount,
          cuisineTypes: r.cuisineTypes,
          estimatedPrepTime: prep,
          deliveryTimeMin: prep,
          deliveryTimeMax: prep + 15,
          deliveryFee: r.deliveryFee,
          priceLevel: mapPriceRangeToLevel(r.priceRange),
          isOpen: isRestaurantOpenNow(
            r.operatingHours,
            now,
            r.closedEarlyUntil,
            r.timezone || 'Europe/Istanbul',
            { autoOpenEnabled: r.autoOpenEnabled, manualOpenDate: r.manualOpenDate }
          ),
          hasRescueDeals,
        };
      }),
    });
  } catch (error) {
    console.error('[Favorites GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500 });
  }
}

const addFavoriteSchema = z.object({
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = addFavoriteSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json({ error: 'Invalid restaurant ID' }, { status: 400 });
    }

    const { restaurantId } = validated.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true },
    });
    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const favorite = await prisma.favorite.upsert({
      where: {
        userId_restaurantId: {
          userId: session.user.id,
          restaurantId,
        },
      },
      update: {},
      create: {
        userId: session.user.id,
        restaurantId,
      },
    });

    return NextResponse.json({
      success: true,
      favoriteId: favorite.id,
      message: 'Added to favorites',
    });
  } catch (error) {
    console.error('[Favorites POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to add favorite' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const restaurantId = new URL(request.url).searchParams.get('restaurantId');
    if (!restaurantId) {
      return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });
    }

    await prisma.favorite.deleteMany({
      where: {
        userId: session.user.id,
        restaurantId,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Removed from favorites',
    });
  } catch (error) {
    console.error('[Favorites DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to remove favorite' }, { status: 500 });
  }
}
