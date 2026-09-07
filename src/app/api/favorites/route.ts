// Favorites API - CRUD for user's favorite restaurants
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

// GET - Fetch user's favorites
export async function GET() {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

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
            cuisineTypes: true,
            estimatedPrepTime: true,
            deliveryFee: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      favorites: favorites.map(f => ({
        favoriteId: f.id,
        createdAt: f.createdAt,
        ...f.restaurant,
      })),
    });

  } catch (error) {
    console.error('Fetch favorites error:', error);
    return NextResponse.json({ error: 'Failed to fetch favorites' }, { status: 500 });
  }
}

// POST - Add to favorites
const addFavoriteSchema = z.object({
  restaurantId: z.string().min(1),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = addFavoriteSchema.safeParse(body);
    
    if (!validated.success) {
      return NextResponse.json({ error: 'Invalid restaurant ID' }, { status: 400 });
    }

    const { restaurantId } = validated.data;

    // Check if restaurant exists
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    // Check if already favorited
    const existing = await prisma.favorite.findUnique({
      where: {
        userId_restaurantId: {
          userId: session.user.id,
          restaurantId,
        },
      },
    });

    if (existing) {
      return NextResponse.json({ 
        message: 'Already in favorites',
        favoriteId: existing.id,
      });
    }

    // Create favorite
    const favorite = await prisma.favorite.create({
      data: {
        userId: session.user.id,
        restaurantId,
      },
    });

    return NextResponse.json({
      success: true,
      favoriteId: favorite.id,
      message: 'Added to favorites',
    });

  } catch (error) {
    console.error('Add favorite error:', error);
    return NextResponse.json({ error: 'Failed to add favorite' }, { status: 500 });
  }
}

// DELETE - Remove from favorites
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId');

    if (!restaurantId) {
      return NextResponse.json({ error: 'Restaurant ID required' }, { status: 400 });
    }

    // Delete favorite
    await prisma.favorite.deleteMany({
      where: {
        userId: session.user.id,
        restaurantId,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Removed from favorites',
    });

  } catch (error) {
    console.error('Remove favorite error:', error);
    return NextResponse.json({ error: 'Failed to remove favorite' }, { status: 500 });
  }
}
