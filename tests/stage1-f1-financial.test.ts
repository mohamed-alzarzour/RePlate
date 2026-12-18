import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });
const mockIsConfigured = vi.fn().mockReturnValue(true);
const mockConstructWebhookEvent = vi.fn();
const mockCreatePaymentIntent = vi.fn();
const mockRefundPayment = vi.fn();
const mockCancelPaymentIntent = vi.fn();
const mockCheckRateLimit = vi.fn().mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
const mockRequireAdmin = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockEmitOrderEvent = vi.fn();

const mockTx = {
  webhookEvent: { create: vi.fn() },
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  menuItemOption: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { create: vi.fn(), updateMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  offer: { findMany: vi.fn() },
  orderGroup: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
  order: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  payment: { create: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn() },
  coupon: { findUnique: vi.fn() },
  couponUsage: { count: vi.fn() },
  orderGroup: { findFirst: vi.fn(), update: vi.fn() },
  order: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  menuItem: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args) }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIdentifier: () => '127.0.0.1',
}));
vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: () => mockRequireAdmin(),
  requireOperationalAdmin: () => ({ ok: true }),
  canAdminAccessCity: () => true,
}));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/lib/services/order-status', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/order-status')>();
  return {
    ...actual,
    emitOrderEvent: (...args: unknown[]) => mockEmitOrderEvent(...args),
  };
});
vi.mock('@/lib/payment', () => ({
  PaymentConfigurationError: class PaymentConfigurationError extends Error {},
  toStripeMinorUnits: (amt: number) => Math.round((amt + Number.EPSILON) * 100),
  fromStripeMinorUnits: (minor: number) => Math.round(minor) / 100,
  paymentService: {
    isConfigured: () => mockIsConfigured(),
    constructWebhookEvent: (...args: unknown[]) => mockConstructWebhookEvent(...args),
    createPaymentIntent: (...args: unknown[]) => mockCreatePaymentIntent(...args),
    refundPayment: (...args: unknown[]) => mockRefundPayment(...args),
    cancelPaymentIntent: (...args: unknown[]) => mockCancelPaymentIntent(...args),
  },
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({ prisma: mockPrisma, default: mockPrisma }));

describe('Phase F1 — Task 2: Cart Coupon Contract & Atomic Coupon Release', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
    mockIsConfigured.mockReturnValue(true);
  });

  it('POST /api/coupons/validate returns discount, coupon.discountAmount, and coupon.minOrderAmount for subtotal (and cartTotal alias)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', role: 'CUSTOMER' } });
    mockPrisma.coupon.findUnique.mockResolvedValue({
      id: 'cpn_1',
      code: 'SAVE20',
      discountType: 'PERCENT',
      value: 20,
      isActive: true,
      expirationDate: new Date(Date.now() + 86_400_000),
      usageLimit: 50,
      usedCount: 2,
      maxUsesPerUser: 1,
      minOrderAmount: 100,
      region: 'Turkey',
      currency: 'TRY',
    });
    mockPrisma.couponUsage.count.mockResolvedValue(0);

    const { POST } = await import('@/app/api/coupons/validate/route');

    // Modern subtotal payload with matching city inside Turkey & currency TRY
    const res1 = await POST(
      new NextRequest('http://localhost:3000/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: 'save20', subtotal: 250, region: 'Karabük', currency: 'TRY' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res1.status).toBe(200);
    const json1 = await res1.json();
    expect(json1.valid).toBe(true);
    expect(json1.discount).toBe(50);
    expect(json1.coupon.discountAmount).toBe(50);
    expect(json1.coupon.minOrderAmount).toBe(100);
    expect(json1.coupon.region).toBe('Turkey');
    expect(json1.coupon.currency).toBe('TRY');

    // Legacy cartTotal alias still tolerated
    const res2 = await POST(
      new NextRequest('http://localhost:3000/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: 'SAVE20', cartTotal: 200 }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res2.status).toBe(200);
    const json2 = await res2.json();
    expect(json2.discount).toBe(40);
    expect(json2.coupon.discountAmount).toBe(40);
  });

  it('POST /api/coupons/validate rejects region-mismatched and currency-mismatched coupons with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', role: 'CUSTOMER' } });
    mockPrisma.coupon.findUnique.mockResolvedValue({
      id: 'cpn_tr',
      code: 'TRONLY50',
      discountType: 'FIXED',
      value: 50,
      isActive: true,
      expirationDate: new Date(Date.now() + 86_400_000),
      usageLimit: 50,
      usedCount: 0,
      maxUsesPerUser: 1,
      minOrderAmount: 100,
      region: 'Turkey',
      currency: 'TRY',
    });
    mockPrisma.couponUsage.count.mockResolvedValue(0);

    const { POST } = await import('@/app/api/coupons/validate/route');

    // Wrong region
    const resRegion = await POST(
      new NextRequest('http://localhost:3000/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: 'TRONLY50', subtotal: 200, region: 'Tunis', currency: 'TRY' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resRegion.status).toBe(400);
    const jsonRegion = await resRegion.json();
    expect(jsonRegion.valid).toBe(false);
    expect(jsonRegion.error.toLowerCase()).toContain('region');

    // Wrong currency
    const resCurrency = await POST(
      new NextRequest('http://localhost:3000/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: 'TRONLY50', subtotal: 200, region: 'Karabük', currency: 'TND' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resCurrency.status).toBe(400);
    const jsonCurrency = await resCurrency.json();
    expect(jsonCurrency.valid).toBe(false);
    expect(jsonCurrency.error).toContain('TRY');
  });

  it('releaseOrderInventory deletes CouponUsage rows and decrements Coupon.usedCount atomically', async () => {
    const { releaseOrderInventory } = await import('@/lib/services/order-inventory');
    mockTx.couponUsage.findMany.mockResolvedValue([{ id: 'cu_1', couponId: 'cpn_1' }]);
    mockTx.couponUsage.deleteMany.mockResolvedValue({ count: 1 });
    mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });

    await releaseOrderInventory(
      mockTx as unknown as Parameters<typeof releaseOrderInventory>[0],
      'ord_1',
      [{ menuItemId: 'item_1', nightlyRescueItemId: null, quantity: 2 }],
      'Customer cancelled',
      new Date(),
      { couponId: 'cpn_1' }
    );

    expect(mockTx.menuItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'item_1', soldCount: { gte: 2 } },
        data: { soldCount: { decrement: 2 } },
      })
    );
    expect(mockTx.couponUsage.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['cu_1'] } },
    });
    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith({
      where: { id: 'cpn_1', usedCount: { gte: 1 } },
      data: { usedCount: { decrement: 1 } },
    });
  });

  it('POST /api/checkout Stripe init-failure rollback releases coupon usage and sets OrderGroup.status = CANCELLED', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 50,
    });
    mockTx.offer.findMany.mockResolvedValue([]);
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_1',
      name: 'Kebap',
      price: 200,
      isAvailable: true,
      maxDailyQuantity: 20,
      soldCount: 1,
    });
    mockTx.menuItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.coupon.findUnique.mockResolvedValue({
      id: 'cpn_1',
      code: 'SAVE10',
      discountType: 'PERCENT',
      value: 10,
      isActive: true,
      expirationDate: new Date(Date.now() + 86_400_000),
      usageLimit: 10,
      usedCount: 1,
      maxUsesPerUser: 1,
      minOrderAmount: 50,
      region: null,
      currency: null,
    });
    mockTx.couponUsage.count.mockResolvedValue(0);
    mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_fail_1' });
    mockTx.order.create.mockResolvedValue({ id: 'ord_fail_1', orderNumber: 'RP-FAIL-1' });
    mockCreatePaymentIntent.mockRejectedValue(new Error('Stripe timeout'));
    mockTx.couponUsage.findMany.mockResolvedValue([{ id: 'cu_fail', couponId: 'cpn_1' }]);
    mockTx.couponUsage.deleteMany.mockResolvedValue({ count: 1 });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
        deliveryType: 'PICKUP',
        paymentMethod: 'CREDIT_CARD',
        couponCode: 'SAVE10',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(502);
    expect(mockTx.couponUsage.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['cu_fail'] } },
    });
    expect(mockTx.coupon.updateMany).toHaveBeenCalledWith({
      where: { id: 'cpn_1', usedCount: { gte: 1 } },
      data: { usedCount: { decrement: 1 } },
    });
    expect(mockTx.orderGroup.update).toHaveBeenCalledWith({
      where: { id: 'grp_fail_1' },
      data: { status: 'CANCELLED' },
    });
  });
});

