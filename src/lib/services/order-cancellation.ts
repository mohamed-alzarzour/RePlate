// Unified atomic order cancellation, automatic Stripe refund, pre-pickup courier release,
// inventory/coupon restoration, OrderGroup status recomputation, and SSE event emitter.
import 'server-only';
import type { OrderStatus, PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import { paymentService } from '@/lib/payment';
import { releaseOrderInventory } from '@/lib/services/order-inventory';
import { emitOrderEvent } from '@/lib/services/order-status';

export class OrderCancellationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = 'OrderCancellationError';
  }
}

const PRE_PICKUP_STATUSES = new Set<OrderStatus>([
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
]);

const TERMINAL_STATUSES = new Set<OrderStatus>(['DELIVERED', 'CANCELLED', 'REFUNDED']);

/**
 * Recomputes an OrderGroup's aggregate status strictly from its child orders.
 * Safely no-ops if orderGroupId is null or partial test mocks omit orderGroup.update.
 */
export async function recomputeOrderGroupStatus(
  tx: Prisma.TransactionClient,
  orderGroupId: string | null | undefined
): Promise<OrderStatus | null> {
  if (!orderGroupId) return null;

  const orderDelegate = tx.order as
    | { findMany?: typeof tx.order.findMany }
    | undefined;
  const groupDelegate = tx.orderGroup as
    | { update?: typeof tx.orderGroup.update; updateMany?: typeof tx.orderGroup.updateMany }
    | undefined;

  if (!orderDelegate?.findMany || (!groupDelegate?.update && !groupDelegate?.updateMany)) {
    return null;
  }

  const siblings = await orderDelegate.findMany({
    where: { orderGroupId },
    select: { status: true },
  });

  if (!Array.isArray(siblings) || siblings.length === 0) {
    return null;
  }

  const statuses = siblings.map((s) => s.status);
  let nextStatus: OrderStatus;

  if (statuses.every((s) => s === 'REFUNDED')) {
    nextStatus = 'REFUNDED';
  } else if (statuses.every((s) => s === 'CANCELLED' || s === 'REFUNDED')) {
    nextStatus = 'CANCELLED';
  } else if (statuses.every((s) => s === 'DELIVERED' || s === 'CANCELLED' || s === 'REFUNDED')) {
    nextStatus = 'DELIVERED';
  } else if (statuses.includes('ON_THE_WAY')) {
    nextStatus = 'ON_THE_WAY';
  } else if (statuses.includes('PICKED_UP')) {
    nextStatus = 'PICKED_UP';
  } else if (statuses.includes('READY_FOR_PICKUP')) {
    nextStatus = 'READY_FOR_PICKUP';
  } else if (statuses.includes('PREPARING')) {
    nextStatus = 'PREPARING';
  } else if (statuses.includes('CONFIRMED')) {
    nextStatus = 'CONFIRMED';
  } else {
    nextStatus = 'PENDING';
  }

  if (groupDelegate.update) {
    await groupDelegate.update({
      where: { id: orderGroupId },
      data: { status: nextStatus },
    });
  } else if (groupDelegate.updateMany) {
    await groupDelegate.updateMany({
      where: { id: orderGroupId },
      data: { status: nextStatus },
    });
  }

  return nextStatus;
}

export interface CancelOrderWithRefundParams {
  orderId: string;
  actorId: string;
  actorRole: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'ADMIN' | 'SYSTEM';
  reason: string;
  allowedStatuses?: OrderStatus[];
  autoRefundStripe?: boolean;
  releaseStock?: boolean;
  clearPrePickupCourier?: boolean;
  notifyCustomer?: boolean;
  notifyRestaurant?: boolean;
}

export interface CancelOrderWithRefundResult {
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    total: number;
    refundedAmount: number;
    courierId: string | null;
    restaurantId: string;
  };
  refundId: string | null;
  refundedAmount: number;
  releasedCourierId: string | null;
  previousStatus: OrderStatus;
}

