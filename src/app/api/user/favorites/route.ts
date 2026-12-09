import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const favorites = await prisma.favorite.findMany({
      where: { userId: session.user.id },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
            imageUrl: true,
            rating: true,
            reviewCount: true,
            estimatedPrepTime: true,
            deliveryFee: true,
            cuisineTypes: true,
            isRescueActive: true,
            operatingHours: true,
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formattedFavorites = favorites.map(fav => ({
      id: fav.restaurantId, // Use restaurantID for compatibility/uniqueness
      name: fav.restaurant.name,
      slug: fav.restaurant.slug,
      description: fav.restaurant.description,
      imageUrl: fav.restaurant.imageUrl || '/images/placeholder-restaurant.svg',
      rating: fav.restaurant.rating,
      reviewCount: fav.restaurant.reviewCount,
      deliveryTimeMin: 20, // Mock
      deliveryTimeMax: 40, // Mock
      deliveryFee: fav.restaurant.deliveryFee,
      cuisineTypes: fav.restaurant.cuisineTypes,
      priceLevel: 2, // Mock
      distance: 0, // Mock
      isOpen: true, // Need check logic
      hasRescueDeals: fav.restaurant.isRescueActive,
      addedAt: fav.createdAt
    }));

    return NextResponse.json({ success: true, favorites: formattedFavorites });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { restaurantId } = await request.json();
    if (!restaurantId) return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });

    const favorite = await prisma.favorite.create({
      data: {
        userId: session.user.id,
        restaurantId,
      },
    });

    return NextResponse.json({ success: true, favorite });
  } catch (error) {
    // If it's a unique constraint violation, it means it's already favored
    return NextResponse.json({ error: 'Failed to add favorite' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId');

    if (!restaurantId) return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });

    await prisma.favorite.deleteMany({
      where: {
        userId: session.user.id,
        restaurantId: restaurantId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to remove favorite' }, { status: 500 });
  }
}
