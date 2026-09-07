import { notFound } from 'next/navigation';
import { RestaurantPageClient } from './RestaurantPageClient';
import { getRestaurantBySlug } from '@/lib/data/cached-data';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const restaurant = await getRestaurantBySlug(id);
  
  return {
    title: restaurant ? `${restaurant.name} - RePlate` : 'Restaurant Not Found - RePlate',
    description: restaurant?.description || 'Restaurant not found',
  };
}

export default async function RestaurantPage({ params }: PageProps) {
  const { id } = await params;
  
  const restaurantData = await getRestaurantBySlug(id);

  if (!restaurantData) {
    notFound();
  }

  // Map DB data to Client Component props
  const restaurant = {
    id: restaurantData.id,
    name: restaurantData.name,
    slug: restaurantData.slug,
    description: restaurantData.description,
    imageUrl: restaurantData.imageUrl || '',
    bannerUrl: restaurantData.bannerUrl || '',
    rating: restaurantData.rating,
    reviewCount: restaurantData.reviewCount,
    cuisineTypes: restaurantData.cuisineTypes, 
    phone: restaurantData.phone || '',
    isRescueActive: restaurantData.isRescueActive,
    deliveryTimeMin: restaurantData.estimatedPrepTime,
    deliveryTimeMax: restaurantData.estimatedPrepTime + 15,
    deliveryFee: restaurantData.deliveryFee,
    minimumOrder: restaurantData.minimumOrderAmount,
    menuItems: restaurantData.categories.flatMap(cat => 
      cat.items.map(item => ({
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl || '',
        category: cat.name,
        isAvailable: item.isAvailable,
      }))
    ),
    rescueItems: restaurantData.nightlyRescueItems.map(item => ({
      id: item.id,
      name: item.menuItem.name,
      description: item.menuItem.description,
      originalPrice: item.originalPrice,
      discountedPrice: item.rescuePrice,
      imageUrl: item.menuItem.imageUrl || '',
      quantity: item.quantityAvailable - item.quantityClaimed,
      expiresAt: item.listingEndTime,
    })),
  };

  return <RestaurantPageClient restaurant={restaurant as any} />;
}
