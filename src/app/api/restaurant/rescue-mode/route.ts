// Rescue Mode Toggle API
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { isRescueActive } = body;

    if (typeof isRescueActive !== 'boolean') {
      return NextResponse.json({ error: 'isRescueActive must be a boolean' }, { status: 400 });
    }

    // Find restaurant owned by this user
    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    // Update rescue mode status
    const updatedRestaurant = await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: { isRescueActive },
      select: {
        id: true,
        name: true,
        isRescueActive: true,
      },
    });

    // Create notification when rescue mode is activated
    if (isRescueActive) {
      await prisma.notification.create({
        data: {
          userId: session.user.id,
          type: 'RESCUE_AVAILABLE',
          title: '🔥 Rescue Mode Activated!',
          message: `${updatedRestaurant.name} is now in rescue mode. Start adding rescue items!`,
          data: { restaurantId: restaurant.id },
        },
      });
    }

    return NextResponse.json({ 
      success: true,
      isRescueActive: updatedRestaurant.isRescueActive,
      message: isRescueActive ? 'Rescue mode activated!' : 'Rescue mode deactivated'
    });

  } catch (error) {
    console.error('Toggle rescue mode error:', error);
    return NextResponse.json({ error: 'Failed to toggle rescue mode' }, { status: 500 });
  }
}
