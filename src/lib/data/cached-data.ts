import { unstable_cache } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';

// Cache tags
export const CACHE_TAGS = {
  HOMEPAGE: 'homepage-data',
  RESTAURANT: (slug: string) => `restaurant-${slug}`,
  RESTAURANT_MENU: (slug: string) => `restaurant-menu-${slug}`,
};

// Cached Homepage Data
export const getHomepageData = unstable_cache(
  async () => {
    // Fetch popular restaurants (high rating + review count)
    const popularRestaurants = await prisma.restaurant.findMany({
      where: { isActive: true, isApproved: true, isVerified: true },
      orderBy: [
        { rating: 'desc' },
        { reviewCount: 'desc' },
      ],
      take: 4,
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        rating: true,
        reviewCount: true,
        cuisineTypes: true,
        deliveryFee: true,
        minimumOrderAmount: true,
        estimatedPrepTime: true,
        deliveryRadius: true,
        isRescueActive: true,
        operatingHours: true,
        nightlyRescueItems: {
          where: { 
            status: 'ACTIVE',
            quantityAvailable: { gt: 0 }
          },
          select: { id: true }
        }
      },
    });

    // Fetch new restaurants
    const newRestaurants = await prisma.restaurant.findMany({
      where: { isActive: true, isApproved: true, isVerified: true },
      orderBy: { createdAt: 'desc' },
      take: 4,
      select: {
        id: true,
        name: true,
        slug: true,
        imageUrl: true,
        rating: true,
        reviewCount: true,
        cuisineTypes: true,
        deliveryFee: true,
        minimumOrderAmount: true,
        estimatedPrepTime: true,
        isRescueActive: true,
        operatingHours: true,
        nightlyRescueItems: {
          where: { 
            status: 'ACTIVE',
            quantityAvailable: { gt: 0 }
          },
          select: { id: true }
        }
      },
    });

    return { popularRestaurants, newRestaurants };
  },
  ['homepage-data'],
  {
    revalidate: 3600, // 1 hour
    tags: [CACHE_TAGS.HOMEPAGE],
  }
);

// Helper: Group menu items by their category string field
function groupMenuItemsByCategory(items: Array<{
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string | null;
  category: string;
  isAvailable: boolean;
  isPopular: boolean;
  isFeatured: boolean;
  allergens: string[];
  dietaryTags: string[];
  calories: number | null;
}>) {
  const grouped: Record<string, typeof items> = {};
  for (const item of items) {
    const cat = item.category || 'Other';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(item);
  }
  return Object.entries(grouped).map(([name, items]) => ({
    name,
    items,
  }));
}

// Cached Restaurant Data (by slug or ID)
export const getRestaurantBySlug = unstable_cache(
  async (slug: string) => {
    const restaurant = await prisma.restaurant.findFirst({
      where: { 
        OR: [
          { slug: slug },
          { id: slug }
        ],
        isActive: true 
      },
      include: {
        menuItems: {
          where: { isAvailable: true, isVisible: true },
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
          },
          orderBy: { isFeatured: 'desc' },
        },
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            user: {
              select: { name: true, avatar: true },
            },
          },
        },
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            quantityAvailable: { gt: 0 },
          },
          include: {
            menuItem: {
              select: {
                name: true,
                description: true,
                price: true,
                imageUrl: true,
              },
            },
          },
        },
        operatingHours: true,
      },
    });

    if (!restaurant) return null;

    // Group menu items by category string for the UI
    const categories = groupMenuItemsByCategory(restaurant.menuItems);

    return {
      ...restaurant,
      categories,
    };
  },
  ['restaurant-data'],
  {
    revalidate: 600, // 10 minutes
    tags: ['restaurant-menu'],
  }
);
