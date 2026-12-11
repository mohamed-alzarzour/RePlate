import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RestaurantPageClient, type RestaurantPageData } from './RestaurantPageClient';
import { getRestaurantBySlug } from '@/lib/data/cached-data';
import { isRestaurantClosedEarly, isRestaurantOpenNow } from '@/lib/search-params';
import { buildRestaurantJsonLd, serializeJsonLd } from '@/lib/seo';
import { toIsoString } from '@/lib/utils';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const restaurant = await getRestaurantBySlug(id);

  if (!restaurant) {
    return {
      title: 'Restaurant Not Found',
      description: 'Discover local restaurants and nightly food rescue on RePlate.',
    };
  }

  const description =
    restaurant.description ||
    `Order from ${restaurant.name} in ${restaurant.city} or rescue tonight's surplus meals on RePlate.`;
  const ogImage = restaurant.coverImage || restaurant.imageUrl || undefined;

  return {
    title: `${restaurant.name} (${restaurant.city})`,
    description,
    openGraph: {
      title: `${restaurant.name} — RePlate`,
      description,
      type: 'website',
      ...(ogImage ? { images: [{ url: ogImage, alt: restaurant.name }] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: `${restaurant.name} — RePlate`,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function RestaurantPage({ params }: PageProps) {
  const { id } = await params;
  const restaurantData = await getRestaurantBySlug(id);

  if (!restaurantData) {
    notFound();
  }

  const now = new Date();
  const rescueHoursEntry = restaurantData.operatingHours.find(
    (h) => h.rescueStartTime && h.rescueEndTime
  );
  const fullStreet = [restaurantData.address, restaurantData.buildingNo]
    .filter(Boolean)
    .join(' No: ');

  const restaurant: RestaurantPageData = {
    id: restaurantData.id,
    name: restaurantData.name,
    slug: restaurantData.slug,
    description: restaurantData.description || '',
    imageUrl: restaurantData.imageUrl || '/images/placeholder-restaurant.svg',
    bannerUrl: restaurantData.bannerUrl || restaurantData.imageUrl || '/images/placeholder-restaurant.svg',
    coverImage: restaurantData.coverImage || undefined,
    themeColor: restaurantData.themeColor || '#16A34A',
    rating: restaurantData.rating,
    reviewCount: restaurantData.reviewCount,
    cuisineTypes: restaurantData.cuisineTypes as string[],
    phone: restaurantData.phone || '',
    street: fullStreet,
    city: restaurantData.city,
    state: restaurantData.state,
    zipCode: restaurantData.zipCode,
    latitude: restaurantData.latitude,
    longitude: restaurantData.longitude,
    deliveryRadius: restaurantData.deliveryRadius,
    paymentMethods: restaurantData.paymentMethods,
    amenities: restaurantData.amenities,
    rescueStartTime:
      rescueHoursEntry?.rescueStartTime || (restaurantData.acceptsRescue ? '21:00' : null),
    rescueEndTime:
      rescueHoursEntry?.rescueEndTime || (restaurantData.acceptsRescue ? '02:00' : null),
    isOpen: isRestaurantOpenNow(
      restaurantData.operatingHours,
      now,
      restaurantData.closedEarlyUntil,
      restaurantData.timezone || 'Europe/Istanbul',
      {
        autoOpenEnabled: restaurantData.autoOpenEnabled,
        manualOpenDate: restaurantData.manualOpenDate,
      }
    ),
    isClosedEarly: isRestaurantClosedEarly(restaurantData.closedEarlyUntil, now),
    closedEarlyUntil: restaurantData.closedEarlyUntil
      ? toIsoString(restaurantData.closedEarlyUntil)
      : null,
    closedEarlyReason: restaurantData.closedEarlyReason ?? null,
    isRescueActive: restaurantData.isRescueActive,
    deliveryTimeMin: restaurantData.estimatedPrepTime,
    deliveryTimeMax: restaurantData.estimatedPrepTime + 15,
    deliveryFee: restaurantData.deliveryFee,
    minimumOrder: restaurantData.minimumOrderAmount,
    operatingHours: restaurantData.operatingHours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      openTime: h.openTime,
      closeTime: h.closeTime,
      isClosed: h.isClosed,
    })),
    offers: restaurantData.offers.map((o) => ({
      id: o.id,
      title: o.title,
      description: o.description,
      discountPercentage: o.discountPercentage,
      menuItemId: o.menuItemId,
      endDate: toIsoString(o.endDate),
    })),
    menuItems: restaurantData.categories.flatMap((cat) =>
      cat.items.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        imageUrl: item.imageUrl || '/images/placeholder-food.svg',
        category: cat.name,
        isAvailable: item.isAvailable,
        isPopular: item.isPopular,
        allergens: item.allergens,
        dietaryTags: item.dietaryTags as string[],
        calories: item.calories,
        prepTime: item.prepTime,
        maxDailyQuantity: item.maxDailyQuantity,
        soldCount: item.soldCount,
        itemOptions: item.itemOptions.map((opt) => ({
          id: opt.id,
          name: opt.name,
          isRequired: opt.isRequired,
          minSelect: opt.minSelect,
          maxSelect: opt.maxSelect,
          choices: opt.choices.map((ch) => ({
            id: ch.id,
            name: ch.name,
            priceAdd: ch.priceAdd,
          })),
        })),
      }))
    ),
    rescueItems: restaurantData.nightlyRescueItems.map((item) => ({
      id: item.id,
      menuItemId: item.menuItem.id,
      name: item.menuItem.name,
      description: item.menuItem.description,
      originalPrice: item.originalPrice,
      discountedPrice: item.rescuePrice,
      imageUrl: item.menuItem.imageUrl || '/images/placeholder-food.svg',
      quantity: Math.max(0, item.quantityAvailable - item.quantityClaimed),
      expiresAt: toIsoString(item.listingEndTime),
    })),
  };

  const jsonLd = buildRestaurantJsonLd({
    name: restaurant.name,
    slug: restaurant.slug,
    description: restaurant.description,
    imageUrl: restaurant.coverImage || restaurant.imageUrl,
    phone: restaurant.phone,
    street: restaurant.street,
    city: restaurantData.city,
    state: restaurant.state,
    zipCode: restaurant.zipCode,
    country: restaurantData.country,
    latitude: restaurant.latitude,
    longitude: restaurant.longitude,
    cuisineTypes: restaurant.cuisineTypes,
    priceRange: restaurantData.priceRange,
    rating: restaurant.rating,
    reviewCount: restaurant.reviewCount,
    operatingHours: restaurant.operatingHours,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <RestaurantPageClient restaurant={restaurant} />
    </>
  );
}
