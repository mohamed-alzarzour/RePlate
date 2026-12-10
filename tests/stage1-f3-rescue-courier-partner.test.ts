import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockIsConfigured = vi.fn().mockReturnValue(true);
const mockCreatePaymentIntent = vi.fn();
const mockCheckRateLimit = vi.fn().mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });
const mockEmitOrderEvent = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);

const mockTx = {
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), updateMany: vi.fn() },
  menuItemOption: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  offer: { findMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn() },
  orderGroup: { create: vi.fn(), update: vi.fn() },
  order: { create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  payment: { create: vi.fn() },
  courierProfile: { upsert: vi.fn(), update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  restaurant: { findFirst: vi.fn(), findUnique: vi.fn() },
  orderGroup: { findFirst: vi.fn() },
  order: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  nightlyRescueClaim: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  notification: { create: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args) }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIdentifier: () => '127.0.0.1',
}));
vi.mock('@/lib/payment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/payment')>();
  return {
    ...actual,
    paymentService: {
      isConfigured: () => mockIsConfigured(),
      createPaymentIntent: (...args: unknown[]) => mockCreatePaymentIntent(...args),
    },
  };
});
vi.mock('@/lib/services/order-status', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/order-status')>();
  return {
    ...actual,
    emitOrderEvent: (...args: unknown[]) => mockEmitOrderEvent(...args),
  };
});
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase F3 — Task 6: PIN-Verified Nightly Rescue (Delivery + Pickup) & Payment-Gated Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
    mockIsConfigured.mockReturnValue(true);
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
    mockTx.menuItemOption.findMany.mockResolvedValue([]);
    mockTx.offer.findMany.mockResolvedValue([]);
    mockPrisma.orderGroup.findFirst.mockResolvedValue(null);
  });

  it('hides handoffPin/pickupCodes on unpaid CREDIT_CARD rescue checkout (PROCESSING) and rejects PENDING unpaid claim in verify-pickup', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      timezone: 'Europe/Istanbul',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 50,
      paymentMethods: ['CASH', 'CREDIT_CARD'],
      operatingHours: [],
    });
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_r1',
      name: 'Rescue Surprise Box',
      price: 180,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    mockTx.nightlyRescueItem.findFirst.mockResolvedValue({
      id: 'resc_1',
      rescuePrice: 80,
      quantityAvailable: 5,
      quantityClaimed: 1,
    });
    mockTx.nightlyRescueItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_r1' });
    mockTx.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_r1',
      orderNumber: data.orderNumber,
      ...data,
    }));
    mockCreatePaymentIntent.mockResolvedValue({
      paymentIntentId: 'pi_resc_1',
      clientSecret: 'pi_resc_1_sec',
      status: 'requires_payment_method',
      amountMinor: 9040,
      currency: 'TRY',
    });

    const { POST: checkoutPost } = await import('@/app/api/checkout/route');
    const res = await checkoutPost(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [
            { menuItemId: 'item_r1', restaurantId: 'rest_1', nightlyRescueItemId: 'resc_1', quantity: 1 },
          ],
          deliveryType: 'PICKUP',
          paymentMethod: 'CREDIT_CARD',
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    // Crucial: Order stores handoffPin in DB, but API response MUST withhold pickupCodes while paymentStatus=PROCESSING!
    const createdOrderData = mockTx.order.create.mock.calls[0][0].data;
    expect(createdOrderData.handoffPin).toMatch(/^RP-\d{6}$/);
    expect(json.pickupCodes).toEqual([]);

    // Now test POST /api/restaurant/rescue/verify-pickup rejects PENDING (unpaid) claim with 400
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.nightlyRescueClaim.findFirst.mockResolvedValue({
      id: 'cl_pending',
      pickupCode: 'RP-123456',
      status: 'PENDING',
      quantity: 1,
      totalPrice: 80,
      userId: 'cust_1',
      orderId: 'ord_r1',
      user: { name: 'Ali' },
      rescueItem: {
        menuItem: { name: 'Rescue Surprise Box' },
        restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      },
    });

    const { POST: verifyPost } = await import('@/app/api/restaurant/rescue/verify-pickup/route');
    const resPending = await verifyPost(
      new NextRequest('http://localhost:3000/api/restaurant/rescue/verify-pickup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pickupCode: 'RP-123456' }),
      })
    );
    expect(resPending.status).toBe(400);
    expect((await resPending.json()).error).toMatch(/payment|unpaid|pending/i);
  });

  it('requires valid customer handoffPin in PATCH /api/courier/orders/[id]/status for DELIVERY rescue orders (400 missing/wrong, 200 valid)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    const rescueDeliveryOrder = {
      id: 'ord_resc_deliv',
      orderNumber: 'RP-RD1',
      orderGroupId: 'grp_rd1',
      customerId: 'cust_1',
      courierId: 'cour_1',
      status: 'ON_THE_WAY',
      deliveryType: 'DELIVERY',
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
      isRescueOrder: true,
      handoffPin: 'RP-654321',
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
    };

    const { PATCH } = await import('@/app/api/courier/orders/[id]/status/route');

    // 1. Missing PIN -> 400
    mockPrisma.order.findUnique.mockResolvedValueOnce(rescueDeliveryOrder);
    const resMissing = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_resc_deliv/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'DELIVERED' }),
      }),
      { params: Promise.resolve({ id: 'ord_resc_deliv' }) }
    );
    expect(resMissing.status).toBe(400);
    expect((await resMissing.json()).error).toMatch(/PIN/i);

    // 2. Wrong PIN -> 400
    mockPrisma.order.findUnique.mockResolvedValueOnce(rescueDeliveryOrder);
    const resWrong = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_resc_deliv/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'DELIVERED', handoffPin: '000000' }),
      }),
      { params: Promise.resolve({ id: 'ord_resc_deliv' }) }
    );
    expect(resWrong.status).toBe(400);
    expect((await resWrong.json()).error).toMatch(/PIN|incorrect|invalid/i);

    // 3. Matching PIN (without RP- prefix) -> 200, completes order & marks rescue claims PICKED_UP
    mockPrisma.order.findUnique.mockResolvedValueOnce(rescueDeliveryOrder);
    mockTx.order.update.mockResolvedValue({ id: 'ord_resc_deliv', status: 'DELIVERED' });
    mockTx.order.findMany.mockResolvedValue([{ status: 'DELIVERED' }]);

    const resValid = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_resc_deliv/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'DELIVERED', handoffPin: '654321' }),
      }),
      { params: Promise.resolve({ id: 'ord_resc_deliv' }) }
    );
    expect(resValid.status).toBe(200);
    expect(mockTx.nightlyRescueClaim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: 'ord_resc_deliv', status: { in: ['PENDING', 'CONFIRMED'] } },
        data: expect.objectContaining({ status: 'PICKED_UP' }),
      })
    );
  });

  it('GET /api/restaurant/orders excludes unpaid paymentStatus=PROCESSING card drafts', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findFirst.mockResolvedValue({ id: 'rest_1' });
    mockPrisma.order.findMany.mockResolvedValue([]);

    const { GET } = await import('@/app/api/restaurant/orders/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/restaurant/orders'));
    expect(res.status).toBe(200);
    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          restaurantId: 'rest_1',
          paymentStatus: { not: 'PROCESSING' },
        }),
      })
    );
  });

  it('GET /api/restaurant/rescue/verify-pickup never leaks plaintext pickupCode in response', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.nightlyRescueClaim.findMany.mockResolvedValue([
      {
        id: 'cl_1',
        pickupCode: 'RP-987654',
        status: 'CONFIRMED',
        quantity: 1,
        totalPrice: 75,
        orderId: 'ord_1',
        pickedUpAt: null,
        claimedAt: new Date(),
        user: { name: 'Ali', phone: '+905551112233' },
        order: { orderNumber: 'RP-O1', deliveryType: 'PICKUP', currency: 'TRY' },
        rescueItem: {
          pickupWindowEnd: new Date(),
          menuItem: { name: 'Pide Rescue', imageUrl: null },
          restaurant: { id: 'rest_1', name: 'Safranbolu' },
        },
      },
    ]);

    const { GET } = await import('@/app/api/restaurant/rescue/verify-pickup/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/restaurant/rescue/verify-pickup'));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.claims).toHaveLength(1);
    // Plaintext PIN must NEVER appear anywhere in GET response!
    expect(JSON.stringify(json)).not.toContain('987654');
    expect(json.claims[0].pickupCode).toBeUndefined();
  });
});
