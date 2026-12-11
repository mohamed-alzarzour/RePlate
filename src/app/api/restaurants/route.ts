import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  calculateDistanceKm,
  isRestaurantOpenNow,
  mapPriceRangeToLevel,
} from '@/lib/search-params';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');
    const userLat = latParam !== null ? Number(latParam) : undefined;
    const userLng = lngParam !== null ? Number(lngParam) : undefined;
    const hasCoords =
      userLat !== undefined &&
      userLng !== undefined &&
      Number.isFinite(userLat) &&
      Number.isFinite(userLng) &&
      (userLat !== 0 || userLng !== 0);

    const now = new Date();

    const restaurants = await prisma.restaurant.findMany({
      where: {
        isActive: true,
        isApproved: true,
      },
      include: {
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            listingEndTime: { gt: now },
          },
          select: { id: true, quantityAvailable: true, quantityClaimed: true },
        },
        operatingHours: true,
      },
      orderBy: [{ rating: 'desc' }, { reviewCount: 'desc' }],
    });

    const formattedRestaurants = restaurants.map((r) => {
      const isOpen = isRestaurantOpenNow(
        r.operatingHours,
        now,
        r.closedEarlyUntil,
        r.timezone || 'Europe/Istanbul',
        { autoOpenEnabled: r.autoOpenEnabled, manualOpenDate: r.manualOpenDate }
      );
      const activeRescueCount = r.nightlyRescueItems.filter(
        (item) => item.quantityAvailable - item.quantityClaimed > 0
      ).length;
      const hasRescueDeals = r.isRescueActive || activeRescueCount > 0;
      const distance = hasCoords
        ? calculateDistanceKm(userLat!, userLng!, r.latitude, r.longitude)
        : undefined;

      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        city: r.city,
        imageUrl: r.imageUrl || '/images/placeholder-restaurant.svg',
        rating: r.rating,
        reviewCount: r.reviewCount,
        deliveryTimeMin: r.estimatedPrepTime || 30,
        deliveryTimeMax: (r.estimatedPrepTime || 30) + 15,
        deliveryFee: r.deliveryFee || 0,
        minimumOrder: r.minimumOrderAmount || 0,
        deliveryRadius: r.deliveryRadius || 10,
        cuisineTypes: r.cuisineTypes as string[],
        priceRange: r.priceRange || '₺₺',
        priceLevel: mapPriceRangeToLevel(r.priceRange),
        distance,
        isOpen,
        hasRescueDeals,
      };
    });

    return NextResponse.json({ success: true, restaurants: formattedRestaurants });
  } catch (error) {
    console.error('[Restaurants GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch restaurants' }, { status: 500 });
  }
}
