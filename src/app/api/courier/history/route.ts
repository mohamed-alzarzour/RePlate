// API Route: GET /api/courier/history - Courier's delivered and not-delivered order history + summary stats
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden — Courier role required' }, { status: 403 });
    }

    const filter = (request.nextUrl.searchParams.get('filter') || 'all').toLowerCase();

    const allTerminalOrders = await prisma.order.findMany({
      where: {
        courierId: session.user.id,
        status: { in: ['DELIVERED', 'CANCELLED', 'REFUNDED'] },
      },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
          },
        },
        customer: {
          select: {
            name: true,
            phone: true,
          },
        },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            status: true,
            note: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    let deliveredCount = 0;
    let notDeliveredCount = 0;
    let totalEarningsTry = 0;
    let totalTipsTry = 0;

    const normalized = allTerminalOrders.map((order) => {
      const isDelivered = order.status === 'DELIVERED';
      if (isDelivered) {
        deliveredCount += 1;
        totalEarningsTry += (order.deliveryFee || 0) + (order.tip || 0);
        totalTipsTry += order.tip || 0;
      } else {
        notDeliveredCount += 1;
      }

      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        outcome: isDelivered ? ('DELIVERED' as const) : ('NOT_DELIVERED' as const),
        total: order.total,
        deliveryFee: order.deliveryFee,
        tip: order.tip,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        deliveryAddress: order.deliveryAddress,
        deliveryApartment: order.deliveryApartment,
        deliveryCity: order.deliveryCity || order.restaurant.city,
        cancellationReason: order.cancellationReason,
        createdAt: order.createdAt.toISOString(),
        actualPickupTime: order.actualPickupTime ? order.actualPickupTime.toISOString() : null,
        actualDeliveryTime: order.actualDeliveryTime ? order.actualDeliveryTime.toISOString() : null,
        cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
        restaurant: order.restaurant,
        customerName: order.customer.name,
        customerPhone: order.customer.phone,
        itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
        items: order.items,
        statusHistory: order.statusHistory.map((h) => ({
          id: h.id,
          status: h.status,
          note: h.note,
          createdAt: h.createdAt.toISOString(),
        })),
      };
    });

    const filteredOrders =
      filter === 'delivered'
        ? normalized.filter((o) => o.outcome === 'DELIVERED')
        : filter === 'not_delivered'
          ? normalized.filter((o) => o.outcome === 'NOT_DELIVERED')
          : normalized;

    const totalHistory = deliveredCount + notDeliveredCount;
    const successRatePercent =
      totalHistory > 0 ? Math.round((deliveredCount / totalHistory) * 100) : 100;

    return NextResponse.json({
      success: true,
      summary: {
        totalHistory,
        deliveredCount,
        notDeliveredCount,
        successRatePercent,
        totalEarningsTry: Math.round(totalEarningsTry * 100) / 100,
        totalTipsTry: Math.round(totalTipsTry * 100) / 100,
      },
      orders: filteredOrders,
    });
  } catch (error) {
    console.error('[Courier History GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch delivery history' }, { status: 500 });
  }
}
