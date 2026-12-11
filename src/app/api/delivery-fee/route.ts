// API Route: GET /api/delivery-fee
// Live distance-based delivery fee quote & regional commercial rates using restaurant GPS, customer GPS, and regional pricing rules.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  hasValidGpsCoords,
  haversineDistanceKm,
  resolveDeliveryFeeForDistance,
} from '@/lib/delivery-pricing';
import { getEffectivePricingRuleForRestaurant } from '@/lib/delivery-pricing-server';
import { isStripeCardCurrencySupported } from '@/lib/currency';
import { isRestaurantClosedEarly, isRestaurantWaitingForManualOpen } from '@/lib/search-params';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const restaurantId = sp.get('restaurantId')?.trim();
    if (!restaurantId) {
      return NextResponse.json({ error: 'restaurantId is required' }, { status: 400 });
    }

    const deliveryTypeRaw = (sp.get('deliveryType') || 'DELIVERY').toUpperCase();
    const deliveryType = deliveryTypeRaw === 'PICKUP' ? 'PICKUP' : 'DELIVERY';

    const latRaw = sp.get('lat');
    const lngRaw = sp.get('lng');
    const userLat = latRaw !== null && latRaw !== '' ? Number(latRaw) : null;
    const userLng = lngRaw !== null && lngRaw !== '' ? Number(lngRaw) : null;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true,
        name: true,
        city: true,
        country: true,
        timezone: true,
        latitude: true,
        longitude: true,
        deliveryFee: true,
        minimumOrderAmount: true,
        closedEarlyUntil: true,
        closedEarlyReason: true,
        autoOpenEnabled: true,
        manualOpenDate: true,
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const rule = await getEffectivePricingRuleForRestaurant({
      city: restaurant.city,
      country: restaurant.country,
    });

    const canCalculateDistance =
      deliveryType === 'DELIVERY' &&
      hasValidGpsCoords(restaurant.latitude, restaurant.longitude) &&
      hasValidGpsCoords(userLat, userLng);

    const distanceKm = canCalculateDistance
      ? haversineDistanceKm(restaurant.latitude, restaurant.longitude, userLat!, userLng!)
      : null;

    const quote = resolveDeliveryFeeForDistance({
      distanceKm,
      rule,
      deliveryType,
      fallbackFee: restaurant.deliveryFee,
    });

    const now = new Date();
    const effectiveTz = restaurant.timezone || rule.timezone || 'Europe/Istanbul';
    const isClosedEarly = isRestaurantClosedEarly(restaurant.closedEarlyUntil, now);
    const waitingForManualOpen = isRestaurantWaitingForManualOpen(
      {
        autoOpenEnabled: restaurant.autoOpenEnabled,
        manualOpenDate: restaurant.manualOpenDate,
      },
      now,
      effectiveTz
    );
    const effectiveMinOrder = Math.max(
      restaurant.minimumOrderAmount ?? 0,
      rule.minOrderFloor ?? 0
    );

    return NextResponse.json({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      city: restaurant.city,
      region: rule.region,
      fee: quote.fee,
      distanceKm: quote.distanceKm,
      tierLabel: quote.tierLabel,
      currencyCode: quote.currencyCode,
      currencySymbol: quote.currencySymbol,
      cardSupported: isStripeCardCurrencySupported(quote.currencyCode),
      serviceFeeRate: rule.serviceFeeRate ?? 0.05,
      taxRate: rule.taxRate ?? 0.08,
      minOrderFloor: rule.minOrderFloor ?? 0,
      effectiveMinimumOrderAmount: effectiveMinOrder,
      timezone: effectiveTz,
      outOfRange: quote.outOfRange,
      source: quote.source,
      maxDistanceKm: rule.maxDistanceKm,
      outOfRangePolicy: rule.outOfRangePolicy,
      tiers: rule.tiers,
      isClosedEarly,
      waitingForManualOpen,
      autoOpenEnabled: restaurant.autoOpenEnabled ?? true,
      closedEarlyUntil: restaurant.closedEarlyUntil ? restaurant.closedEarlyUntil.toISOString() : null,
      closedEarlyReason: restaurant.closedEarlyReason ?? null,
    });
  } catch (error) {
    console.error('[DeliveryFee GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to calculate delivery fee' }, { status: 500 });
  }
}