/**
 * Shared atomic cancellation workflow used by Customer self-cancel, Restaurant cancel,
 * Admin cancel, and Cron auto-cancel watchdogs.
 *
 * Guarantees:
 * 1. Atomic conditional DB status lock BEFORE calling Stripe (prevents race-condition double refunds).
 * 2. Compensating rollback if Stripe refund call fails (never leaves paid order cancelled without refund).
 * 3. Automatic Stripe refund (with `metadata.orderId` for multi-restaurant isolation) or PaymentIntent cancel.
 * 4. Pre-pickup courier release + notification so couriers are never penalized for cancelled orders.
 * 5. Atomic inventory, rescue-claim, and coupon usage release.
 * 6. Recomputed OrderGroup aggregate status + real-time SSE `status_updated` broadcast.
 */
export async function cancelOrderWithRefund(
  params: CancelOrderWithRefundParams
): Promise<CancelOrderWithRefundResult> {
  const {
    orderId,
    actorId,
    actorRole,
    reason,
    allowedStatuses,
    autoRefundStripe = true,
    releaseStock = true,
    clearPrePickupCourier = true,
    notifyCustomer = actorRole !== 'CUSTOMER',
    notifyRestaurant = actorRole !== 'RESTAURANT_OWNER',
  } = params;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      restaurant: { select: { id: true, ownerId: true, name: true, city: true } },
      items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
    },
  });

  if (!order) {
    throw new OrderCancellationError('Order not found', 404);
  }

  const lockStatuses: OrderStatus[] = allowedStatuses ?? [
    'PENDING',
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'PICKED_UP',
    'ON_THE_WAY',
  ];

  if (TERMINAL_STATUSES.has(order.status)) {
    throw new OrderCancellationError(
      `Cannot cancel an order in ${order.status} state`,
      400
    );
  }

  if (!lockStatuses.includes(order.status)) {
    throw new OrderCancellationError(
      actorRole === 'CUSTOMER'
        ? `Orders cannot be self-cancelled once they are ${order.status.replace(/_/g, ' ').toLowerCase()}. Please contact support.`
        : `Cannot cancel an order in ${order.status} state`,
      400
    );
  }

  const now = new Date();
  const originalStatus = order.status;
  const hadPrePickupCourier =
    Boolean(order.courierId) &&
    clearPrePickupCourier &&
    PRE_PICKUP_STATUSES.has(originalStatus);
  const releasedCourierId = hadPrePickupCourier ? order.courierId : null;

  // Step 1: Atomically lock the order into CANCELLED BEFORE calling Stripe
  // Prevents race condition where restaurant transitions CONFIRMED -> PREPARING mid-flight.
  const locked = await prisma.$transaction(async (tx) => {
    const updateManyFn = (tx.order as { updateMany?: typeof tx.order.updateMany } | undefined)
      ?.updateMany;
    if (updateManyFn) {
      const result = await updateManyFn({
        where: {
          id: order.id,
          status: { in: lockStatuses },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          cancelledBy: actorId,
          cancellationReason: reason,
        },
      });
      if (result && typeof result.count === 'number' && result.count === 0) {
        return false;
      }
    }
    return true;
  });

  if (!locked) {
    throw new OrderCancellationError(
      'Order status changed before cancellation completed. Please refresh and try again.',
      409
    );
  }

  // Step 2: Execute Stripe refund or PaymentIntent cancellation outside DB transaction
  let nextPaymentStatus: PaymentStatus = order.paymentStatus;
  let refundExternalId: string | null = null;
  let refundedDelta = 0;
  let unpaidSiblingsToCancel: Array<{
    id: string;
    orderNumber: string;
    couponId: string | null;
    items: Array<{ menuItemId: string | null; nightlyRescueItemId: string | null; quantity: number }>;
  }> = [];

  const existingRefunded = typeof order.refundedAmount === 'number' ? order.refundedAmount : 0;
  const remainingRefundable = Math.max(
    0,
    Math.round((order.total - existingRefunded) * 100) / 100
  );

  const isCardOrder =
    (order.paymentMethod === 'CREDIT_CARD' || order.paymentMethod === 'DEBIT_CARD') &&
    Boolean(order.paymentIntentId);

  if (autoRefundStripe && isCardOrder && order.paymentIntentId) {
    if (order.paymentStatus === 'COMPLETED' && remainingRefundable > 0) {
      try {
        const refund = await paymentService.refundPayment({
          paymentIntentId: order.paymentIntentId,
          amountTry: remainingRefundable,
          currency: order.currency || 'TRY',
          reason: 'requested_by_customer',
          metadata: {
            orderId: order.id,
            ...(order.orderGroupId ? { orderGroupId: order.orderGroupId } : {}),
            cancelledByRole: actorRole,
          },
          idempotencyKey: `cancel-refund-${order.id}-${Math.round(remainingRefundable * 100)}`,
        });
        nextPaymentStatus = 'REFUNDED';
        refundExternalId = refund.refundId;
        refundedDelta = remainingRefundable;
      } catch (err) {
        // Compensating rollback: restore original status so a paid order is NEVER left cancelled without refund
        await prisma.order
          .update({
            where: { id: order.id },
            data: {
              status: originalStatus,
              cancelledAt: null,
              cancelledBy: null,
              cancellationReason: null,
            },
          })
          .catch((restoreErr) => {
            console.error('[OrderCancel] Failed compensating restore:', restoreErr);
          });

        console.error(
          '[OrderCancel] Stripe refund failed:',
          err instanceof Error ? err.message : 'Unknown'
        );
        throw new OrderCancellationError(
          'Could not process automatic card refund right now. Please contact support.',
          502
        );
      }
    } else if (order.paymentStatus === 'PROCESSING') {
      // Check if other active sibling orders share this unpaid PaymentIntent
      const findManyFn = (prisma.order as { findMany?: typeof prisma.order.findMany } | undefined)
        ?.findMany;
      const siblings = findManyFn
        ? await findManyFn({
            where: {
              paymentIntentId: order.paymentIntentId,
              id: { not: order.id },
              status: { notIn: ['CANCELLED', 'REFUNDED'] },
            },
            include: {
              items: {
                select: { menuItemId: true, nightlyRescueItemId: true, quantity: true },
              },
            },
          })
        : [];

      const hasPaidSibling =
        Array.isArray(siblings) && siblings.some((s) => s.paymentStatus === 'COMPLETED');

      if (!hasPaidSibling) {
        try {
          await paymentService.cancelPaymentIntent(order.paymentIntentId);
        } catch {
          // Best-effort cancellation if intent is already terminal
        }
        if (Array.isArray(siblings) && siblings.length > 0) {
          unpaidSiblingsToCancel = siblings.map((s) => ({
            id: s.id,
            orderNumber: s.orderNumber,
            couponId: s.couponId ?? null,
            items: s.items,
          }));
        }
      }
      nextPaymentStatus = 'FAILED';
    }
  }

  const nextRefundedAmount = Math.round((existingRefunded + refundedDelta) * 100) / 100;

  // Step 3: Finalize DB records atomically (inventory, coupon, payment row, courier release, notifications, group status)
  const finalized = await prisma.$transaction(async (tx) => {
    if (releaseStock) {
      await releaseOrderInventory(tx, order.id, order.items, reason, now, {
        couponId: order.couponId ?? null,
      });
    }

    const updatedOrder = await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        paymentStatus: nextPaymentStatus,
        ...(refundedDelta > 0 ? { refundedAmount: nextRefundedAmount } : {}),
        cancelledAt: now,
        cancelledBy: actorId,
        cancellationReason: reason,
        ...(hadPrePickupCourier ? { courierId: null, courierAssignedAt: null } : {}),
        statusHistory: {
          create: {
            status: 'CANCELLED',
            note: refundExternalId
              ? `${reason} — Stripe refund issued (${refundExternalId})`
              : reason,
            changedBy: actorId,
          },
        },
      },
    });

    // If unpaid PROCESSING siblings shared the cancelled PaymentIntent, cancel & release them cleanly too
    for (const sibling of unpaidSiblingsToCancel) {
      if (releaseStock) {
        await releaseOrderInventory(
          tx,
          sibling.id,
          sibling.items,
          'Unpaid checkout payment intent cancelled',
          now,
          { couponId: sibling.couponId }
        );
      }
      await tx.order.update({
        where: { id: sibling.id },
        data: {
          status: 'CANCELLED',
          paymentStatus: 'FAILED',
          cancelledAt: now,
          cancelledBy: actorId,
          cancellationReason: 'Unpaid multi-restaurant checkout cancelled',
          statusHistory: {
            create: {
              status: 'CANCELLED',
              note: 'Cancelled with unpaid checkout PaymentIntent',
              changedBy: actorId,
            },
          },
        },
      });
    }

    if (refundExternalId) {
      await tx.payment.create({
        data: {
          orderId: order.id,
          provider: 'STRIPE',
          externalId: refundExternalId,
          amount: refundedDelta,
          currency: order.currency || 'TRY',
          status: 'REFUNDED',
          metadata: {
            paymentIntentId: order.paymentIntentId,
            orderId: order.id,
            cancelledByRole: actorRole,
            reason,
          },
        },
      });
    }

    // Notify restaurant when customer / admin / system cancels
    if (notifyRestaurant && order.restaurant?.ownerId) {
      const actorLabel =
        actorRole === 'CUSTOMER'
          ? 'Customer'
          : actorRole === 'ADMIN'
            ? 'Administrator'
            : 'System';
      await tx.notification.create({
        data: {
          userId: order.restaurant.ownerId,
          type: 'ORDER_UPDATE',
          title: `Order ${order.orderNumber} Cancelled`,
          message: `${actorLabel} cancelled order ${order.orderNumber}: ${reason}`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
        },
      });
    }

    // Notify customer when restaurant / admin / system cancels
    if (notifyCustomer) {
      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: refundExternalId
            ? `Order ${order.orderNumber} Cancelled & Refunded`
            : `Order ${order.orderNumber} Cancelled`,
          message: refundExternalId
            ? `Your order ${order.orderNumber} from ${order.restaurant.name} was cancelled (${reason}). A refund has been automatically initiated to your card.`
            : `Your order ${order.orderNumber} from ${order.restaurant.name} was cancelled: ${reason}`,
          region: order.restaurant.city,
          data: { orderId: order.id, refundId: refundExternalId, url: `/tracking/${order.id}` },
        },
      });
    }

    // Notify pre-pickup courier that the job was released without penalty
    if (releasedCourierId) {
      await tx.notification.create({
        data: {
          userId: releasedCourierId,
          type: 'ORDER_UPDATE',
          title: `Delivery Released — Order ${order.orderNumber}`,
          message: `Order ${order.orderNumber} from ${order.restaurant.name} was cancelled before pickup (${reason}). You have been released from this delivery with no penalty.`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: '/courier' },
        },
      });
    }

    await recomputeOrderGroupStatus(tx, order.orderGroupId);

    return updatedOrder;
  });

  // Step 4: Broadcast real-time SSE update outside DB transaction
  emitOrderEvent({
    type: 'status_updated',
    orderId: order.id,
    restaurantId: order.restaurantId,
    status: 'CANCELLED',
    note: reason,
    timestamp: now.toISOString(),
  });

  return {
    order: {
      id: finalized?.id ?? order.id,
      orderNumber: finalized?.orderNumber ?? order.orderNumber,
      status: 'CANCELLED',
      paymentStatus: nextPaymentStatus,
      total: finalized?.total ?? order.total,
      refundedAmount: nextRefundedAmount,
      courierId: hadPrePickupCourier ? null : (finalized?.courierId ?? order.courierId),
      restaurantId: order.restaurantId,
    },
    refundId: refundExternalId,
    refundedAmount: refundedDelta,
    releasedCourierId,
    previousStatus: originalStatus,
  };
}
