// API Route: POST /api/courier/location - Stream live courier GPS & availability
import { NextRequest, NextResponse } from 'next/server';
import { VehicleType } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { emitOrderEvent } from '@/lib/services/order-status';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  isAvailable: z.boolean().optional(),
  vehicleType: z.nativeEnum(VehicleType).optional(),
  licensePlate: z
    .string()
    .trim()
    .max(32)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : v === null || v === '' ? null : undefined)),
  city: z.string().trim().max(80).optional().nullable(),
  manualLocationUpdate: z.boolean().optional(),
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

    const {
      latitude,
      longitude,
      isAvailable,
      vehicleType,
      licensePlate,
      city,
      manualLocationUpdate,
    } = parsed.data;
    const now = new Date();

    // Couriers CANNOT unilaterally change their approved operating city — requires Admin approval via /api/courier/requests!
    let cleanCity: string | undefined;
    if (city !== undefined) {
      const trimmed = (city || '').trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: 'Operating city cannot be empty. Submit a City Change Request in Settings for admin approval.' },
          { status: 400 }
        );
      }
      const existingProfile = await prisma.courierProfile.findUnique({
        where: { userId: session.user.id },
        select: { city: true },
      });
      if (
        session.user.role === 'COURIER' &&
        existingProfile?.city &&
        existingProfile.city.trim().toLowerCase() !== trimmed.toLowerCase()
      ) {
        return NextResponse.json(
          {
            error:
              'Operating city is locked. Submit an Area / City Change Request inside Courier Settings for admin approval.',
          },
          { status: 403 }
        );
      }
      if (existingProfile?.city && existingProfile.city.trim().toLowerCase() !== trimmed.toLowerCase()) {
        const activeCount = await prisma.order.count({
          where: {
            courierId: session.user.id,
            status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
          },
        });
        if (activeCount > 0) {
          return NextResponse.json(
            {
              error:
                'Finish or release your active deliveries before switching your operating city.',
            },
            { status: 409 }
          );
        }
      }
      cleanCity = trimmed;
    }

    const profile = await prisma.courierProfile.upsert({
      where: { userId: session.user.id },
      update: {
        ...(latitude !== undefined && { currentLatitude: latitude }),
        ...(longitude !== undefined && { currentLongitude: longitude }),
        ...(latitude !== undefined && longitude !== undefined && { lastLocationAt: now }),
        ...(isAvailable !== undefined && { isAvailable }),
        ...(vehicleType !== undefined && { vehicleType }),
        ...(licensePlate !== undefined && { licensePlate }),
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
        licensePlate: licensePlate ?? null,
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

    if (
      session.user.role === 'COURIER' &&
      (isAvailable !== undefined ||
        cleanCity !== undefined ||
        vehicleType !== undefined ||
        licensePlate !== undefined ||
        (manualLocationUpdate && latitude !== undefined && longitude !== undefined))
    ) {
      const parts: string[] = [];
      if (isAvailable !== undefined) parts.push(isAvailable ? 'went Online' : 'went Offline');
      if (cleanCity !== undefined) parts.push(`set operating city to ${cleanCity}`);
      if (vehicleType !== undefined) parts.push(`set vehicle to ${vehicleType}`);
      if (licensePlate !== undefined) {
        parts.push(licensePlate ? `updated plate to ${licensePlate}` : 'cleared license plate');
      }
      if (manualLocationUpdate && latitude !== undefined && longitude !== undefined) {
        parts.push(`updated GPS position to ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
      }
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'COURIER',
        action:
          manualLocationUpdate &&
          isAvailable === undefined &&
          vehicleType === undefined &&
          licensePlate === undefined
            ? 'COURIER_LOCATION_UPDATED'
            : 'COURIER_STATUS_UPDATED',
        summary: `Courier ${parts.join(', ')}`,
        city: cleanCity ?? profile.city ?? null,
        metadata: {
          isAvailable,
          city: cleanCity ?? profile.city ?? null,
          vehicleType,
          licensePlate,
          ...(manualLocationUpdate ? { latitude, longitude } : {}),
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, profile });
  } catch (error) {
    console.error('[Courier Location POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update courier location' }, { status: 500 });
  }
}
