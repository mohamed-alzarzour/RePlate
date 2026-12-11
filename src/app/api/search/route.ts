// Search API with safe Zod parsing, geo distance, dietary/cuisine filters, and sorting
import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  calculateDistanceKm,
  isRestaurantOpenNow,
  mapPriceRangeToLevel,
  parseSearchQuery,
} from '@/lib/search-params';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseSearchQuery(searchParams);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid search parameters', details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const {
      q,
      minPrice,
      maxPrice,
      priceLevel,
      minRating,
      maxDeliveryTime,
      freeDelivery,
      cuisineType,
      dietary,
      city,
      lat,
      lng,
      radiusKm,
      sortBy,
      page,
      limit,
    } = parsed.data;

    const restaurantWhere: Prisma.RestaurantWhereInput = {
      isActive: true,
      isApproved: true,
    };

    if (q) {
      restaurantWhere.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        {
          menuItems: {
            some: {
              isAvailable: true,
              isVisible: true,
              approvalStatus: 'APPROVED',
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    if (city) {
      restaurantWhere.city = { equals: city, mode: 'insensitive' };
    }

    if (minRating !== undefined) {
      restaurantWhere.rating = { gte: minRating };
    }

    if (maxDeliveryTime !== undefined) {
      restaurantWhere.estimatedPrepTime = { lte: maxDeliveryTime };
    }

    if (freeDelivery) {
      restaurantWhere.deliveryFee = { lte: 0 };
    }

    if (cuisineType) {
      restaurantWhere.cuisineTypes = { has: cuisineType };
    }

    if (dietary) {
      restaurantWhere.menuItems = {
        some: {
          isAvailable: true,
          isVisible: true,
          approvalStatus: 'APPROVED',
          dietaryTags: { has: dietary },
        },
      };
    }

    const now = new Date();
    const rawRestaurants = await prisma.restaurant.findMany({
      where: restaurantWhere,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        imageUrl: true,
        city: true,
        latitude: true,
        longitude: true,
        deliveryRadius: true,
        priceRange: true,
        rating: true,
        reviewCount: true,
        cuisineTypes: true,
        estimatedPrepTime: true,
        deliveryFee: true,
        minimumOrderAmount: true,
        isRescueActive: true,
        closedEarlyUntil: true,
        closedEarlyReason: true,
        autoOpenEnabled: true,
        manualOpenDate: true,
        timezone: true,
        operatingHours: {
          select: { dayOfWeek: true, openTime: true, closeTime: true, isClosed: true },
        },
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            listingEndTime: { gt: now },
          },
          select: { id: true, quantityAvailable: true, quantityClaimed: true },
        },
      },
      orderBy: { rating: 'desc' },
      take: 200,
    });

    const hasUserCoords = lat !== undefined && lng !== undefined && (lat !== 0 || lng !== 0);

    let enriched = rawRestaurants.map((r) => {
      const level = mapPriceRangeToLevel(r.priceRange);
      const distance = hasUserCoords
        ? calculateDistanceKm(lat!, lng!, r.latitude, r.longitude)
        : undefined;
      const hasActiveRescue = r.nightlyRescueItems.some(
        (item) => item.quantityAvailable - item.quantityClaimed > 0
      );

      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        imageUrl: r.imageUrl || '/images/placeholder-restaurant.svg',
        city: r.city,
        rating: r.rating,
        reviewCount: r.reviewCount,
        deliveryTimeMin: r.estimatedPrepTime || 30,
        deliveryTimeMax: (r.estimatedPrepTime || 30) + 15,
        deliveryFee: r.deliveryFee || 0,
        minimumOrder: r.minimumOrderAmount || 0,
        minimumOrderAmount: r.minimumOrderAmount || 0,
        estimatedPrepTime: r.estimatedPrepTime || 30,
        cuisineTypes: r.cuisineTypes as string[],
        priceRange: r.priceRange || '₺₺',
        priceLevel: level,
        distance,
        deliveryRadius: r.deliveryRadius,
        isOpen: isRestaurantOpenNow(
          r.operatingHours,
          now,
          r.closedEarlyUntil,
          r.timezone || 'Europe/Istanbul',
          { autoOpenEnabled: r.autoOpenEnabled, manualOpenDate: r.manualOpenDate }
        ),
        hasRescueDeals: r.isRescueActive || hasActiveRescue,
        isRescueActive: r.isRescueActive,
      };
    });

    if (priceLevel !== undefined) {
      enriched = enriched.filter((r) => r.priceLevel === priceLevel);
    }

    if (hasUserCoords && radiusKm !== undefined) {
      enriched = enriched.filter((r) => {
        if (r.distance === undefined) return true;
        return r.distance <= radiusKm;
      });
    }

    // Sort results
    enriched.sort((a, b) => {
      switch (sortBy) {
        case 'deliveryTime':
          return a.deliveryTimeMin - b.deliveryTimeMin;
        case 'deliveryFee':
          return a.deliveryFee - b.deliveryFee;
        case 'price':
          return a.priceLevel - b.priceLevel;
        case 'distance':
          return (a.distance ?? 9999) - (b.distance ?? 9999);
        case 'rating':
        case 'recommended':
        default:
          return b.rating - a.rating || b.reviewCount - a.reviewCount;
      }
    });

    const totalRestaurants = enriched.length;
    const skip = (page - 1) * limit;
    const pagedRestaurants = enriched.slice(skip, skip + limit);

    // Search approved & visible menu items when query or price range is provided
    const menuItemWhere: Prisma.MenuItemWhereInput = {
      isAvailable: true,
      isVisible: true,
      approvalStatus: 'APPROVED',
      restaurant: { isActive: true, isApproved: true },
    };

    if (q) {
      menuItemWhere.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (dietary) {
      menuItemWhere.dietaryTags = { has: dietary };
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
      menuItemWhere.price = {
        ...(minPrice !== undefined && { gte: minPrice }),
        ...(maxPrice !== undefined && { lte: maxPrice }),
      };
    }

    const menuItems =
      minPrice !== undefined || maxPrice !== undefined || q || dietary
        ? await prisma.menuItem.findMany({
            where: menuItemWhere,
            select: {
              id: true,
              name: true,
              description: true,
              price: true,
              imageUrl: true,
              dietaryTags: true,
              restaurant: {
                select: { id: true, name: true, slug: true },
              },
            },
            orderBy: { price: 'asc' },
            take: 10,
          })
        : [];

    return NextResponse.json({
      success: true,
      restaurants: pagedRestaurants,
      menuItems,
      pagination: {
        page,
        limit,
        total: totalRestaurants,
        totalPages: Math.max(1, Math.ceil(totalRestaurants / limit)),
      },
      filters: {
        q,
        minPrice,
        maxPrice,
        priceLevel,
        minRating,
        maxDeliveryTime,
        freeDelivery,
        cuisineType,
        dietary,
        city,
        sortBy,
      },
    });
  } catch (error) {
    console.error('[Search GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
