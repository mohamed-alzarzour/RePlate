// API Route: Get public approved restaurant by ID or slug
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const now = new Date();

    const restaurant = await prisma.restaurant.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
        isActive: true,
        isApproved: true,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        address: true,
        city: true,
        state: true,
        zipCode: true,
        country: true,
        latitude: true,
        longitude: true,
        cuisineTypes: true,
        phone: true,
        website: true,
        priceRange: true,
        paymentMethods: true,
        amenities: true,
        imageUrl: true,
        bannerUrl: true,
        coverImage: true,
        themeColor: true,
        rating: true,
        reviewCount: true,
        sustainabilityScore: true,
        isRescueActive: true,
        closedEarlyUntil: true,
        closedEarlyReason: true,
        autoOpenEnabled: true,
        manualOpenDate: true,
        timezone: true,
        minimumOrderAmount: true,
        deliveryFee: true,
        estimatedPrepTime: true,
        deliveryRadius: true,
        menuItems: {
          where: {
            isAvailable: true,
            isVisible: true,
            approvalStatus: 'APPROVED',
          },
          include: {
            itemOptions: {
              include: { choices: true },
            },
          },
          orderBy: [{ isPopular: 'desc' }, { category: 'asc' }],
        },
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            listingEndTime: { gt: now },
          },
          include: {
            menuItem: {
              select: { id: true, name: true, description: true, price: true, imageUrl: true },
            },
          },
        },
        offers: {
          where: {
            isActive: true,
            startDate: { lte: now },
            endDate: { gte: now },
          },
        },
        operatingHours: true,
        owner: { select: { name: true } },
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const availableRescueItems = restaurant.nightlyRescueItems.filter(
      (item) => item.quantityAvailable - item.quantityClaimed > 0
    );

    return NextResponse.json({
      restaurant: {
        ...restaurant,
        nightlyRescueItems: availableRescueItems,
      },
    });
  } catch (error) {
    console.error('[RestaurantById GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch restaurant' }, { status: 500 });
  }
}
