// API Route: GET /api/courier/available-orders
// Returns courier profile, active assigned deliveries, city-scoped available pickups, and completed count.
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { calculateDistanceKm } from '@/lib/search-params';
import { areCitiesMatching } from '@/lib/city-match';

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden — Courier role required' }, { status: 403 });
    }

    const isAdmin = session.user.role === 'ADMIN';

    const profile = await prisma.courierProfile.upsert({
      where: { userId: session.user.id },
      update: {},
      create: { userId: session.user.id, vehicleType: 'MOTORCYCLE', isAvailable: true },
    });

    const courierCity = profile.city?.trim() || '';
    const canViewAvailable = isAdmin || (Boolean(courierCity) && profile.isAvailable);

    const [rawAvailableOrders, myActiveOrders, completedToday] = await Promise.all([
      canViewAvailable
        ? prisma.order.findMany({
            where: {
              deliveryType: 'DELIVERY',
              courierId: null,
              paymentStatus: { not: 'PROCESSING' },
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
            take: 100,
          })
        : Promise.resolve([]),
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

    // Strict city isolation for couriers (admins can view all cities)
    const availableOrders = isAdmin
      ? rawAvailableOrders.slice(0, 30)
      : rawAvailableOrders
          .filter((o) => {
            const targetCity = o.restaurant?.city || o.deliveryCity;
            return Boolean(targetCity) && areCitiesMatching(targetCity, courierCity);
          })
          .slice(0, 30);

    const formatOrder = (o: (typeof rawAvailableOrders)[number]) => {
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
        currency: o.currency || 'TRY',
        tip: o.tip,
        deliveryFee: o.deliveryFee,
        isRescueOrder: Boolean(o.isRescueOrder),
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
      requiresCitySetup: !isAdmin && !courierCity,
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
