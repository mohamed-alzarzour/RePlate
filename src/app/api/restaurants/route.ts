import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const restaurants = await prisma.restaurant.findMany({
      where: { 
        isActive: true,
        isVerified: true,
        isApproved: true
      },
      include: {
        nightlyRescueItems: {
          where: { 
            status: 'ACTIVE',
            quantityAvailable: { gt: 0 }
          },
          select: { id: true }
        },
        operatingHours: true,
      },
      orderBy: { rating: 'desc' }
    });

    const now = new Date();
    const dayName = now.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
    const currentTime = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    const formattedRestaurants = restaurants.map(r => {
      // Logic for isOpen
      const todayHours = r.operatingHours.find((h: { dayOfWeek: string }) => h.dayOfWeek === dayName);
      const isOpen = todayHours 
        ? !todayHours.isClosed && currentTime >= todayHours.openTime && currentTime <= todayHours.closeTime
        : true;

      // Logic for hasRescueDeals
      const hasRescueDeals = r.isRescueActive || r.nightlyRescueItems.length > 0;

      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        description: r.description,
        imageUrl: r.imageUrl || '/images/placeholder-restaurant.svg',
        rating: r.rating,
        reviewCount: r.reviewCount,
        deliveryTimeMin: r.estimatedPrepTime || 30,
        deliveryTimeMax: (r.estimatedPrepTime || 30) + 15,
        deliveryFee: r.deliveryFee || 0,
        minimumOrder: r.minimumOrderAmount || 0,
        cuisineTypes: r.cuisineTypes as string[], // CuisineType enum array
        priceLevel: 2,
        distance: undefined,
        isOpen,
        hasRescueDeals
      };
    });

    return NextResponse.json({ success: true, restaurants: formattedRestaurants });

  } catch (error) {
    console.error('Fetch restaurants error:', error);
    return NextResponse.json({ error: 'Failed to fetch restaurants' }, { status: 500 });
  }
}