describe('Phase F1 — Task 3: Unified Cancel-with-Refund, Sibling Refund Isolation & Checkout Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
    mockIsConfigured.mockReturnValue(true);
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockTx.menuItemOption.findMany.mockResolvedValue([]);
  });

  it('charge.refunded webhook with refund.metadata.orderId refunds ONLY ord_A and leaves sibling ord_B untouched', async () => {
    mockConstructWebhookEvent.mockReturnValue({
      id: 'evt_partial_grp_1',
      type: 'charge.refunded',
      data: {
        object: {
          id: 'ch_grp_1',
          payment_intent: 'pi_grp_1',
          amount: 30000,
          amount_refunded: 12000,
          refunded: false,
          currency: 'try',
          refunds: {
            data: [
              {
                id: 're_ord_a',
                amount: 12000,
                status: 'succeeded',
                metadata: { orderId: 'ord_A', orderGroupId: 'grp_1' },
              },
            ],
          },
        },
      },
    });
    mockTx.webhookEvent.create.mockResolvedValue({ id: 'we_p1' });
    mockTx.order.findMany.mockResolvedValue([
      {
        id: 'ord_A',
        orderNumber: 'RP-A',
        orderGroupId: 'grp_1',
        customerId: 'cust_1',
        status: 'CANCELLED',
        paymentStatus: 'COMPLETED',
        total: 120,
        refundedAmount: 0,
        restaurant: { name: 'Restaurant A', city: 'Karabük' },
      },
      {
        id: 'ord_B',
        orderNumber: 'RP-B',
        orderGroupId: 'grp_1',
        customerId: 'cust_1',
        status: 'CONFIRMED',
        paymentStatus: 'COMPLETED',
        total: 180,
        refundedAmount: 0,
        restaurant: { name: 'Restaurant B', city: 'Karabük' },
      },
    ]);
    mockTx.payment.findFirst.mockResolvedValue(null);

    const { POST } = await import('@/app/api/webhooks/stripe/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/webhooks/stripe', {
        method: 'POST',
        body: '{}',
        headers: { 'stripe-signature': 't=123,v1=valid' },
      })
    );

    expect(res.status).toBe(200);
    // ord_A MUST be updated to REFUNDED with refundedAmount: 120
    expect(mockTx.order.update).toHaveBeenCalledTimes(1);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord_A' },
        data: expect.objectContaining({
          paymentStatus: 'REFUNDED',
          refundedAmount: 120,
        }),
      })
    );
    // Sibling ord_B MUST NEVER be touched!
    const updatedIds = mockTx.order.update.mock.calls.map((c) => c[0]?.where?.id);
    expect(updatedIds).not.toContain('ord_B');
  });

  it('restaurant cancelling a paid Stripe order auto-refunds Stripe, clears pre-pickup courier, notifies courier & customer, and emits SSE', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_rest_paid',
      orderNumber: 'RP-R1',
      orderGroupId: 'grp_r1',
      customerId: 'cust_1',
      courierId: 'cour_1',
      restaurantId: 'rest_1',
      status: 'CONFIRMED',
      deliveryType: 'DELIVERY',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      paymentIntentId: 'pi_r1',
      total: 150,
      refundedAmount: 0,
      currency: 'TRY',
      couponId: null,
      customer: { id: 'cust_1', name: 'Ali' },
      restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [{ menuItemId: 'm_1', nightlyRescueItemId: null, quantity: 1 }],
    });
    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockRefundPayment.mockResolvedValue({
      refundId: 're_rest_1',
      status: 'succeeded',
      amountTry: 150,
      currency: 'TRY',
    });
    mockTx.order.update.mockResolvedValue({
      id: 'ord_rest_paid',
      orderNumber: 'RP-R1',
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      courierId: null,
    });
    mockTx.order.findMany.mockResolvedValue([{ status: 'CANCELLED' }]);

    const { PATCH } = await import('@/app/api/restaurant/orders/[id]/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/restaurant/orders/ord_rest_paid', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CANCELLED', note: 'Item out of stock' }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'ord_rest_paid' }) }
    );

    expect(res.status).toBe(200);
    expect(mockRefundPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentIntentId: 'pi_r1',
        amountTry: 150,
        metadata: expect.objectContaining({ orderId: 'ord_rest_paid' }),
      })
    );
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord_rest_paid' },
        data: expect.objectContaining({
          paymentStatus: 'REFUNDED',
          refundedAmount: 150,
          courierId: null,
        }),
      })
    );
    // Notifications sent to BOTH customer AND released pre-pickup courier
    const notifiedUserIds = mockTx.notification.create.mock.calls.map((c) => c[0]?.data?.userId);
    expect(notifiedUserIds).toContain('cust_1');
    expect(notifiedUserIds).toContain('cour_1');
    expect(mockEmitOrderEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'status_updated', orderId: 'ord_rest_paid', status: 'CANCELLED' })
    );
  });

  it('POST /api/checkout rejects APPLE_PAY, closed operatingHours, disallowed paymentMethods, missing required options, and deduplicates Idempotency-Key', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    const { POST } = await import('@/app/api/checkout/route');

    // 1. Rejects APPLE_PAY with 400
    const resApple = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'APPLE_PAY',
        }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resApple.status).toBe(400);
    expect((await resApple.json()).error).toMatch(/not enabled/i);

    // 2. Deduplicates repeated Idempotency-Key cleanly without running checkout transaction
    mockPrisma.orderGroup.findFirst.mockResolvedValueOnce({
      id: 'grp_idem_1',
      customerId: 'cust_1',
      totalAmount: 180,
      status: 'PENDING',
      orders: [{ id: 'ord_idem_1', orderNumber: 'RP-IDEM-1', paymentStatus: 'PENDING', total: 180 }],
    });
    const resIdem = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CASH',
        }),
        headers: { 'content-type': 'application/json', 'idempotency-key': 'idem-key-xyz-123' },
      })
    );
    expect(resIdem.status).toBe(200);
    const jsonIdem = await resIdem.json();
    expect(jsonIdem.deduplicated).toBe(true);
    expect(jsonIdem.orderIds).toEqual(['ord_idem_1']);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();

    // 3. Rejects restaurant closed according to operatingHours
    mockPrisma.orderGroup.findFirst.mockResolvedValue(null);
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_closed',
      name: 'Closed Bistro',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 50,
      paymentMethods: ['CASH', 'CREDIT_CARD'],
      operatingHours: [
        'SUNDAY',
        'MONDAY',
        'TUESDAY',
        'WEDNESDAY',
        'THURSDAY',
        'FRIDAY',
        'SATURDAY',
      ].map((dayOfWeek) => ({ dayOfWeek, openTime: '09:00', closeTime: '17:00', isClosed: true })),
    });
    const resClosed = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_closed', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CASH',
        }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resClosed.status).toBe(400);
    expect((await resClosed.json()).error).toMatch(/operating hours/i);

    // 4. Rejects disallowed paymentMethod (restaurant only accepts CASH, customer picks CREDIT_CARD)
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_cash_only',
      name: 'Cash Kebap',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 50,
      paymentMethods: ['CASH'],
      operatingHours: [],
    });
    const resPayMethod = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_cash_only', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CREDIT_CARD',
        }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resPayMethod.status).toBe(400);
    expect((await resPayMethod.json()).error).toMatch(/does not accept/i);

    // 5. Rejects missing required MenuItemOption choice
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_opt',
      name: 'Burger Lab',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 50,
      paymentMethods: ['CASH'],
      operatingHours: [],
    });
    mockTx.offer.findMany.mockResolvedValue([]);
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_burger',
      name: 'Smash Burger',
      price: 180,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    mockTx.menuItemOption.findMany.mockResolvedValue([
      { id: 'opt_cook', name: 'Doneness', isRequired: true, minSelect: 1, maxSelect: 1 },
    ]);
    const resReqOpt = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: [{ menuItemId: 'item_burger', restaurantId: 'rest_opt', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CASH',
        }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resReqOpt.status).toBe(400);
    expect((await resReqOpt.json()).error).toMatch(/Doneness/i);
  });

  it('POST /api/admin reactivate_order blocks FAILED/PROCESSING card orders, re-reserves stock, and restores rescue claims', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: { adminId: 'adm_city', adminTier: 'CITY', isGlobal: false, adminJurisdiction: ['Karabük'] },
    });
    const { POST } = await import('@/app/api/admin/route');

    // 1. Rejects paymentStatus = FAILED
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_failed_card',
      orderNumber: 'RP-FAIL',
      orderGroupId: 'grp_1',
      status: 'CANCELLED',
      paymentStatus: 'FAILED',
      total: 120,
      customerId: 'cust_1',
      customer: { id: 'cust_1', name: 'Ali' },
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
      items: [],
    });
    const resFailed = await POST(
      new NextRequest('http://localhost:3000/api/admin', {
        method: 'POST',
        body: JSON.stringify({ action: 'reactivate_order', id: 'ord_failed_card' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resFailed.status).toBe(400);
    expect((await resFailed.json()).error).toMatch(/unpaid|failed/i);

    // 2. Re-reserves stock & restores NightlyRescueClaim on valid reactivation
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_resc_canc',
      orderNumber: 'RP-RESC',
      orderGroupId: 'grp_2',
      status: 'CANCELLED',
      paymentStatus: 'COMPLETED',
      total: 100,
      customerId: 'cust_1',
      customer: { id: 'cust_1', name: 'Ali' },
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
      items: [
        { menuItemId: 'm_1', nightlyRescueItemId: null, quantity: 2 },
        { menuItemId: 'm_2', nightlyRescueItemId: 'resc_1', quantity: 1 },
      ],
    });
    mockTx.menuItem.findUnique.mockResolvedValue({
      id: 'm_1',
      name: 'Kebap',
      isAvailable: true,
      maxDailyQuantity: 10,
      soldCount: 3,
    });
    mockTx.menuItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.nightlyRescueItem.findUnique.mockResolvedValue({
      id: 'resc_1',
      status: 'ACTIVE',
      quantityAvailable: 5,
      quantityClaimed: 2,
      listingEndTime: new Date(Date.now() + 3600_000),
    });
    mockTx.nightlyRescueItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.order.update.mockResolvedValue({
      id: 'ord_resc_canc',
      orderNumber: 'RP-RESC',
      status: 'CONFIRMED',
      total: 100,
    });
    mockTx.order.findMany.mockResolvedValue([{ status: 'CONFIRMED' }]);

    const resOk = await POST(
      new NextRequest('http://localhost:3000/api/admin', {
        method: 'POST',
        body: JSON.stringify({ action: 'reactivate_order', id: 'ord_resc_canc', reason: 'Restored' }),
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(resOk.status).toBe(200);
    expect(mockTx.menuItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm_1', soldCount: { lte: 8 } },
        data: { soldCount: { increment: 2 } },
      })
    );
    expect(mockTx.nightlyRescueClaim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: 'ord_resc_canc', status: 'CANCELLED' },
        data: expect.objectContaining({ status: 'CONFIRMED' }),
      })
    );
  });

  it('POST /api/orders/[orderId]/cancel uses atomic conditional lock and returns 409 without refunding Stripe when race lost', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_race',
      orderNumber: 'RP-RACE',
      orderGroupId: 'grp_race',
      customerId: 'cust_1',
      restaurantId: 'rest_1',
      status: 'CONFIRMED',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      paymentIntentId: 'pi_race',
      total: 140,
      refundedAmount: 0,
      currency: 'TRY',
      couponId: null,
      restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [{ menuItemId: 'm_1', nightlyRescueItemId: null, quantity: 1 }],
    });
    // Simulate concurrent restaurant update to PREPARING winning the DB row first
    mockTx.order.updateMany.mockResolvedValue({ count: 0 });

    const { POST } = await import('@/app/api/orders/[orderId]/cancel/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/orders/ord_race/cancel', {
        method: 'POST',
        body: JSON.stringify({ reason: 'Changed mind' }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ orderId: 'ord_race' }) }
    );

    expect(res.status).toBe(409);
    expect(mockRefundPayment).not.toHaveBeenCalled();
  });

  it('POST /api/orders/[orderId]/reorder drops deleted option choices and refreshes live option prices', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_hist',
      customerId: 'cust_1',
      restaurant: {
        id: 'rest_1',
        name: 'Burger Lab',
        slug: 'burger-lab',
        city: 'Karabük',
        isActive: true,
        isApproved: true,
        deliveryFee: 20,
        minimumOrderAmount: 80,
      },
      items: [
        {
          menuItemId: 'item_1',
          name: 'Smash Burger',
          quantity: 1,
          selectedOptions: [
            { optionId: 'opt_1', optionName: 'Cheese', choiceId: 'ch_live', choiceName: 'Cheddar', priceAdd: 10 },
            { optionId: 'opt_2', optionName: 'Old Sauce', choiceId: 'ch_deleted', choiceName: 'Removed', priceAdd: 5 },
          ],
          specialInstructions: null,
        },
      ],
    });
    mockPrisma.menuItem.findMany.mockResolvedValue([
      { id: 'item_1', name: 'Smash Burger', price: 190, imageUrl: null, maxDailyQuantity: null, soldCount: 0 },
    ]);
    mockPrisma.menuItemOptionChoice.findMany.mockResolvedValue([
      {
        id: 'ch_live',
        name: 'Aged Cheddar',
        priceAdd: 25,
        option: { id: 'opt_1', name: 'Cheese', menuItemId: 'item_1' },
      },
    ]);

    const { POST } = await import('@/app/api/orders/[orderId]/reorder/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/orders/ord_hist/reorder', { method: 'POST' }),
      { params: Promise.resolve({ orderId: 'ord_hist' }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    // Deleted choice ch_deleted dropped; ch_live refreshed with updated name & priceAdd=25
    expect(json.items[0].selectedOptions).toEqual([
      {
        optionId: 'opt_1',
        optionName: 'Cheese',
        choiceId: 'ch_live',
        choiceName: 'Aged Cheddar',
        priceAdd: 25,
      },
    ]);
  });

  it('PATCH /api/restaurant/orders/[id] enforces deliveryType state transitions (blocks DELIVERY -> DELIVERED by restaurant and PICKUP -> ON_THE_WAY)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    const { PATCH } = await import('@/app/api/restaurant/orders/[id]/route');

    // Restaurant cannot jump DELIVERY order straight from READY_FOR_PICKUP to DELIVERED
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_deliv',
      orderNumber: 'RP-D1',
      status: 'READY_FOR_PICKUP',
      deliveryType: 'DELIVERY',
      restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [],
    });
    const resDeliv = await PATCH(
      new NextRequest('http://localhost:3000/api/restaurant/orders/ord_deliv', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'DELIVERED' }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'ord_deliv' }) }
    );
    expect(resDeliv.status).toBe(400);

    // PICKUP order cannot enter ON_THE_WAY
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_pick',
      orderNumber: 'RP-P1',
      status: 'READY_FOR_PICKUP',
      deliveryType: 'PICKUP',
      restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [],
    });
    const resPick = await PATCH(
      new NextRequest('http://localhost:3000/api/restaurant/orders/ord_pick', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ON_THE_WAY' }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'ord_pick' }) }
    );
    expect(resPick.status).toBe(400);
  });
});
