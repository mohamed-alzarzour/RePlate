// API Route: GET /api/restaurant/orders - Get restaurant orders (multi-restaurant scoped)
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requestedRestaurantId = request.nextUrl.searchParams.get('restaurantId') || undefined;

    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
        ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
      },
      select: { id: true },
    });

    if (!restaurant) {
      return NextResponse.json({ orders: [] });
    }

    const orders = await prisma.order.findMany({
      where: {
        restaurantId: restaurant.id,
        // Never surface unpaid Stripe card drafts to the live kitchen dashboard
        paymentStatus: { not: 'PROCESSING' },
      },
      include: {
        items: {
          include: {
            menuItem: {
              select: { name: true, price: true },
            },
          },
        },
        customer: {
          select: { name: true, phone: true },
        },
        courier: {
          select: { name: true, phone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    const transformedOrders = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      deliveryType: order.deliveryType,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      subtotal: order.subtotal,
      discount: order.discount,
      deliveryFee: order.deliveryFee,
      total: order.total,
      currency: order.currency || 'TRY',
      createdAt: order.createdAt.toISOString(),
      isRescueOrder: order.isRescueOrder,
      items: order.items.map((item) => ({
        id: item.id,
        name: item.menuItem?.name || item.name,
        quantity: item.quantity,
        price: item.unitPrice,
        specialInstructions: item.specialInstructions,
      })),
      customer: order.customer
        ? { name: order.customer.name, phone: order.customer.phone }
        : null,
      courier: order.courier
        ? { name: order.courier.name, phone: order.courier.phone }
        : null,
      deliveryAddress: order.deliveryAddress || null,
      deliveryInstructions: order.deliveryInstructions || null,
    }));

    return NextResponse.json({ orders: transformedOrders });
  } catch (error) {
    console.error('[RestaurantOrders GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}
