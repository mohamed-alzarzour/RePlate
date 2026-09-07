// Stripe Webhook Handler
// =============================================================================
// This endpoint receives events from Stripe when payment status changes.
// IMPORTANT: This route handles raw body parsing differently for signature verification.
// =============================================================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { verifyStripeWebhook } from '@/lib/payment';

// Disable body parsing - Stripe requires raw body for signature verification
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    // ==========================================================================
    // STEP 1: Get raw body and Stripe signature
    // ==========================================================================
    const rawBody = await request.text();
    const signature = request.headers.get('stripe-signature');

    if (!signature) {
      console.error('[Stripe Webhook] Missing stripe-signature header');
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    // ==========================================================================
    // STEP 2: Verify webhook signature
    // TODO: Replace with real Stripe verification when you have STRIPE_WEBHOOK_SECRET
    // ==========================================================================
    // In production, this should:
    // 1. Use Stripe SDK: stripe.webhooks.constructEvent(rawBody, signature, webhookSecret)
    // 2. Return 400 if signature is invalid
    // 3. This prevents attackers from sending fake webhook events
    
    const isValid = verifyStripeWebhook(rawBody, signature);
    
    if (!isValid) {
      console.error('[Stripe Webhook] Invalid signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    // ==========================================================================
    // STEP 3: Parse the event
    // ==========================================================================
    const event = JSON.parse(rawBody);
    
    console.log(`[Stripe Webhook] Received event: ${event.type}`);

    // ==========================================================================
    // STEP 4: Handle different event types
    // ==========================================================================
    switch (event.type) {
      // ========================================================================
      // CHECKOUT SESSION COMPLETED
      // This fires when the customer completes the Stripe Checkout flow
      // ========================================================================
      case 'checkout.session.completed': {
        const session = event.data.object;
        
        // Extract order ID from metadata (set when creating checkout session)
        const orderId = session.metadata?.orderId;
        
        if (!orderId) {
          console.error('[Stripe Webhook] No orderId in session metadata');
          break;
        }

        console.log(`[Stripe Webhook] Checkout complete for order: ${orderId}`);

        // Fetch order with items to update inventory
        const order = await prisma.order.findUnique({
          where: { id: orderId },
          include: { items: { include: { nightlyRescueItem: true } } },
        });

        if (order) {
          // Update inventory
          for (const item of order.items) {
            // 1. Increment soldCount for MenuItem (if linked directly)
            if (item.menuItemId) {
              await prisma.menuItem.update({
                where: { id: item.menuItemId },
                data: { soldCount: { increment: item.quantity } }
              });
            } else if (item.nightlyRescueItem) {
              // If not linked directly but is rescue item, increment parent menu item
              await prisma.menuItem.update({
                where: { id: item.nightlyRescueItem.menuItemId },
                data: { soldCount: { increment: item.quantity } }
              });
            }

            // 2. If it's a rescue item, increment claimed count
            if (item.nightlyRescueItemId) {
              await prisma.nightlyRescueItem.update({
                where: { id: item.nightlyRescueItemId },
                data: { quantityClaimed: { increment: item.quantity } }
              });
            }
          }
        }

        // Update order payment status
        await prisma.order.update({
          where: { id: orderId },
          data: {
            paymentStatus: 'COMPLETED',
            paymentIntentId: session.payment_intent,
            status: 'CONFIRMED', // Auto-confirm paid orders
          },
        });

        // Create payment record
        await prisma.payment.create({
          data: {
            orderId,
            provider: 'STRIPE',
            externalId: session.payment_intent,
            amount: session.amount_total / 100, // Stripe uses cents
            currency: session.currency?.toUpperCase() || 'TRY',
            status: 'COMPLETED',
          },
        });

        // TODO: Send order confirmation email
        // await sendOrderConfirmationEmail(orderId);

        break;
      }

      // ========================================================================
      // PAYMENT INTENT SUCCEEDED
      // Alternative event for payment success
      // ========================================================================
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object;
        
        console.log(`[Stripe Webhook] PaymentIntent succeeded: ${paymentIntent.id}`);
        
        // Update any orders with this payment intent
        await prisma.order.updateMany({
          where: { paymentIntentId: paymentIntent.id },
          data: { paymentStatus: 'COMPLETED' },
        });

        break;
      }

      // ========================================================================
      // PAYMENT INTENT FAILED
      // Handle failed payments
      // ========================================================================
      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object;
        
        console.log(`[Stripe Webhook] PaymentIntent failed: ${paymentIntent.id}`);
        
        // Update order status
        await prisma.order.updateMany({
          where: { paymentIntentId: paymentIntent.id },
          data: { paymentStatus: 'FAILED' },
        });

        // Log failure
        const order = await prisma.order.findFirst({
          where: { paymentIntentId: paymentIntent.id },
        });

        if (order) {
          await prisma.payment.create({
            data: {
              orderId: order.id,
              provider: 'STRIPE',
              externalId: paymentIntent.id,
              amount: paymentIntent.amount / 100,
              currency: paymentIntent.currency?.toUpperCase() || 'TRY',
              status: 'FAILED',
              errorMessage: paymentIntent.last_payment_error?.message || 'Payment failed',
            },
          });
        }

        break;
      }

      // ========================================================================
      // CHARGE REFUNDED
      // Handle refunds
      // ========================================================================
      case 'charge.refunded': {
        const charge = event.data.object;
        
        console.log(`[Stripe Webhook] Charge refunded: ${charge.id}`);
        
        // Update order if we have the payment intent
        if (charge.payment_intent) {
          await prisma.order.updateMany({
            where: { paymentIntentId: charge.payment_intent },
            data: { 
              paymentStatus: 'REFUNDED',
              status: 'REFUNDED',
            },
          });
        }

        break;
      }

      // ========================================================================
      // DEFAULT - Log unhandled events
      // ========================================================================
      default:
        console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
    }

    // ==========================================================================
    // STEP 5: Acknowledge receipt
    // ==========================================================================
    return NextResponse.json({ received: true });

  } catch (error) {
    console.error('[Stripe Webhook] Error processing webhook:', error);
    
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}

// GET handler for verification (optional)
export async function GET() {
  try {
    return NextResponse.json({ 
      status: 'Stripe webhook endpoint ready',
      events: [
        'checkout.session.completed',
        'payment_intent.succeeded',
        'payment_intent.payment_failed',
        'charge.refunded',
      ],
    });
  } catch (error) {
    console.error('[Stripe Webhook GET] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
