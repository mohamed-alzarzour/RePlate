// API Route: GET /api/admin/orders/[orderId] - Detailed order breakdown for Admin OrderDetailModal
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, canAdminAccessCity } from '@/lib/admin-auth';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const { orderId } = await params;
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        restaurant: { select: { id: true, name: true, slug: true, city: true, phone: true } },
        courier: { select: { id: true, name: true, phone: true } },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            selectedOptions: true,
            specialInstructions: true,
          },
        },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 15 },
        payments: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(authRes.ctx, order.restaurant.city)) {
      return NextResponse.json(
        { error: 'Order is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error('[AdminOrderDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch order details' }, { status: 500 });
  }
}
