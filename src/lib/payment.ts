// Payment Service Abstraction Layer
// This file provides a unified interface for payment processing
// Currently uses mock implementation - replace with real Stripe SDK when ready

import 'server-only';

// =============================================================================
// TYPES & INTERFACES
// =============================================================================

export interface PaymentConfig {
  provider: 'stripe' | 'paypal' | 'cash';
  apiKey?: string;
  webhookSecret?: string;
}

export interface CreateCheckoutSessionParams {
  orderId: string;
  amount: number; // In cents/smallest currency unit
  currency: string;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface CheckoutSession {
  id: string;
  url: string;
  paymentIntentId: string;
  status: 'pending' | 'complete' | 'expired';
}

export interface ProcessPaymentResult {
  success: boolean;
  paymentId?: string;
  error?: string;
}

export interface PaymentProvider {
  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSession>;
  verifyWebhookSignature(payload: string, signature: string): boolean;
  getPaymentStatus(paymentIntentId: string): Promise<'pending' | 'succeeded' | 'failed'>;
}

// =============================================================================
// MOCK STRIPE IMPLEMENTATION
// Replace this with real Stripe SDK when you have API keys
// =============================================================================

class MockStripeProvider implements PaymentProvider {
  async createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSession> {
    // TODO: Replace with real Stripe implementation
    // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // const session = await stripe.checkout.sessions.create({
    //   payment_method_types: ['card'],
    //   line_items: [...],
    //   mode: 'payment',
    //   success_url: params.successUrl,
    //   cancel_url: params.cancelUrl,
    // });

    console.log('[Mock Stripe] Creating checkout session for order:', params.orderId);
    
    // Return mock session for development
    const mockSessionId = `cs_mock_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const mockPaymentIntentId = `pi_mock_${params.orderId}`;
    
    return {
      id: mockSessionId,
      url: `${params.successUrl}?session_id=${mockSessionId}&mock=true`,
      paymentIntentId: mockPaymentIntentId,
      status: 'pending',
    };
  }

  verifyWebhookSignature(payload: string, signature: string): boolean {
    // TODO: Replace with real Stripe signature verification
    // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // try {
    //   stripe.webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET!);
    //   return true;
    // } catch {
    //   return false;
    // }

    console.log('[Mock Stripe] Verifying webhook signature (always returns true in dev)');
    return true;
  }

  async getPaymentStatus(paymentIntentId: string): Promise<'pending' | 'succeeded' | 'failed'> {
    // TODO: Replace with real Stripe payment intent status check
    // const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    // const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    // return paymentIntent.status === 'succeeded' ? 'succeeded' : 'pending';

    console.log('[Mock Stripe] Getting payment status for:', paymentIntentId);
    return 'succeeded'; // Mock always succeeds
  }
}

// =============================================================================
// PAYMENT SERVICE
// =============================================================================

class PaymentService {
  private provider: PaymentProvider;

  constructor(config?: PaymentConfig) {
    // Default to mock Stripe for now
    // TODO: Initialize real provider based on config when API keys are available
    if (config?.provider === 'stripe' && config.apiKey) {
      // this.provider = new RealStripeProvider(config.apiKey);
      this.provider = new MockStripeProvider();
    } else {
      this.provider = new MockStripeProvider();
    }
  }

  /**
   * Process a payment for an order
   * This is the main entry point for payment processing
   */
  async processPayment(
    orderId: string,
    amount: number,
    currency: string = 'TRY'
  ): Promise<ProcessPaymentResult> {
    try {
      // For now, payments always "succeed" in mock mode
      console.log(`[PaymentService] Processing payment for order ${orderId}: ${amount} ${currency}`);
      
      return {
        success: true,
        paymentId: `pay_${Date.now()}`,
      };
    } catch (error) {
      console.error('[PaymentService] Payment failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Payment processing failed',
      };
    }
  }

  /**
   * Create a Stripe checkout session for the order
   */
  async createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSession> {
    return this.provider.createCheckoutSession(params);
  }

  /**
   * Verify a webhook signature from Stripe
   */
  verifyWebhookSignature(payload: string, signature: string): boolean {
    return this.provider.verifyWebhookSignature(payload, signature);
  }

  /**
   * Get the current status of a payment
   */
  async getPaymentStatus(paymentIntentId: string): Promise<'pending' | 'succeeded' | 'failed'> {
    return this.provider.getPaymentStatus(paymentIntentId);
  }
}

// =============================================================================
// EXPORTS
// =============================================================================

// Singleton instance
export const paymentService = new PaymentService();

// Helper functions for direct usage
export async function processPayment(orderId: string, amount: number, currency?: string) {
  return paymentService.processPayment(orderId, amount, currency);
}

export async function createCheckoutSession(params: CreateCheckoutSessionParams) {
  return paymentService.createCheckoutSession(params);
}

export function verifyStripeWebhook(payload: string, signature: string) {
  return paymentService.verifyWebhookSignature(payload, signature);
}
