// API Route: GET /api/rescue - Live Nightly Food Rescue Discovery Feed
// Uses Europe/Istanbul timezone, real listing time-window filters, remaining stock check,
// and graceful non-geolocation fallback (returns all active deals when lat/lng not provided).
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getIstanbulRescueWindow } from '@/lib/rescue-utils';
import { calculateDistanceKm, isRestaurantWaitingForManualOpen } from '@/lib/search-params';
import { areCitiesMatching } from '@/lib/city-match';
import type { RescueItem, RescueReason, RescueResponse } from '@/types/rescue';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const latParam = searchParams.get('lat');
    const lngParam = searchParams.get('lng');
    const radiusParam = searchParams.get('radius');
    const cityFilter = searchParams.get('city')?.trim();

    const latitude = latParam ? Number(latParam) : 0;
    const longitude = lngParam ? Number(lngParam) : 0;
    const hasValidCoords =
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      (latitude !== 0 || longitude !== 0) &&
      Math.abs(latitude) <= 90 &&
      Math.abs(longitude) <= 180;
    const parsedRadius = radiusParam ? Number(radiusParam) : 0;
    const applyRadiusFilter = hasValidCoords && Number.isFinite(parsedRadius) && parsedRadius > 0;

    const now = new Date();
    const { isActive, windowStart, windowEnd } = getIstanbulRescueWindow(now);

    const response: RescueResponse = {
      success: true,
      isRescueHours: isActive,
      currentTime: now.toISOString(),
      rescueWindowStart: windowStart.toISOString(),
      rescueWindowEnd: windowEnd.toISOString(),
      items: [],
    };

    // Fetch genuinely active, in-window rescue listings from open, approved, active restaurants
    const rawItems = await prisma.nightlyRescueItem.findMany({
      where: {
        status: 'ACTIVE',
        listingStartTime: { lte: now },
        listingEndTime: { gt: now },
        restaurant: {
          isActive: true,
          isApproved: true,
          OR: [{ closedEarlyUntil: null }, { closedEarlyUntil: { lte: now } }],
        },
      },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            city: true,
            slug: true,
            imageUrl: true,
            latitude: true,
            longitude: true,
            deliveryFee: true,
            minimumOrderAmount: true,
            timezone: true,
            autoOpenEnabled: true,
            manualOpenDate: true,
          },
        },
        menuItem: {
          select: {
            id: true,
            name: true,
            description: true,
            imageUrl: true,
            price: true,
          },
        },
      },
      orderBy: [{ discountPercent: 'desc' }, { listingEndTime: 'asc' }],
      take: 150,
    });

    const mappedItems: RescueItem[] = [];
    for (const item of rawItems) {
      if (cityFilter && !areCitiesMatching(item.restaurant.city, cityFilter)) {
        continue;
      }
      if (
        isRestaurantWaitingForManualOpen(
          {
            autoOpenEnabled: item.restaurant.autoOpenEnabled,
            manualOpenDate: item.restaurant.manualOpenDate,
          },
          now,
          item.restaurant.timezone || 'Europe/Istanbul'
        )
      ) {
        continue;
      }
      const quantityLeft = item.quantityAvailable - item.quantityClaimed;
      if (quantityLeft <= 0) continue;

      let distance: number | undefined;
      if (hasValidCoords && item.restaurant.latitude && item.restaurant.longitude) {
        distance = calculateDistanceKm(
          latitude,
          longitude,
          item.restaurant.latitude,
          item.restaurant.longitude
        );
        if (applyRadiusFilter && distance > parsedRadius) {
          continue;
        }
      }

      mappedItems.push({
        id: item.id,
        restaurantId: item.restaurant.id,
        restaurantName: item.restaurant.name,
        restaurantCity: item.restaurant.city,
        restaurantSlug: item.restaurant.slug,
        restaurantImage: item.restaurant.imageUrl || '/images/placeholder-restaurant.svg',
        restaurantDeliveryFee: item.restaurant.deliveryFee,
        restaurantMinOrder: item.restaurant.minimumOrderAmount,
        menuItemId: item.menuItem.id,
        itemName: item.menuItem.name,
        itemDescription: item.menuItem.description || '',
        itemImage:
          item.menuItem.imageUrl || item.restaurant.imageUrl || '/images/placeholder-food.svg',
        originalPrice: item.originalPrice,
        rescuePrice: item.rescuePrice,
        discountPercent: item.discountPercent,
        quantityAvailable: item.quantityAvailable,
        quantityClaimed: item.quantityClaimed,
        quantityLeft,
        pickupWindowStart: item.pickupWindowStart.toISOString(),
        pickupWindowEnd: item.pickupWindowEnd.toISOString(),
        listingEndTime: item.listingEndTime.toISOString(),
        timeRemainingMs: Math.max(0, item.listingEndTime.getTime() - now.getTime()),
        reason: item.reason as RescueReason,
        conditionNotes: item.conditionNotes,
        distance,
      });
    }

    // Sort: nearest first if user has coords, otherwise highest discount & soonest expiry
    mappedItems.sort((a, b) => {
      if (a.distance !== undefined && b.distance !== undefined && Math.abs(a.distance - b.distance) > 0.5) {
        return a.distance - b.distance;
      }
      if (b.discountPercent !== a.discountPercent) {
        return b.discountPercent - a.discountPercent;
      }
      return a.timeRemainingMs - b.timeRemainingMs;
    });

    response.items = mappedItems;

    if (!isActive && mappedItems.length === 0) {
      response.message =
        'Nightly Food Rescue runs daily from 21:00 to 02:00 (Turkey time). Check back tonight!';
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error('[Rescue GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json(
      { success: false, error: 'Failed to fetch rescue items' },
      { status: 500 }
    );
  }
}
