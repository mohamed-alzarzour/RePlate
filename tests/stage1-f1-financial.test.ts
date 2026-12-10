import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });
const mockIsConfigured = vi.fn().mockReturnValue(true);
const mockCreatePaymentIntent = vi.fn();
const mockRefundPayment = vi.fn();
const mockCancelPaymentIntent = vi.fn();
const mockCheckRateLimit = vi.fn().mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });

const mockTx = {
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  menuItemOption: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { create: vi.fn(), updateMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
  offer: { findMany: vi.fn() },
  orderGroup: { create: vi.fn(), update: vi.fn(), findFirst: vi.fn() },
  order: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
  payment: { create: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  coupon: { findUnique: vi.fn() },
  couponUsage: { count: vi.fn() },
  orderGroup: { findFirst: vi.fn(), update: vi.fn() },
  order: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  menuItem: { findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args) }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIdentifier: () => '127.0.0.1',
}));
vi.mock('@/lib/payment', () => ({
  PaymentConfigurationError: class PaymentConfigurationError extends Error {},
  paymentService: {
    isConfigured: () => mockIsConfigured(),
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
