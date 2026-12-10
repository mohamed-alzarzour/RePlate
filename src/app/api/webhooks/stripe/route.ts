// Verified, Idempotent Stripe Webhook Handler
// - Strict HMAC signature verification via Stripe SDK
// - Strict event deduplication via WebhookEvent(eventId @unique) inside $transaction
// - Amount verification against DB order totals
// - Zero double stock counting (stock is reserved atomically at checkout & released on failure)
import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { prisma } from '@/infrastructure/database/prisma/client';
import { paymentService, toStripeMinorUnits, fromStripeMinorUnits } from '@/lib/payment';
import { sendOrderConfirmationEmail } from '@/lib/email';
import { releaseOrderInventory } from '@/lib/services/order-inventory';
import { recomputeOrderGroupStatus } from '@/lib/services/order-cancellation';
import { emitOrderEvent } from '@/lib/services/order-status';

export const runtime = 'nodejs';

function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'P2002'
  );
}

interface QueuedConfirmationEmail {
  to: string;
  data: {
    customerName: string;
    orderNumber: string;
    orderId: string;
    restaurantName: string;
    items: { name: string; quantity: number; price: number }[];
    subtotal: number;
    deliveryFee: number;
    serviceFee: number;
    tax: number;
    tip: number;
    discount: number;
    total: number;
    currency?: string;
    handoffPin?: string | null;
    deliveryAddress: string;
  };
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get('stripe-signature');

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = paymentService.constructWebhookEvent(rawBody, signature);
  } catch (err) {
    console.error(
      '[Stripe Webhook] Signature verification failed:',
      err instanceof Error ? err.message : 'Invalid signature'
    );
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  const emailsToSend: QueuedConfirmationEmail[] = [];
  const realtimeEvents: Array<{
    type: 'new_order' | 'status_updated';
    orderId: string;
    orderNumber?: string;
    restaurantId: string;
    total?: number;
    status?: 'CONFIRMED' | 'CANCELLED' | 'REFUNDED';
  }> = [];

  try {
    const outcome = await prisma.$transaction(async (tx) => {
      // 1. Strict idempotency guard — record event.id first inside the transaction
      try {
        await tx.webhookEvent.create({
          data: {
            provider: 'STRIPE',
            eventId: event.id,
            eventType: event.type,
          },
        });
      } catch (err) {
        if (isPrismaUniqueViolation(err)) {
          return { duplicate: true };
        }
        throw err;
      }

      const now = new Date();

      switch (event.type) {
        case 'payment_intent.succeeded': {
          const paymentIntent = event.data.object as Stripe.PaymentIntent;
          const orderGroupId = paymentIntent.metadata?.orderGroupId;

          const orders = await tx.order.findMany({
            where: orderGroupId
              ? { OR: [{ paymentIntentId: paymentIntent.id }, { orderGroupId }] }
              : { paymentIntentId: paymentIntent.id },
            include: {
              customer: { select: { id: true, name: true, email: true } },
              restaurant: { select: { id: true, name: true, ownerId: true, city: true } },
              items: {
                select: {
                  name: true,
                  quantity: true,
                  totalPrice: true,
                  menuItemId: true,
                  nightlyRescueItemId: true,
                },
              },
            },
          });

          if (orders.length === 0) {
            console.warn(
              `[Stripe Webhook] payment_intent.succeeded for unknown intent: ${paymentIntent.id}`
            );
            return { duplicate: false };
          }

          // Verify paid amount matches DB sum (within 1 kuruş rounding tolerance)
          const expectedMinor = toStripeMinorUnits(
            orders.reduce((sum, o) => sum + o.total, 0)
          );
          if (Math.abs(paymentIntent.amount - expectedMinor) > 1) {
            console.error(
              `[Stripe Webhook] Amount mismatch on ${paymentIntent.id}: paid=${paymentIntent.amount}, expected=${expectedMinor}`
            );
            return { duplicate: false, mismatch: true };
          }

          for (const order of orders) {
            if (order.paymentStatus === 'COMPLETED') continue;

            // Keep order in PENDING until the restaurant kitchen explicitly accepts/confirms it
            const nextStatus = order.status;
            await tx.order.update({
              where: { id: order.id },
              data: {
                paymentStatus: 'COMPLETED',
                paymentIntentId: paymentIntent.id,
                status: nextStatus,
                statusHistory: {
                  create: {
                    status: nextStatus,
                    note: `Card payment verified by Stripe (${paymentIntent.id}) — awaiting kitchen confirmation`,
                  },
                },
              },
            });

            await tx.nightlyRescueClaim.updateMany({
              where: { orderId: order.id, status: 'PENDING' },
              data: { status: 'CONFIRMED' },
            });

            const updatedPayments = await tx.payment.updateMany({
              where: { orderId: order.id, externalId: paymentIntent.id },
              data: { status: 'COMPLETED', errorMessage: null },
            });
            if (updatedPayments.count === 0) {
              await tx.payment.create({
                data: {
                  orderId: order.id,
                  provider: 'STRIPE',
                  externalId: paymentIntent.id,
                  amount: order.total,
                  currency: paymentIntent.currency?.toUpperCase() || 'TRY',
                  status: 'COMPLETED',
                },
              });
            }

            await tx.notification.create({
              data: {
                userId: order.restaurant.ownerId,
                type: 'ORDER_UPDATE',
                title: `New Paid Order ${order.orderNumber} — Action Required`,
                message: `${order.customer.name || 'A customer'} paid ₺${order.total.toFixed(2)} for a ${order.deliveryType.toLowerCase()} order. Please accept and start preparing.`,
                region: order.restaurant.city,
                data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
              },
            });

            realtimeEvents.push({
              type: 'new_order',
              orderId: order.id,
              orderNumber: order.orderNumber,
              restaurantId: order.restaurant.id,
              total: order.total,
            });

            if (order.customer.email) {
              const displayAddress =
                order.deliveryType === 'PICKUP'
                  ? 'Self Pickup at Restaurant'
                  : [order.deliveryAddress, order.deliveryApartment, order.deliveryCity]
                      .filter(Boolean)
                      .join(', ');

              emailsToSend.push({
                to: order.customer.email,
                data: {
                  customerName: order.customer.name || 'Customer',
                  orderNumber: order.orderNumber,
                  orderId: order.id,
                  restaurantName: order.restaurant.name,
                  items: order.items.map((i) => ({
                    name: i.name,
                    quantity: i.quantity,
                    price: i.totalPrice,
                  })),
                  subtotal: order.subtotal,
                  deliveryFee: order.deliveryFee,
                  serviceFee: order.serviceFee,
                  tax: order.tax,
                  tip: order.tip,
                  discount: order.discount,
                  total: order.total,
                  currency: order.currency || 'TRY',
                  handoffPin: order.isRescueOrder ? (order.handoffPin ?? null) : null,
                  deliveryAddress: displayAddress,
                },
              });
            }
          }

          if (orderGroupId) {
            await recomputeOrderGroupStatus(tx, orderGroupId);
          }
          break;
        }

        case 'payment_intent.payment_failed':
        case 'payment_intent.canceled': {
          const paymentIntent = event.data.object as Stripe.PaymentIntent;
          const failureMessage =
            paymentIntent.last_payment_error?.message ||
            (event.type === 'payment_intent.canceled'
              ? 'Payment was cancelled.'
              : 'Card payment failed.');

          const orders = await tx.order.findMany({
            where: { paymentIntentId: paymentIntent.id },
            include: {
              restaurant: { select: { city: true, name: true } },
              items: {
                select: {
                  menuItemId: true,
                  nightlyRescueItemId: true,
                  quantity: true,
                },
              },
            },
          });

          for (const order of orders) {
            if (order.paymentStatus === 'COMPLETED' || order.status === 'CANCELLED') continue;

            await releaseOrderInventory(tx, order.id, order.items, failureMessage, now);

            await tx.order.update({
              where: { id: order.id },
              data: {
                paymentStatus: 'FAILED',
                status: 'CANCELLED',
                cancelledAt: now,
                cancellationReason: failureMessage,
                statusHistory: {
                  create: {
                    status: 'CANCELLED',
                    note: `Payment failed: ${failureMessage}`,
                  },
                },
              },
            });

            const updatedPayments = await tx.payment.updateMany({
              where: { orderId: order.id, externalId: paymentIntent.id },
              data: { status: 'FAILED', errorMessage: failureMessage },
            });
            if (updatedPayments.count === 0) {
              await tx.payment.create({
                data: {
                  orderId: order.id,
                  provider: 'STRIPE',
                  externalId: paymentIntent.id,
                  amount: order.total,
                  currency: paymentIntent.currency?.toUpperCase() || 'TRY',
                  status: 'FAILED',
                  errorMessage: failureMessage,
                },
              });
            }

            await tx.notification.create({
              data: {
                userId: order.customerId,
                type: 'ORDER_UPDATE',
                title: `Payment Failed — Order ${order.orderNumber}`,
                message: `Your payment for ${order.restaurant.name} could not be processed: ${failureMessage}`,
                region: order.restaurant.city,
                data: { orderId: order.id, url: '/cart' },
              },
            });
          }

          if (paymentIntent.metadata?.orderGroupId) {
            await tx.orderGroup.updateMany({
              where: { id: paymentIntent.metadata.orderGroupId },
              data: { status: 'CANCELLED' },
            });
          }
          break;
        }

        case 'charge.refunded': {
          const charge = event.data.object as Stripe.Charge;
          const paymentIntentId =
            typeof charge.payment_intent === 'string'
              ? charge.payment_intent
              : charge.payment_intent?.id;

          if (!paymentIntentId) break;

          const totalChargeRefunded = fromStripeMinorUnits(charge.amount_refunded);
          const isFullChargeRefund =
            Boolean(charge.refunded) &&
            typeof charge.amount === 'number' &&
            charge.amount_refunded >= charge.amount;

          // Extract explicit orderId -> refunded amount mapping from Stripe Refund metadata
          const refundsList = charge.refunds?.data ?? [];
          const refundByOrderId = new Map<string, { amount: number; refundIds: string[] }>();
          for (const ref of refundsList) {
            if (ref.status === 'failed' || ref.status === 'canceled') continue;
            const metaOrderId = ref.metadata?.orderId;
            if (!metaOrderId) continue;
            const prev = refundByOrderId.get(metaOrderId) ?? { amount: 0, refundIds: [] };
            prev.amount = Math.round((prev.amount + fromStripeMinorUnits(ref.amount)) * 100) / 100;
            if (ref.id) prev.refundIds.push(ref.id);
            refundByOrderId.set(metaOrderId, prev);
          }

          const orders = await tx.order.findMany({
            where: { paymentIntentId },
            include: { restaurant: { select: { name: true, city: true } } },
          });

          if (orders.length === 0) break;

          let targetOrders: Array<{
            order: (typeof orders)[number];
            refundedMajor: number;
            externalRefundId: string;
          }> = [];

          if (refundByOrderId.size > 0) {
            // Strictly isolate to the child order(s) tagged in Stripe refund metadata!
            targetOrders = orders
              .filter((o) => refundByOrderId.has(o.id))
              .map((o) => {
                const entry = refundByOrderId.get(o.id)!;
                return {
                  order: o,
                  refundedMajor: entry.amount,
                  externalRefundId: entry.refundIds[entry.refundIds.length - 1] || charge.id,
                };
              });
          } else if (orders.length === 1) {
            // Single-order charge (e.g. manual refund directly in Stripe Dashboard)
            targetOrders = [
              {
                order: orders[0],
                refundedMajor: totalChargeRefunded,
                externalRefundId: charge.id,
              },
            ];
          } else if (isFullChargeRefund) {
            // 100% full refund of the entire multi-restaurant charge
            targetOrders = orders.map((o) => ({
              order: o,
              refundedMajor: o.total,
              externalRefundId: charge.id,
            }));
          } else {
            // Unlabelled partial refund on a multi-restaurant charge: refuse to corrupt sibling orders
            console.warn(
              `[Stripe Webhook] Ignoring untagged partial charge.refunded on multi-order intent ${paymentIntentId} (${orders.length} sibling orders)`
            );
            break;
          }

          const affectedGroupIds = new Set<string>();

          for (const { order, refundedMajor, externalRefundId } of targetOrders) {
            const prevRefunded = typeof order.refundedAmount === 'number' ? order.refundedAmount : 0;
            const nextRefundedAmount = Math.min(
              order.total,
              Math.max(prevRefunded, refundedMajor)
            );
            const isOrderFullyRefunded = nextRefundedAmount >= order.total - 0.01;

            if (order.paymentStatus === 'REFUNDED' && prevRefunded >= order.total - 0.01) {
              continue;
            }

            await tx.order.update({
              where: { id: order.id },
              data: {
                refundedAmount: nextRefundedAmount,
                ...(isOrderFullyRefunded
                  ? {
                      paymentStatus: 'REFUNDED',
                      status: order.status === 'CANCELLED' ? 'CANCELLED' : 'REFUNDED',
                    }
                  : {}),
                statusHistory: {
                  create: {
                    status: isOrderFullyRefunded
                      ? order.status === 'CANCELLED'
                        ? 'CANCELLED'
                        : 'REFUNDED'
                      : order.status,
                    note: isOrderFullyRefunded
                      ? `Stripe refund confirmed (${nextRefundedAmount.toFixed(2)} ${charge.currency?.toUpperCase() || 'TRY'}, ref ${externalRefundId})`
                      : `Stripe partial refund confirmed (${nextRefundedAmount.toFixed(2)} / ${order.total.toFixed(2)} ${charge.currency?.toUpperCase() || 'TRY'}, ref ${externalRefundId})`,
                  },
                },
              },
            });

            // Avoid duplicating Payment(REFUNDED) if our own API already recorded this refundId
            const paymentFindFirst = (
              tx.payment as { findFirst?: typeof tx.payment.findFirst } | undefined
            )?.findFirst;
            const alreadyRecorded = paymentFindFirst
              ? await paymentFindFirst({
                  where: { orderId: order.id, externalId: externalRefundId, status: 'REFUNDED' },
                  select: { id: true },
                })
              : null;

            if (!alreadyRecorded) {
              await tx.payment.create({
                data: {
                  orderId: order.id,
                  provider: 'STRIPE',
                  externalId: externalRefundId,
                  amount: nextRefundedAmount,
                  currency: charge.currency?.toUpperCase() || 'TRY',
                  status: 'REFUNDED',
                  metadata: { paymentIntentId, chargeId: charge.id, refundedMajor },
                },
              });
            }

            await tx.notification.create({
              data: {
                userId: order.customerId,
                type: 'ORDER_UPDATE',
                title: isOrderFullyRefunded
                  ? `Refund Confirmed — ${order.orderNumber}`
                  : `Partial Refund Confirmed — ${order.orderNumber}`,
                message: `Your refund of ${nextRefundedAmount.toFixed(2)} ${charge.currency?.toUpperCase() || 'TRY'} for ${order.restaurant.name} has been confirmed by Stripe.`,
                region: order.restaurant.city,
                data: { orderId: order.id, url: `/tracking/${order.id}` },
              },
            });

            if (order.orderGroupId) {
              affectedGroupIds.add(order.orderGroupId);
            }
          }

          for (const groupId of affectedGroupIds) {
            await recomputeOrderGroupStatus(tx, groupId);
          }
          break;
        }

        default:
          // Unhandled Stripe event types are safely acknowledged
          break;
      }

      return { duplicate: false };
    });

    // Fire real-time SSE events & confirmation emails cleanly outside the DB transaction
    const ts = new Date().toISOString();
    for (const evt of realtimeEvents) {
      if (evt.type === 'new_order') {
        emitOrderEvent({
          type: 'new_order',
          orderId: evt.orderId,
          orderNumber: evt.orderNumber,
          restaurantId: evt.restaurantId,
          total: evt.total,
          timestamp: ts,
        });
      }
    }

    for (const email of emailsToSend) {
      sendOrderConfirmationEmail(email.to, email.data).catch((err) => {
        console.error(
          '[Stripe Webhook] Confirmation email error:',
          err instanceof Error ? err.message : 'Unknown'
        );
      });
    }

    return NextResponse.json({ received: true, duplicate: outcome.duplicate });
  } catch (error) {
    console.error(
      '[Stripe Webhook] Processing error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'Stripe webhook endpoint active',
    configured: paymentService.isConfigured(),
    events: [
      'payment_intent.succeeded',
      'payment_intent.payment_failed',
      'payment_intent.canceled',
      'charge.refunded',
    ],
  });
}
