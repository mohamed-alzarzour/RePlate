// Order Detail API - Get order by ID for tracking
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

interface RouteParams {
  params: Promise<{ orderId: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { orderId } = await params;
    const session = await auth();

    if (!orderId) {
      return NextResponse.json({ error: 'Order ID required' }, { status: 400 });
    }

    // Fetch order with related data
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            address: true,
            latitude: true,
            longitude: true,
            phone: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Authorization: User can only view their own orders (unless admin)
    if (session?.user?.role !== 'ADMIN') {
      if (order.customerId !== session?.user?.id) {
        // Allow access if it's a restaurant owner viewing their restaurant's order
        const restaurant = await prisma.restaurant.findFirst({
          where: { id: order.restaurantId, ownerId: session?.user?.id },
        });
        
        if (!restaurant) {
          return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }
      }
    }

    // Return order with tracking info
    return NextResponse.json({
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod,
        
        // Financial
        subtotal: order.subtotal,
        deliveryFee: order.deliveryFee,
        serviceFee: order.serviceFee,
        tax: order.tax,
        total: order.total,
        currency: order.currency,
        
        // Delivery
        deliveryType: order.deliveryType,
        deliveryAddress: order.deliveryAddress,
        deliveryLatitude: order.deliveryLatitude,
        deliveryLongitude: order.deliveryLongitude,
        deliveryInstructions: order.deliveryInstructions,
        
        // Timing
        estimatedPrepTime: order.estimatedPrepTime,
        estimatedDeliveryTime: order.estimatedDeliveryTime,
        actualPickupTime: order.actualPickupTime,
        actualDeliveryTime: order.actualDeliveryTime,
        
        // Flags
        isRescueOrder: order.isRescueOrder,
        
        // Timestamps
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        
        // Relations
        restaurant: order.restaurant,
        customer: order.customer,
        items: order.items,
        statusHistory: order.statusHistory,
      },
    });

  } catch (error) {
    console.error('Get order error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch order' },
      { status: 500 }
    );
  }
}

// Update order status (for restaurant/courier)
import { z } from 'zod';
import { OrderStatus } from '@prisma/client';

const updateOrderSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  note: z.string().optional(),
});

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { orderId } = await params;
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    
    // Validate with Zod
    const validation = updateOrderSchema.safeParse(body);
    
    if (!validation.success) {
      return NextResponse.json({ 
        error: 'Invalid input',
        details: validation.error.flatten().fieldErrors,
      }, { status: 400 });
    }

    const { status, note } = validation.data;

    // Verify order exists
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { restaurant: true },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    // Authorization check
    const isAdmin = session.user.role === 'ADMIN';
    const isRestaurantOwner = order.restaurant.ownerId === session.user.id;

    if (!isAdmin && !isRestaurantOwner) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Update order status
    const updatedOrder = await prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        // Set timing fields based on status
        ...(status === 'PICKED_UP' && { actualPickupTime: new Date() }),
        ...(status === 'DELIVERED' && { actualDeliveryTime: new Date() }),
        statusHistory: {
          create: {
            status,
            note: note || `Status updated to ${status}`,
            changedBy: session.user.id,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      order: updatedOrder,
    });

  } catch (error) {
    console.error('Update order error:', error);
    return NextResponse.json(
      { error: 'Failed to update order' },
      { status: 500 }
    );
  }
}
