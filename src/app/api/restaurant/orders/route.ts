// API Route: GET /api/restaurant/orders - Get restaurant orders
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

// GET - Get all orders for the restaurant
export async function GET() {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Find restaurant owned by this user
    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
    });

    if (!restaurant) {
      // Return empty orders if no restaurant yet
      return NextResponse.json({ orders: [] });
    }

    // Fetch orders for this restaurant
    const orders = await prisma.order.findMany({
      where: { restaurantId: restaurant.id },
      include: {
        items: {
          include: {
            menuItem: {
              select: {
                name: true,
                price: true,
              },
            },
          },
        },
        customer: {
          select: {
            name: true,
            phone: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100, // Limit to last 100 orders
    });

    // Transform orders
    const transformedOrders = orders.map(order => ({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      total: order.total,
      createdAt: order.createdAt.toISOString(),
      isRescueOrder: order.isRescueOrder,
      items: order.items.map(item => ({
        id: item.id,
        name: item.menuItem?.name || item.name,
        quantity: item.quantity,
        price: item.unitPrice,
        specialInstructions: item.specialInstructions,
      })),
      customer: order.customer ? {
        name: order.customer.name,
        phone: order.customer.phone,
      } : null,
      deliveryAddress: order.deliveryAddress || null,
    }));

    return NextResponse.json({ orders: transformedOrders });
  } catch (error) {
    console.error('Fetch orders error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch orders' },
      { status: 500 }
    );
  }
}
