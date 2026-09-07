// Checkout API - Creates separate orders per restaurant
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendOrderConfirmationEmail } from '@/lib/email';

interface CartItem {
  menuItemId: string;
  restaurantId: string;
  name: string;
  price: number;
  quantity: number;
  specialInstructions?: string;
}

interface CheckoutRequest {
  items: CartItem[];
  deliveryAddress: string;
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body: CheckoutRequest = await request.json();
    const { items, deliveryAddress } = body;

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
    }

    // Group items by restaurant
    const groupedByRestaurant: Record<string, CartItem[]> = {};
    items.forEach(item => {
      if (!groupedByRestaurant[item.restaurantId]) {
        groupedByRestaurant[item.restaurantId] = [];
      }
      groupedByRestaurant[item.restaurantId].push(item);
    });

    const restaurantIds = Object.keys(groupedByRestaurant);
    
    // Use transaction to ensure all orders are created atomically
    const result = await prisma.$transaction(async (tx) => {
      const orderNumbers: string[] = [];
      const createdOrders: string[] = [];
      const orderDetails: Array<{
        customerName: string;
        orderNumber: string;
        orderId: string;
        restaurantName: string;
        items: { name: string; quantity: number; price: number }[];
        subtotal: number;
        deliveryFee: number;
        total: number;
        deliveryAddress: string;
      }> = [];

      // Create separate order for each restaurant
      for (const restaurantId of restaurantIds) {
        const restaurantItems = groupedByRestaurant[restaurantId];
        
        // Check stock availability for all items first
        for (const item of restaurantItems) {
          const menuItem = await tx.menuItem.findUnique({
            where: { id: item.menuItemId },
            select: { 
              name: true,
              maxDailyQuantity: true,
              soldCount: true,
              isAvailable: true 
            }
          });

          if (!menuItem) {
            throw new Error(`Item ${item.name} not found`);
          }

          if (!menuItem.isAvailable) {
             throw new Error(`Item ${menuItem.name} is currently unavailable`);
          }

          if (menuItem.maxDailyQuantity !== null) {
            const newSoldCount = menuItem.soldCount + item.quantity;
            if (newSoldCount > menuItem.maxDailyQuantity) {
              const remaining = Math.max(0, menuItem.maxDailyQuantity - menuItem.soldCount);
              throw new Error(`Item ${menuItem.name} is out of stock. Only ${remaining} left.`);
            }
            
            // Increment sold count
            await tx.menuItem.update({
              where: { id: item.menuItemId },
              data: { soldCount: newSoldCount }
            });
          }
        }

        // Get restaurant details
        const restaurant = await tx.restaurant.findUnique({
          where: { id: restaurantId },
          select: { name: true, ownerId: true },
        });

        if (!restaurant) {
          throw new Error(`Restaurant not found for ID: ${restaurantId}`);
        }

        // Restriction: Owner cannot order from their own restaurant
        if (session.user.role === 'RESTAURANT_OWNER' && restaurant.ownerId === session.user.id) {
          throw new Error(`You cannot place an order from your own restaurant (${restaurant.name}).`);
        }
        
        // Calculate totals for this restaurant's items
        const subtotal = restaurantItems.reduce(
          (sum, item) => sum + item.price * item.quantity, 
          0
        );
        const deliveryFee = 10; // ₺10 flat rate
        const serviceFee = subtotal * 0.05;
        const tax = subtotal * 0.08; // 8% tax
        const total = subtotal + deliveryFee + serviceFee + tax;

        // Generate a unique order number
        const orderNumber = `RP${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

        // Create order in database
        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: session.user.id,
            restaurantId,
            status: 'PENDING',
            subtotal,
            deliveryFee,
            serviceFee,
            tax,
            total,
            deliveryType: 'DELIVERY',
            deliveryAddress,
            paymentStatus: 'PENDING',
            isRescueOrder: false,
            items: {
              create: restaurantItems.map(item => ({
                menuItemId: item.menuItemId,
                name: item.name,
                quantity: item.quantity,
                unitPrice: item.price,
                totalPrice: item.price * item.quantity,
                specialInstructions: item.specialInstructions,
              })),
            },
            statusHistory: {
              create: {
                status: 'PENDING',
                note: 'Order placed by customer',
                changedBy: session.user.id,
              },
            },
          },
          include: {
            items: true,
          },
        });

        orderNumbers.push(orderNumber);
        createdOrders.push(order.id);
        
        // Collect email data
        orderDetails.push({
          customerName: session.user.name || 'Customer',
          orderNumber,
          orderId: order.id,
          restaurantName: restaurant?.name || 'Restaurant',
          items: restaurantItems.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price * item.quantity,
          })),
          subtotal,
          deliveryFee,
          total,
          deliveryAddress,
        });
      }

      return { orderNumbers, createdOrders, orderDetails };
    });

    // Send order confirmation emails (async, don't block response)
    for (const order of result.orderDetails) {
      sendOrderConfirmationEmail(session.user.email!, order).catch(err => {
        console.error('[Checkout] Failed to send confirmation email:', err);
      });
    }

    return NextResponse.json({
      success: true,
      message: restaurantIds.length > 1 
        ? `Created ${restaurantIds.length} separate orders`
        : 'Order created successfully',
      orderCount: restaurantIds.length,
      orderNumbers: result.orderNumbers,
      orderIds: result.createdOrders,
    });

  } catch (error) {
    console.error('Checkout error:', error);
    return NextResponse.json(
      { error: 'Checkout failed. Please try again.' },
      { status: 500 }
    );
  }
}
