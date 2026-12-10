// Production Stripe Payment Service (Test Mode + Live-Ready)
// Lazily initializes the Stripe SDK so builds and non-card environments never crash at import time.
import 'server-only';
import Stripe from 'stripe';

export class PaymentConfigurationError extends Error {
  constructor(message = 'Online card payments are not configured on this server.') {
    super(message);
    this.name = 'PaymentConfigurationError';
  }
}

export interface CreatePaymentIntentParams {
  amountTry: number;
  currency?: string;
  customerEmail?: string | null;
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}

export interface CreatedPaymentIntent {
  paymentIntentId: string;
  clientSecret: string;
  status: Stripe.PaymentIntent.Status;
  amountMinor: number;
  currency: string;
}

export interface RefundPaymentParams {
  paymentIntentId: string;
  amountTry?: number;
  currency?: string;
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
  metadata?: Record<string, string>;
  idempotencyKey?: string;
}

export interface RefundPaymentResult {
  refundId: string;
  status: string | null;
  amountTry: number;
  currency: string;
}

/**
 * Convert major currency units (e.g. 279.25 TRY) into minor units (27925 kuruş)
 * safely without IEEE-754 floating-point drift.
 */
export function toStripeMinorUnits(amountMajor: number): number {
  if (!Number.isFinite(amountMajor) || amountMajor < 0) {
    throw new Error('Payment amount must be a non-negative finite number');
  }
  return Math.round((amountMajor + Number.EPSILON) * 100);
}

/**
 * Convert minor units (kuruş) back into major TRY units rounded to 2 decimals.
 */
export function fromStripeMinorUnits(amountMinor: number): number {
  return Math.round(amountMinor) / 100;
}

class StripePaymentProvider {
  private cachedClient: Stripe | null = null;
  private cachedSecretKey: string | null = null;

  private getSecretKey(): string | null {
    const key = process.env.STRIPE_SECRET_KEY?.trim();
    if (!key || !key.startsWith('sk_')) {
      return null;
    }
    return key;
  }

  private getWebhookSecret(): string | null {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret) return null;
    return secret;
  }

  private getClient(): Stripe {
    const key = this.getSecretKey();
    if (!key) {
      throw new PaymentConfigurationError();
    }
    if (!this.cachedClient || this.cachedSecretKey !== key) {
      this.cachedClient = new Stripe(key);
      this.cachedSecretKey = key;
    }
    return this.cachedClient;
  }

  isConfigured(): boolean {
    return Boolean(this.getSecretKey());
  }

  isPublishableConfigured(): boolean {
    const pk = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
    return Boolean(this.getSecretKey() && pk && pk.startsWith('pk_'));
  }

  async createPaymentIntent(params: CreatePaymentIntentParams): Promise<CreatedPaymentIntent> {
    const stripe = this.getClient();
    const amountMinor = toStripeMinorUnits(params.amountTry);
    if (amountMinor < 50) {
      throw new Error('Card payment amount must be at least ₺0.50');
    }

    const currency = (params.currency || 'try').toLowerCase();
    const intent = await stripe.paymentIntents.create(
      {
        amount: amountMinor,
        currency,
        automatic_payment_methods: { enabled: true },
        receipt_email: params.customerEmail || undefined,
        metadata: params.metadata,
      },
      params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined
    );

    if (!intent.client_secret) {
      throw new Error('Stripe did not return a client_secret for PaymentIntent');
    }

    return {
      paymentIntentId: intent.id,
      clientSecret: intent.client_secret,
      status: intent.status,
      amountMinor: intent.amount,
      currency: intent.currency.toUpperCase(),
    };
  }

  /**
   * Verifies the Stripe-Signature HMAC header and returns the strongly typed Stripe.Event.
   * Throws immediately if STRIPE_WEBHOOK_SECRET is missing or signature verification fails.
   */
  constructWebhookEvent(rawBody: string, signature: string): Stripe.Event {
    const webhookSecret = this.getWebhookSecret();
    if (!webhookSecret) {
      throw new PaymentConfigurationError('STRIPE_WEBHOOK_SECRET is not configured.');
    }
    const stripe = this.getClient();
    return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  }

  async refundPayment(params: RefundPaymentParams): Promise<RefundPaymentResult> {
    const stripe = this.getClient();
    const refund = await stripe.refunds.create(
      {
        payment_intent: params.paymentIntentId,
        ...(params.amountTry !== undefined
          ? { amount: toStripeMinorUnits(params.amountTry) }
          : {}),
        reason: params.reason ?? 'requested_by_customer',
        ...(params.metadata ? { metadata: params.metadata } : {}),
      },
      params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined
    );

    return {
      refundId: refund.id,
      status: refund.status,
      amountTry: fromStripeMinorUnits(refund.amount),
      currency: refund.currency.toUpperCase(),
    };
  }

  async cancelPaymentIntent(paymentIntentId: string): Promise<void> {
    const stripe = this.getClient();
    await stripe.paymentIntents.cancel(paymentIntentId);
  }

  async getPaymentIntentStatus(
    paymentIntentId: string
  ): Promise<'pending' | 'succeeded' | 'failed'> {
    const stripe = this.getClient();
    const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (intent.status === 'succeeded') return 'succeeded';
    if (intent.status === 'canceled') return 'failed';
    return 'pending';
  }
}

export const paymentService = new StripePaymentProvider();
