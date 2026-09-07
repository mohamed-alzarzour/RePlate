import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const orders = await prisma.order.findMany({
      where: { customerId: session.user.id },
      include: {
        restaurant: {
          select: { name: true, slug: true }
        },
        items: true
      },
      orderBy: { createdAt: 'desc' }
    });

    const formattedOrders = orders.map(order => ({
      id: order.orderNumber,
      restaurantName: order.restaurant.name,
      restaurantSlug: order.restaurant.slug,
      items: order.items.map(item => ({
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.unitPrice,
        isRescue: !!item.nightlyRescueItemId
      })),
      total: order.total,
      status: order.status.toLowerCase(),
      date: order.createdAt,
      isRescueOrder: order.isRescueOrder
    }));

    return NextResponse.json({ success: true, orders: formattedOrders });

  } catch (error) {
    console.error('Fetch orders error:', error);
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}
