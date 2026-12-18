import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockConstructWebhookEvent = vi.fn();
const mockCreatePaymentIntent = vi.fn();
const mockRefundPayment = vi.fn();
const mockCancelPaymentIntent = vi.fn();
const mockIsConfigured = vi.fn();
const mockAuth = vi.fn();
const mockSendOrderEmail = vi.fn().mockResolvedValue({ success: true });

const mockTx = {
  webhookEvent: { create: vi.fn() },
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  offer: { findMany: vi.fn() },
  orderGroup: { create: vi.fn(), updateMany: vi.fn() },
  order: { create: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  payment: { create: vi.fn(), updateMany: vi.fn() },
  nightlyRescueItem: { updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { updateMany: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn() },
  order: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  webhookEvent: { findUnique: vi.fn() },
};

vi.mock('@/lib/payment', () => ({
  paymentService: {
    constructWebhookEvent: (...args: unknown[]) => mockConstructWebhookEvent(...args),
    createPaymentIntent: (...args: unknown[]) => mockCreatePaymentIntent(...args),
    refundPayment: (...args: unknown[]) => mockRefundPayment(...args),
    cancelPaymentIntent: (...args: unknown[]) => mockCancelPaymentIntent(...args),
    isConfigured: () => mockIsConfigured(),
    isPublishableConfigured: () => mockIsConfigured(),
  },
  toStripeMinorUnits: (amt: number) => Math.round((amt + Number.EPSILON) * 100),
  fromStripeMinorUnits: (minor: number) => Math.round(minor) / 100,
  PaymentConfigurationError: class PaymentConfigurationError extends Error {},
}));

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) => mockSendOrderEmail(...args),
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase 3 Stripe Webhooks, Idempotency & Real Refunds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsConfigured.mockReturnValue(true);
    mockTx.payment.updateMany.mockResolvedValue({ count: 1 });
  });

  it('rejects forged Stripe webhook signature with 400 and performs zero DB writes', async () => {
    mockConstructWebhookEvent.mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature for payload');
    });

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: JSON.stringify({ id: 'evt_forged', type: 'payment_intent.succeeded' }),
      headers: { 'stripe-signature': 't=123,v1=forged' },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('acknowledges duplicate webhook event cleanly via WebhookEvent unique constraint without re-processing', async () => {
    mockConstructWebhookEvent.mockReturnValue({
      id: 'evt_dup_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_1', amount: 20000, currency: 'try', metadata: {} } },
    });
    const duplicateErr = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    mockTx.webhookEvent.create.mockRejectedValue(duplicateErr);

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: '{}',
      headers: { 'stripe-signature': 't=123,v1=valid' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.duplicate).toBe(true);
    expect(mockTx.order.update).not.toHaveBeenCalled();
  });

  it('marks payment COMPLETED on payment_intent.succeeded while keeping status PENDING for kitchen consent, verifies amount, and NEVER double-counts stock', async () => {
    mockConstructWebhookEvent.mockReturnValue({
      id: 'evt_ok_1',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_ok_1',
          amount: 25000, // ₺250.00
          currency: 'try',
          metadata: { orderGroupId: 'grp_1' },
        },
      },
    });
    mockTx.webhookEvent.create.mockResolvedValue({ id: 'we_1' });
    mockTx.order.findMany.mockResolvedValue([
      {
        id: 'ord_1',
        orderNumber: 'RP-101',
        orderGroupId: 'grp_1',
        status: 'PENDING',
        paymentStatus: 'PROCESSING',
        total: 250,
        subtotal: 200,
        deliveryFee: 20,
        serviceFee: 10,
        tax: 16,
        tip: 4,
        discount: 0,
        deliveryType: 'DELIVERY',
        deliveryAddress: 'Cumhuriyet Cad. No:12',
        deliveryApartment: null,
        deliveryCity: 'Karabük',
        customer: { id: 'cust_1', name: 'Ali', email: 'ali@customer.com' },
        restaurant: { id: 'rest_1', name: 'Safranbolu', ownerId: 'owner_1', city: 'Karabük' },
        items: [{ name: 'Adana Kebap', quantity: 1, totalPrice: 200, menuItemId: 'm_1', nightlyRescueItemId: null }],
      },
    ]);

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: '{}',
      headers: { 'stripe-signature': 't=123,v1=valid' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord_1' },
        data: expect.objectContaining({
          paymentStatus: 'COMPLETED',
          status: 'PENDING',
        }),
      })
    );
    // Crucial: must NOT increment soldCount/quantityClaimed again in webhook!
    expect(mockTx.menuItem.update).not.toHaveBeenCalled();
    expect(mockTx.nightlyRescueItem.update).not.toHaveBeenCalled();
    expect(mockTx.notification.create).toHaveBeenCalledTimes(1);
    expect(mockSendOrderEmail).toHaveBeenCalledTimes(1);
  });

  it('releases reserved inventory on payment_intent.payment_failed', async () => {
    mockConstructWebhookEvent.mockReturnValue({
      id: 'evt_fail_1',
      type: 'payment_intent.payment_failed',
      data: {
        object: {
          id: 'pi_fail_1',
          amount: 15000,
          currency: 'try',
          last_payment_error: { message: 'Your card was declined.' },
          metadata: {},
        },
      },
    });
    mockTx.webhookEvent.create.mockResolvedValue({ id: 'we_2' });
    mockTx.order.findMany.mockResolvedValue([
      {
        id: 'ord_fail',
        orderNumber: 'RP-102',
        orderGroupId: 'grp_2',
        status: 'PENDING',
        paymentStatus: 'PROCESSING',
        total: 150,
        customerId: 'cust_1',
        restaurant: { city: 'Karabük', name: 'Safranbolu' },
        items: [
          { menuItemId: 'm_1', nightlyRescueItemId: null, quantity: 2 },
          { menuItemId: 'm_2', nightlyRescueItemId: 'res_1', quantity: 1 },
        ],
      },
    ]);

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: '{}',
      headers: { 'stripe-signature': 't=123,v1=valid' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockTx.menuItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm_1', soldCount: { gte: 2 } },
        data: { soldCount: { decrement: 2 } },
      })
    );
    expect(mockTx.nightlyRescueItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'res_1', quantityClaimed: { gte: 1 } },
        data: { quantityClaimed: { decrement: 1 } },
      })
    );
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord_fail' },
        data: expect.objectContaining({
          status: 'CANCELLED',
          paymentStatus: 'FAILED',
        }),
      })
    );
  });

  it('triggers real Stripe refund when customer self-cancels a paid CREDIT_CARD order', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_paid',
      orderNumber: 'RP-200',
      customerId: 'cust_1',
      status: 'CONFIRMED',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      paymentIntentId: 'pi_paid_1',
      total: 185,
      currency: 'TRY',
      restaurant: { ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [{ menuItemId: 'm_1', nightlyRescueItemId: null, quantity: 1 }],
    });
    mockRefundPayment.mockResolvedValue({
      refundId: 're_123',
      status: 'succeeded',
      amountTry: 185,
      currency: 'TRY',
    });
    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockTx.order.update.mockResolvedValue({
      id: 'ord_paid',
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
    });

    const { POST } = await import('@/app/api/orders/[orderId]/cancel/route');
    const req = new NextRequest('http://localhost:3000/api/orders/ord_paid/cancel', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Ordered by mistake' }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req, { params: Promise.resolve({ orderId: 'ord_paid' }) });
    expect(res.status).toBe(200);
    expect(mockRefundPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentIntentId: 'pi_paid_1',
        amountTry: 185,
      })
    );
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'CANCELLED',
          paymentStatus: 'REFUNDED',
        }),
      })
    );
  });

  it('refuses to confirm order when Stripe paid amount mismatches DB order total', async () => {
    mockConstructWebhookEvent.mockReturnValue({
      id: 'evt_mismatch_1',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_tamper',
          amount: 100, // ₺1.00 paid vs ₺250.00 expected!
          currency: 'try',
          metadata: { orderGroupId: 'grp_1' },
        },
      },
    });
    mockTx.webhookEvent.create.mockResolvedValue({ id: 'we_3' });
    mockTx.order.findMany.mockResolvedValue([
      {
        id: 'ord_tamper',
        orderNumber: 'RP-103',
        orderGroupId: 'grp_1',
        status: 'PENDING',
        paymentStatus: 'PROCESSING',
        total: 250,
        customer: { id: 'cust_1', name: 'Ali', email: 'ali@customer.com' },
        restaurant: { id: 'rest_1', name: 'Safranbolu', ownerId: 'owner_1', city: 'Karabük' },
        items: [],
      },
    ]);

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const req = new NextRequest('http://localhost:3000/api/webhooks/stripe', {
      method: 'POST',
      body: '{}',
      headers: { 'stripe-signature': 't=123,v1=valid' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockTx.order.update).not.toHaveBeenCalled();
    expect(mockSendOrderEmail).not.toHaveBeenCalled();
  });

  it('returns 503 for CREDIT_CARD checkout when Stripe keys are not configured without reserving stock', async () => {
    mockIsConfigured.mockReturnValue(false);
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
        deliveryType: 'PICKUP',
        paymentMethod: 'CREDIT_CARD',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates a Stripe PaymentIntent for CREDIT_CARD checkout and returns clientSecret', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockIsConfigured.mockReturnValue(true);
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'ali@customer.com', name: 'Ali', role: 'CUSTOMER' } });
    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      isActive: true,
      isApproved: true,
      deliveryFee: 20,
      minimumOrderAmount: 100,
    });
    mockTx.offer.findMany.mockResolvedValue([]);
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_1',
      name: 'Adana Kebap',
      price: 200,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_card_1' });
    mockTx.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_card_1',
      orderNumber: data.orderNumber,
      ...data,
    }));
    mockCreatePaymentIntent.mockResolvedValue({
      paymentIntentId: 'pi_live_123',
      clientSecret: 'pi_live_123_secret_abc',
      status: 'requires_payment_method',
      amountMinor: 22600,
      currency: 'TRY',
    });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
        deliveryType: 'PICKUP',
        paymentMethod: 'CREDIT_CARD',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.requiresPaymentAction).toBe(true);
    expect(json.clientSecret).toBe('pi_live_123_secret_abc');
    expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        amountTry: 226, // 200 + 10 service (5%) + 16 tax (8%)
        currency: 'try',
        idempotencyKey: 'checkout-grp_card_1',
      })
    );
    // Card orders must NOT send immediate kitchen notification or email before Stripe confirms payment
    expect(mockTx.notification.create).not.toHaveBeenCalled();
    expect(mockSendOrderEmail).not.toHaveBeenCalled();
  });
});
