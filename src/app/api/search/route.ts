// Search API with advanced filters
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const searchParamsSchema = z.object({
  q: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  priceLevel: z.coerce.number().min(1).max(3).optional(), // 1=$, 2=$$, 3=$$$
  rating: z.coerce.number().min(0).max(5).optional(),
  deliveryTime: z.coerce.number().min(0).optional(), // max minutes
  cuisineType: z.string().optional(),
  dietary: z.string().optional(), // comma-separated: Halal,Vegan,Gluten-Free
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(50).default(20),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    
    // Parse and validate query params
    const params = searchParamsSchema.safeParse({
      q: searchParams.get('q'),
      minPrice: searchParams.get('minPrice'),
      maxPrice: searchParams.get('maxPrice'),
      priceLevel: searchParams.get('priceLevel'),
      rating: searchParams.get('rating'),
      deliveryTime: searchParams.get('deliveryTime'),
      cuisineType: searchParams.get('cuisineType'),
      dietary: searchParams.get('dietary'),
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
    });

    if (!params.success) {
      return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
    }

    const { q, minPrice, maxPrice, priceLevel, rating, deliveryTime, cuisineType, dietary, page, limit } = params.data;
    const skip = (page - 1) * limit;
    const dietaryList = dietary ? dietary.split(',').map(d => d.trim()) : [];

    // Build restaurant WHERE clause
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const restaurantWhere: any = {
      isActive: true,
      isApproved: true,
    };

    // Text search on name/description
    if (q) {
      restaurantWhere.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    // Rating filter
    if (rating) {
      restaurantWhere.rating = { gte: rating };
    }

    // Delivery time filter
    if (deliveryTime) {
      restaurantWhere.estimatedPrepTime = { lte: deliveryTime };
    }

    // Cuisine type filter
    if (cuisineType) {
      restaurantWhere.cuisineTypes = { has: cuisineType };
    }

    // Price level filter (maps to minimum order threshold)
    if (priceLevel) {
      switch (priceLevel) {
        case 1: // $ - Under 30
          restaurantWhere.minimumOrderAmount = { lte: 30 };
          break;
        case 2: // $$ - 30-60
          restaurantWhere.minimumOrderAmount = { gte: 30, lte: 60 };
          break;
        case 3: // $$$ - Over 60
          restaurantWhere.minimumOrderAmount = { gte: 60 };
          break;
      }
    }

    // Dietary filters (searches cuisine types for now)
    if (dietaryList.length > 0) {
      restaurantWhere.cuisineTypes = {
        hasSome: dietaryList.map(d => d.toUpperCase()),
      };
    }

    // Fetch restaurants
    const [restaurants, totalRestaurants] = await Promise.all([
      prisma.restaurant.findMany({
        where: restaurantWhere,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          imageUrl: true,
          rating: true,
          reviewCount: true,
          cuisineTypes: true,
          estimatedPrepTime: true,
          deliveryFee: true,
          minimumOrderAmount: true,
        },
        orderBy: { rating: 'desc' },
        skip,
        take: limit,
      }),
      prisma.restaurant.count({ where: restaurantWhere }),
    ]);

    // Build menu item WHERE clause for price filters
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const menuItemWhere: any = {
      isAvailable: true,
      restaurant: { isActive: true, isApproved: true },
    };

    if (q) {
      menuItemWhere.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (minPrice !== undefined) {
      menuItemWhere.price = { ...menuItemWhere.price, gte: minPrice };
    }

    if (maxPrice !== undefined) {
      menuItemWhere.price = { ...menuItemWhere.price, lte: maxPrice };
    }

    // Fetch menu items (only if price filter or searching items)
    const menuItems = (minPrice !== undefined || maxPrice !== undefined || q) 
      ? await prisma.menuItem.findMany({
          where: menuItemWhere,
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            imageUrl: true,
            restaurant: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
          orderBy: { price: 'asc' },
          take: 10,
        })
      : [];

    return NextResponse.json({
      restaurants,
      menuItems,
      pagination: {
        page,
        limit,
        total: totalRestaurants,
        totalPages: Math.ceil(totalRestaurants / limit),
      },
      filters: {
        q,
        minPrice,
        maxPrice,
        priceLevel,
        rating,
        deliveryTime,
        cuisineType,
        dietary: dietaryList,
      },
    });

  } catch (error) {
    console.error('Search error:', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
