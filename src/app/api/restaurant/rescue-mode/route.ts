// Rescue Mode Toggle API (multi-restaurant scoped)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { isRescueActive, restaurantId } = body as {
      isRescueActive?: unknown;
      restaurantId?: string;
    };

    if (typeof isRescueActive !== 'boolean') {
      return NextResponse.json({ error: 'isRescueActive must be a boolean' }, { status: 400 });
    }

    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
        ...(restaurantId ? { id: restaurantId } : {}),
      },
      select: { id: true, name: true, city: true },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        restaurant.city,
        'toggle restaurant rescue mode'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    }

    const updatedRestaurant = await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: { isRescueActive },
      select: {
        id: true,
        name: true,
        isRescueActive: true,
      },
    });

    if (isRescueActive) {
      await prisma.notification
        .create({
          data: {
            userId: session.user.id,
            type: 'RESCUE_AVAILABLE',
            title: 'Rescue Mode Activated!',
            message: `${updatedRestaurant.name} is now in Nightly Rescue mode. Configure your surplus items!`,
            data: { restaurantId: restaurant.id, url: '/restaurant/dashboard?tab=menu' },
          },
        })
        .catch(() => {});
    }

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_RESCUE_MODE_TOGGLED',
        summary: isRescueActive
          ? `Activated Nightly Rescue mode for "${restaurant.name}"`
          : `Deactivated Nightly Rescue mode for "${restaurant.name}"`,
        restaurantId: restaurant.id,
        city: restaurant.city,
        metadata: { isRescueActive },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      success: true,
      isRescueActive: updatedRestaurant.isRescueActive,
      message: isRescueActive ? 'Rescue mode activated!' : 'Rescue mode deactivated',
    });
  } catch (error) {
    console.error('[RescueMode PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to toggle rescue mode' }, { status: 500 });
  }
}
