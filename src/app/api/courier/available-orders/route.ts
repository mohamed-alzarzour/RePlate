// API Route: GET /api/courier/available-orders
// Returns courier profile, active assigned deliveries, available delivery pickups, and completed count.
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { calculateDistanceKm } from '@/lib/search-params';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden — Courier role required' }, { status: 403 });
    }

    const [profile, availableOrders, myActiveOrders, completedToday] = await Promise.all([
      prisma.courierProfile.upsert({
        where: { userId: session.user.id },
        update: {},
        create: { userId: session.user.id, vehicleType: 'MOTORCYCLE', isAvailable: true },
      }),
      prisma.order.findMany({
        where: {
          deliveryType: 'DELIVERY',
          courierId: null,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              latitude: true,
              longitude: true,
              phone: true,
            },
          },
          items: { select: { id: true, name: true, quantity: true } },
        },
        orderBy: [{ status: 'desc' }, { createdAt: 'asc' }],
        take: 30,
      }),
      prisma.order.findMany({
        where: {
          courierId: session.user.id,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
        include: {
          restaurant: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              latitude: true,
              longitude: true,
              phone: true,
            },
          },
          customer: { select: { name: true, phone: true } },
          items: { select: { id: true, name: true, quantity: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.order.count({
        where: {
          courierId: session.user.id,
          status: 'DELIVERED',
          actualDeliveryTime: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        },
      }),
    ]);

    const formatOrder = (o: (typeof availableOrders)[number]) => {
      const distanceKm =
        o.deliveryLatitude && o.deliveryLongitude
          ? calculateDistanceKm(
              o.restaurant.latitude,
              o.restaurant.longitude,
              o.deliveryLatitude,
              o.deliveryLongitude
            )
          : null;

      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        total: o.total,
        tip: o.tip,
        deliveryFee: o.deliveryFee,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        deliveryAddress: o.deliveryAddress,
        deliveryApartment: o.deliveryApartment,
        deliveryCity: o.deliveryCity,
        deliveryLatitude: o.deliveryLatitude,
        deliveryLongitude: o.deliveryLongitude,
        deliveryInstructions: o.deliveryInstructions,
        distanceKm,
        createdAt: o.createdAt.toISOString(),
        restaurant: o.restaurant,
        itemCount: o.items.reduce((sum, i) => sum + i.quantity, 0),
        items: o.items,
      };
    };

    return NextResponse.json({
      success: true,
      profile,
      completedToday,
      availableOrders: availableOrders.map(formatOrder),
      activeOrders: myActiveOrders.map((o) => ({
        ...formatOrder(o),
        customerName: o.customer.name,
        customerPhone: o.customer.phone,
      })),
    });
  } catch (error) {
    console.error('[Courier Available GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch courier orders' }, { status: 500 });
  }
}
