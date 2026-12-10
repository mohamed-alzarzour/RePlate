// API Route: GET /api/user/orders - Authenticated customer's orders with optional filters
import { NextRequest, NextResponse } from 'next/server';
import { OrderStatus, type Prisma } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

const VALID_STATUSES = new Set<string>(Object.values(OrderStatus));

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get('restaurantId')?.trim() || undefined;
    const rawStatus = searchParams.get('status')?.trim().toUpperCase() || undefined;
    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '50', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50;

    const where: Prisma.OrderWhereInput = {
      customerId: session.user.id,
      ...(restaurantId ? { restaurantId } : {}),
      ...(rawStatus && VALID_STATUSES.has(rawStatus) ? { status: rawStatus as OrderStatus } : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          restaurant: {
            select: { id: true, name: true, slug: true, imageUrl: true },
          },
          items: {
            select: {
              id: true,
              menuItemId: true,
              nightlyRescueItemId: true,
              name: true,
              quantity: true,
              unitPrice: true,
              totalPrice: true,
              selectedOptions: true,
              specialInstructions: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    const formattedOrders = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      restaurantId: order.restaurant.id,
      restaurantName: order.restaurant.name,
      restaurantSlug: order.restaurant.slug,
      restaurantImage: order.restaurant.imageUrl || '/images/placeholder-restaurant.svg',
      items: order.items.map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        nightlyRescueItemId: item.nightlyRescueItemId,
        name: item.name,
        quantity: item.quantity,
        price: item.unitPrice,
        totalPrice: item.totalPrice,
        selectedOptions: item.selectedOptions,
        specialInstructions: item.specialInstructions,
        isRescue: Boolean(item.nightlyRescueItemId),
      })),
      subtotal: order.subtotal,
      deliveryFee: order.deliveryFee,
      serviceFee: order.serviceFee,
      tax: order.tax,
      tip: order.tip,
      discount: order.discount,
      total: order.total,
      currency: order.currency || 'TRY',
      status: order.status,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      deliveryType: order.deliveryType,
      deliveryAddress: order.deliveryAddress,
      date: order.createdAt,
      createdAt: order.createdAt,
      isRescueOrder: order.isRescueOrder,
      handoffPin:
        order.isRescueOrder &&
        (order.paymentMethod === 'CASH' || order.paymentStatus === 'COMPLETED') &&
        order.status !== 'CANCELLED' &&
        order.status !== 'REFUNDED'
          ? (order.handoffPin ?? null)
          : null,
    }));

    return NextResponse.json({
      success: true,
      orders: formattedOrders,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[UserOrders GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 });
  }
}
