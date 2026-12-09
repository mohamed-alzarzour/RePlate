import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Stripe from 'stripe';

describe('StripePaymentProvider', () => {
  const originalSecret = process.env.STRIPE_SECRET_KEY;
  const originalWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  beforeEach(() => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  afterEach(() => {
    if (originalSecret) process.env.STRIPE_SECRET_KEY = originalSecret;
    else delete process.env.STRIPE_SECRET_KEY;
    if (originalWebhookSecret) process.env.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
    else delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  it('converts TRY amounts cleanly to/from kuruş minor units without float drift', async () => {
    const { toStripeMinorUnits, fromStripeMinorUnits } = await import('../payment');
    expect(toStripeMinorUnits(19.99)).toBe(1999);
    expect(toStripeMinorUnits(279.25)).toBe(27925);
    expect(toStripeMinorUnits(0.1 + 0.2)).toBe(30);
    expect(fromStripeMinorUnits(27925)).toBe(279.25);
  });

  it('verifies authentic Stripe HMAC webhook signatures and rejects forged payloads', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_replate_unit_test_key';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_replate_unit_secret';

    const { paymentService } = await import('../payment');
    const stripeHelper = new Stripe(process.env.STRIPE_SECRET_KEY);
    const payload = JSON.stringify({
      id: 'evt_test_123',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_123', amount: 15000, currency: 'try' } },
    });

    const validHeader = stripeHelper.webhooks.generateTestHeaderString({
      payload,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });

    const event = paymentService.constructWebhookEvent(payload, validHeader);
    expect(event.id).toBe('evt_test_123');
    expect(event.type).toBe('payment_intent.succeeded');

    // Forged signature MUST throw
    expect(() =>
      paymentService.constructWebhookEvent(payload, 't=12345,v1=deadbeefdeadbeef')
    ).toThrow();
  });

  it('throws PaymentConfigurationError instead of faking payments when STRIPE_SECRET_KEY is absent', async () => {
    const { paymentService, PaymentConfigurationError } = await import('../payment');
    expect(paymentService.isConfigured()).toBe(false);
    await expect(
      paymentService.createPaymentIntent({
        amountTry: 120,
        customerEmail: 'ali@customer.com',
        metadata: { orderGroupId: 'grp_1' },
      })
    ).rejects.toBeInstanceOf(PaymentConfigurationError);
  });
});
