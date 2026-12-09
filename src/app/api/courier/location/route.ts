// API Route: POST /api/courier/location - Stream live courier GPS & availability
import { NextRequest, NextResponse } from 'next/server';
import { VehicleType } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent } from '@/lib/services/order-status';

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  isAvailable: z.boolean().optional(),
  vehicleType: z.nativeEnum(VehicleType).optional(),
  city: z.string().trim().max(80).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = locationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid coordinates or payload' },
        { status: 400 }
      );
    }

    const { latitude, longitude, isAvailable, vehicleType, city } = parsed.data;
    const now = new Date();
    const cleanCity = city !== undefined ? (city && city.length > 0 ? city : null) : undefined;

    const profile = await prisma.courierProfile.upsert({
      where: { userId: session.user.id },
      update: {
        ...(latitude !== undefined && { currentLatitude: latitude }),
        ...(longitude !== undefined && { currentLongitude: longitude }),
        ...(latitude !== undefined && longitude !== undefined && { lastLocationAt: now }),
        ...(isAvailable !== undefined && { isAvailable }),
        ...(vehicleType !== undefined && { vehicleType }),
        ...(cleanCity !== undefined && { city: cleanCity }),
      },
      create: {
        userId: session.user.id,
        city: cleanCity ?? null,
        currentLatitude: latitude ?? null,
        currentLongitude: longitude ?? null,
        lastLocationAt: latitude !== undefined && longitude !== undefined ? now : null,
        isAvailable: isAvailable ?? true,
        vehicleType: vehicleType ?? 'MOTORCYCLE',
      },
    });

    // Broadcast live GPS coordinate to all active orders assigned to this courier
    if (latitude !== undefined && longitude !== undefined) {
      const activeOrders = await prisma.order.findMany({
        where: {
          courierId: session.user.id,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
        select: { id: true, restaurantId: true },
      });

      const ts = now.toISOString();
      for (const order of activeOrders) {
        emitOrderEvent({
          type: 'courier_location',
          orderId: order.id,
          restaurantId: order.restaurantId,
          latitude,
          longitude,
          timestamp: ts,
        });
      }
    }

    return NextResponse.json({ success: true, profile });
  } catch (error) {
    console.error('[Courier Location POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update courier location' }, { status: 500 });
  }
}
