import 'server-only';
import { unstable_cache } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';

export const CACHE_TAGS = {
  HOMEPAGE: 'homepage',
  RESTAURANTS: 'restaurants',
  RESTAURANT_MENU: 'restaurant-menu',
  RESTAURANT: (slug: string) => `restaurant-${slug}`,
};

export const getHomepageData = unstable_cache(
  async () => {
    const now = new Date();
    const baseSelect = {
      id: true,
      name: true,
      slug: true,
      city: true,
      imageUrl: true,
      priceRange: true,
      rating: true,
      reviewCount: true,
      cuisineTypes: true,
      deliveryFee: true,
      minimumOrderAmount: true,
      estimatedPrepTime: true,
      deliveryRadius: true,
      isRescueActive: true,
      closedEarlyUntil: true,
      closedEarlyReason: true,
      autoOpenEnabled: true,
      manualOpenDate: true,
      timezone: true,
      operatingHours: true,
      nightlyRescueItems: {
        where: {
          status: 'ACTIVE' as const,
          listingEndTime: { gt: now },
        },
        select: { id: true, quantityAvailable: true, quantityClaimed: true },
      },
    };

    const [popularRestaurants, newRestaurants] = await Promise.all([
      prisma.restaurant.findMany({
        where: { isActive: true, isApproved: true },
        orderBy: [{ rating: 'desc' }, { reviewCount: 'desc' }],
        take: 4,
        select: baseSelect,
      }),
      prisma.restaurant.findMany({
        where: { isActive: true, isApproved: true },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: baseSelect,
      }),
    ]);

    return { popularRestaurants, newRestaurants };
  },
  ['homepage-data-v2'],
  {
    revalidate: 300, // 5 minutes (fresher rescue indicators)
    tags: [CACHE_TAGS.HOMEPAGE, CACHE_TAGS.RESTAURANTS],
  }
);

function groupMenuItemsByCategory<
  T extends {
    category: string;
  },
>(items: T[]) {
  const grouped: Record<string, T[]> = {};
  for (const item of items) {
    const cat = item.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  }
  return Object.entries(grouped).map(([name, groupItems]) => ({
    name,
    items: groupItems,
  }));
}

export const getRestaurantBySlug = unstable_cache(
  async (slug: string) => {
    const now = new Date();
    const restaurant = await prisma.restaurant.findFirst({
      where: {
        OR: [{ slug }, { id: slug }],
        isActive: true,
        isApproved: true,
      },
      include: {
        menuItems: {
          where: {
            isVisible: true,
            approvalStatus: 'APPROVED',
          },
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            imageUrl: true,
            category: true,
            isAvailable: true,
            isPopular: true,
            isFeatured: true,
            allergens: true,
            dietaryTags: true,
            calories: true,
            prepTime: true,
            maxDailyQuantity: true,
            soldCount: true,
            itemOptions: {
              include: {
                choices: true,
              },
            },
          },
          orderBy: [{ isPopular: 'desc' }, { isFeatured: 'desc' }],
        },
        reviews: {
          where: { isVisible: true },
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { name: true, avatar: true } },
            response: true,
          },
        },
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            listingEndTime: { gt: now },
          },
          include: {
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
        },
        offers: {
          where: {
            isActive: true,
            startDate: { lte: now },
            endDate: { gte: now },
          },
        },
        operatingHours: true,
      },
    });

    if (!restaurant) return null;

    const availableRescueItems = restaurant.nightlyRescueItems
      .filter((item) => item.quantityAvailable - item.quantityClaimed > 0)
      .map((item) => ({
        ...item,
        listingDate: item.listingDate.toISOString(),
        listingStartTime: item.listingStartTime.toISOString(),
        listingEndTime: item.listingEndTime.toISOString(),
        pickupWindowStart: item.pickupWindowStart.toISOString(),
        pickupWindowEnd: item.pickupWindowEnd.toISOString(),
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      }));
    const serializedOffers = restaurant.offers.map((offer) => ({
      ...offer,
      startDate: offer.startDate.toISOString(),
      endDate: offer.endDate.toISOString(),
      createdAt: offer.createdAt.toISOString(),
      updatedAt: offer.updatedAt.toISOString(),
    }));
    const serializedReviews = restaurant.reviews.map((review) => ({
      ...review,
      createdAt: review.createdAt.toISOString(),
      updatedAt: review.updatedAt.toISOString(),
      response: review.response
        ? {
            ...review.response,
            createdAt: review.response.createdAt.toISOString(),
            updatedAt: review.response.updatedAt.toISOString(),
          }
        : null,
    }));
    const categories = groupMenuItemsByCategory(restaurant.menuItems);

    return {
      ...restaurant,
      createdAt: restaurant.createdAt.toISOString(),
      updatedAt: restaurant.updatedAt.toISOString(),
      closedEarlyUntil: restaurant.closedEarlyUntil
        ? restaurant.closedEarlyUntil.toISOString()
        : null,
      offers: serializedOffers,
      reviews: serializedReviews,
      nightlyRescueItems: availableRescueItems,
      categories,
    };
  },
  ['restaurant-data-v3'],
  {
    revalidate: 120, // 2 minutes
    tags: [CACHE_TAGS.RESTAURANT_MENU, CACHE_TAGS.RESTAURANTS],
  }
);
