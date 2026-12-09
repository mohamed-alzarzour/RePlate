// API Route: POST /api/orders/[orderId]/cancel - Customer self-cancellation with real Stripe refund
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { paymentService } from '@/lib/payment';
import { releaseOrderInventory } from '@/lib/services/order-inventory';

const cancelSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

const CANCELLABLE_STATUSES = new Set(['PENDING', 'CONFIRMED']);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { orderId } = await params;
    let reason = 'Cancelled by customer';
    try {
      const body = await request.json();
      const parsed = cancelSchema.safeParse(body);
      if (parsed.success && parsed.data.reason) {
        reason = parsed.data.reason;
      }
    } catch {
      // Optional body
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: { select: { ownerId: true, name: true, city: true } },
        items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.customerId !== session.user.id && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!CANCELLABLE_STATUSES.has(order.status)) {
      return NextResponse.json(
        {
          error: `Orders cannot be self-cancelled once they are ${order.status.replace(/_/g, ' ').toLowerCase()}. Please contact support.`,
        },
        { status: 400 }
      );
    }

    // Handle Stripe refund or PaymentIntent cancellation BEFORE mutating DB
    let nextPaymentStatus = order.paymentStatus;
    let refundExternalId: string | null = null;
    const isCardOrder =
      (order.paymentMethod === 'CREDIT_CARD' || order.paymentMethod === 'DEBIT_CARD') &&
      Boolean(order.paymentIntentId);

    if (isCardOrder && order.paymentIntentId) {
      if (order.paymentStatus === 'COMPLETED') {
        try {
          const refund = await paymentService.refundPayment({
            paymentIntentId: order.paymentIntentId,
            amountTry: order.total,
            reason: 'requested_by_customer',
            idempotencyKey: `cancel-refund-${order.id}`,
          });
          nextPaymentStatus = 'REFUNDED';
          refundExternalId = refund.refundId;
        } catch (err) {
          console.error(
            '[OrderCancel] Stripe refund failed:',
            err instanceof Error ? err.message : 'Unknown'
          );
          return NextResponse.json(
            {
              error:
                'Could not process automatic card refund right now. Please contact support.',
            },
            { status: 502 }
          );
        }
      } else if (order.paymentStatus === 'PROCESSING') {
        try {
          await paymentService.cancelPaymentIntent(order.paymentIntentId);
        } catch {
          // Best-effort cancellation if intent is already terminal
        }
        nextPaymentStatus = 'FAILED';
      }
    }

    const now = new Date();
    const cancelled = await prisma.$transaction(async (tx) => {
      await releaseOrderInventory(tx, order.id, order.items, reason, now);

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          paymentStatus: nextPaymentStatus,
          cancelledAt: now,
          cancelledBy: session.user.id,
          cancellationReason: reason,
          statusHistory: {
            create: {
              status: 'CANCELLED',
              note: refundExternalId
                ? `${reason} — Stripe refund issued (${refundExternalId})`
                : reason,
              changedBy: session.user.id,
            },
          },
        },
      });

      if (refundExternalId) {
        await tx.payment.create({
          data: {
            orderId: order.id,
            provider: 'STRIPE',
            externalId: refundExternalId,
            amount: order.total,
            currency: order.currency || 'TRY',
            status: 'REFUNDED',
            metadata: { paymentIntentId: order.paymentIntentId, reason },
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: order.restaurant.ownerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} Cancelled`,
          message: `Customer cancelled order ${order.orderNumber}: ${reason}`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
        },
      });

      return updatedOrder;
    });

    return NextResponse.json({
      success: true,
      message: refundExternalId
        ? 'Order cancelled and card refund initiated successfully.'
        : 'Order cancelled successfully',
      refundId: refundExternalId,
      order: cancelled,
    });
  } catch (error) {
    console.error('[OrderCancel POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to cancel order' }, { status: 500 });
  }
}
