import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockIsConfigured = vi.fn().mockReturnValue(true);
const mockCreatePaymentIntent = vi.fn();
const mockCheckRateLimit = vi.fn().mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });
const mockEmitOrderEvent = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);

const mockCancelOrderWithRefund = vi.fn();

const mockTx = {
  restaurant: { findUnique: vi.fn(), update: vi.fn() },
  menuItem: { findFirst: vi.fn(), updateMany: vi.fn() },
  menuItemOption: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn(), create: vi.fn(), count: vi.fn() },
  nightlyRescueClaim: { create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  offer: { findMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn() },
  orderGroup: { create: vi.fn(), update: vi.fn() },
  order: { create: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  orderStatusHistory: { create: vi.fn() },
  payment: { create: vi.fn() },
  courierProfile: { upsert: vi.fn(), update: vi.fn() },
  courierApplication: { update: vi.fn(), create: vi.fn() },
  courierApplicationMessage: { create: vi.fn() },
  user: { update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  restaurant: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  orderGroup: { findFirst: vi.fn() },
  order: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  nightlyRescueItem: { findMany: vi.fn(), updateMany: vi.fn(), groupBy: vi.fn(), count: vi.fn() },
  nightlyRescueClaim: { findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  favorite: { findMany: vi.fn() },
  menuItem: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), delete: vi.fn(), count: vi.fn() },
  modificationRequest: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  offer: { findUnique: vi.fn(), update: vi.fn() },
  verificationToken: { deleteMany: vi.fn() },
  systemSetting: { findUnique: vi.fn(), upsert: vi.fn() },
  courierProfile: { upsert: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  courierApplication: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), groupBy: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn(), findMany: vi.fn() },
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
vi.mock('@/lib/services/order-cancellation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/order-cancellation')>();
  return {
    ...actual,
    cancelOrderWithRefund: (...args: unknown[]) => mockCancelOrderWithRefund(...args),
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
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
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

describe('Phase F3 — Task 7A: Courier City Isolation, Disputes & Appeal Reliability', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('scopes GET /api/courier/available-orders strictly by courierProfile.city and exposes isRescueOrder/currency', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.courierProfile.upsert.mockResolvedValue({
      userId: 'cour_1',
      city: 'Karabük',
      isAvailable: true,
      vehicleType: 'MOTORCYCLE',
    });
    const now = new Date();
    mockPrisma.order.findMany
      .mockResolvedValueOnce([
        {
          id: 'ord_kbk',
          orderNumber: 'RP-KBK',
          status: 'READY_FOR_PICKUP',
          total: 120,
          currency: 'TRY',
          tip: 10,
          deliveryFee: 20,
          isRescueOrder: true,
          paymentMethod: 'CASH',
          paymentStatus: 'PENDING',
          deliveryAddress: '100. Yıl',
          deliveryApartment: null,
          deliveryCity: 'Karabük',
          deliveryLatitude: null,
          deliveryLongitude: null,
          deliveryInstructions: null,
          createdAt: now,
          restaurant: {
            id: 'r1',
            name: 'Safranbolu',
            address: 'Merkez',
            city: 'Karabük',
            latitude: 41.2,
            longitude: 32.6,
            phone: null,
          },
          items: [{ id: 'i1', name: 'Rescue Box', quantity: 1 }],
        },
        {
          id: 'ord_ist',
          orderNumber: 'RP-IST',
          status: 'READY_FOR_PICKUP',
          total: 200,
          currency: 'TRY',
          tip: 0,
          deliveryFee: 30,
          isRescueOrder: false,
          paymentMethod: 'CREDIT_CARD',
          paymentStatus: 'COMPLETED',
          deliveryAddress: 'Kadıköy',
          deliveryApartment: null,
          deliveryCity: 'Istanbul',
          deliveryLatitude: null,
          deliveryLongitude: null,
          deliveryInstructions: null,
          createdAt: now,
          restaurant: {
            id: 'r2',
            name: 'Istanbul Doner',
            address: 'Kadıköy',
            city: 'Istanbul',
            latitude: 41.0,
            longitude: 29.0,
            phone: null,
          },
          items: [{ id: 'i2', name: 'Doner', quantity: 1 }],
        },
      ])
      .mockResolvedValueOnce([]);
    mockPrisma.order.count.mockResolvedValue(2);

    const { GET } = await import('@/app/api/courier/available-orders/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.availableOrders).toHaveLength(1);
    expect(json.availableOrders[0].id).toBe('ord_kbk');
    expect(json.availableOrders[0].isRescueOrder).toBe(true);
    expect(json.availableOrders[0].currency).toBe('TRY');
    expect(json.availableOrders[0].handoffPin).toBeUndefined();
  });

  it('enforces city matching, online status, active order cap (3), courierAssignedAt, and never overwrites courierProfile.city on accept', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', name: 'Ali', role: 'COURIER' } });
    const { POST } = await import('@/app/api/courier/orders/[id]/accept/route');

    // 1. Offline courier -> 400
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      isAvailable: false,
    });
    const resOffline = await POST(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_1/accept', { method: 'POST' }),
      { params: Promise.resolve({ id: 'ord_1' }) }
    );
    expect(resOffline.status).toBe(400);

    // 2. Cross-city order -> 403
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      isAvailable: true,
    });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_ist',
      deliveryType: 'DELIVERY',
      deliveryCity: 'Istanbul',
      restaurant: { id: 'r2', name: 'Istanbul Cafe', city: 'Istanbul' },
    });
    const resCrossCity = await POST(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_ist/accept', { method: 'POST' }),
      { params: Promise.resolve({ id: 'ord_ist' }) }
    );
    expect(resCrossCity.status).toBe(403);

    // 3. Concurrent cap >= 3 -> 409
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      isAvailable: true,
    });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_kbk',
      deliveryType: 'DELIVERY',
      deliveryCity: 'Karabük',
      restaurant: { id: 'r1', name: 'Karabuk Kebab', city: 'Karabük' },
    });
    mockPrisma.order.count.mockResolvedValueOnce(3);
    const resCap = await POST(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_kbk/accept', { method: 'POST' }),
      { params: Promise.resolve({ id: 'ord_kbk' }) }
    );
    expect(resCap.status).toBe(409);

    // 4. Valid accept -> 200, sets courierAssignedAt, does NOT overwrite courierProfile.city
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      isAvailable: true,
    });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_kbk',
      deliveryType: 'DELIVERY',
      deliveryCity: 'Karabük',
      restaurant: { id: 'r1', name: 'Karabuk Kebab', city: 'Karabük' },
    });
    mockPrisma.order.count.mockResolvedValueOnce(1);
    mockTx.order.updateMany.mockResolvedValueOnce({ count: 1 });
    mockTx.order.findUnique.mockResolvedValueOnce({
      id: 'ord_kbk',
      orderNumber: 'RP-10',
      customerId: 'cust_1',
      status: 'READY_FOR_PICKUP',
      restaurant: { id: 'r1', name: 'Karabuk Kebab', city: 'Karabük' },
      courier: { id: 'cour_1', name: 'Ali', phone: '555', courierProfile: { vehicleType: 'MOTORCYCLE', currentLatitude: null, currentLongitude: null } },
    });
    const resOk = await POST(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_kbk/accept', { method: 'POST' }),
      { params: Promise.resolve({ id: 'ord_kbk' }) }
    );
    expect(resOk.status).toBe(200);
    expect(mockTx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          courierId: 'cour_1',
          courierAssignedAt: expect.any(Date),
        }),
      })
    );
    // Must NEVER overwrite courierProfile.city on accept
    if (mockTx.courierProfile.upsert.mock.calls.length > 0) {
      expect(mockTx.courierProfile.upsert.mock.calls[0][0].update).not.toHaveProperty('city');
    }
  });

  it('sets disputeStatus=PENDING_REVIEW, cancels rescue claims, and alerts area admins on post-pickup courier CANCELLED', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.order.findUnique.mockResolvedValueOnce({
      id: 'ord_disp',
      orderNumber: 'RP-DISP',
      orderGroupId: 'grp_d1',
      customerId: 'cust_1',
      courierId: 'cour_1',
      status: 'ON_THE_WAY',
      deliveryType: 'DELIVERY',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      isRescueOrder: true,
      handoffPin: 'RP-111222',
      restaurant: { id: 'r1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
    });
    mockTx.order.update.mockResolvedValue({ id: 'ord_disp', status: 'CANCELLED' });
    mockTx.order.findMany.mockResolvedValue([{ status: 'CANCELLED' }]);
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: 'admin_kbk', name: 'City Admin', email: 'c@replate.com', adminTier: 'CITY', adminScopeRegion: null, supervisorId: null, adminJurisdiction: ['Karabük'] },
      { id: 'admin_glob', name: 'Global Admin', email: 'g@replate.com', adminTier: 'GLOBAL', adminScopeRegion: null, supervisorId: null, adminJurisdiction: [] },
    ]);

    const { PATCH } = await import('@/app/api/courier/orders/[id]/status/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_disp/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED', note: 'Customer unreachable at door for 15 minutes' }),
      }),
      { params: Promise.resolve({ id: 'ord_disp' }) }
    );
    expect(res.status).toBe(200);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'CANCELLED',
          disputeStatus: 'PENDING_REVIEW',
        }),
      })
    );
    expect(mockTx.nightlyRescueClaim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: 'ord_disp', status: { in: ['PENDING', 'CONFIRMED'] } },
        data: expect.objectContaining({ status: 'CANCELLED' }),
      })
    );
    expect(mockTx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'admin_kbk',
          title: expect.stringMatching(/Dispute|Not Delivered/i),
        }),
      })
    );
    expect(mockTx.notification.create).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'admin_glob' }),
      })
    );
  });

  it('pushes status filter into Prisma WHERE in GET /api/admin/courier-applications, syncs latestApp.city on suspend, and auto-migrates legacy APPROVED appeal messages', async () => {
    // 1. GET /api/admin/courier-applications?status=SUSPENDED pushes status into Prisma WHERE
    mockAuth.mockResolvedValue({ user: { id: 'admin_kbk', email: 'c@replate.com', role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'admin_kbk',
      name: 'City Admin',
      email: 'c@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'CITY',
      adminScopeRegion: null,
      supervisorId: null,
      adminJurisdiction: ['Karabük'],
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([]);
    mockPrisma.courierApplication.findMany.mockResolvedValue([]);

    const { GET: adminAppsGet } = await import('@/app/api/admin/courier-applications/route');
    const resApps = await adminAppsGet(
      new NextRequest('http://localhost:3000/api/admin/courier-applications?status=SUSPENDED')
    );
    expect(resApps.status).toBe(200);
    expect(mockPrisma.courierApplication.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'SUSPENDED' }),
      })
    );

    // 2. PATCH /api/admin/couriers/[id] SUSPEND syncs latestApp.city to operating city (Karabük)
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'admin_kbk',
        name: 'City Admin',
        email: 'c@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'CITY',
        adminScopeRegion: null,
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
      })
      .mockResolvedValueOnce({
        id: 'cour_moved',
        name: 'Moved Courier',
        email: 'm@test.com',
        phone: '555',
        role: 'COURIER',
        isActive: true,
        courierProfile: { city: 'Karabük', vehicleType: 'MOTORCYCLE', licensePlate: '78 AB 1' },
        addresses: [],
      });
    mockPrisma.user.findMany.mockResolvedValueOnce([]);
    mockPrisma.courierApplication.findFirst.mockResolvedValueOnce({
      id: 'app_old_city',
      city: 'Ankara',
      status: 'APPROVED',
      vehicleType: 'MOTORCYCLE',
      licensePlate: '78 AB 1',
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockTx.order.findMany.mockResolvedValueOnce([]);
    mockTx.courierApplication.update.mockResolvedValueOnce({ id: 'app_old_city' });

    const { PATCH: suspendPatch } = await import('@/app/api/admin/couriers/[id]/route');
    const resSuspend = await suspendPatch(
      new NextRequest('http://localhost:3000/api/admin/couriers/cour_moved', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'SUSPEND', reason: 'Repeated late pickups in Karabük' }),
      }),
      { params: Promise.resolve({ id: 'cour_moved' }) }
    );
    expect(resSuspend.status).toBe(200);
    expect(mockTx.courierApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app_old_city' },
        data: expect.objectContaining({
          status: 'SUSPENDED',
          city: 'Karabük',
        }),
      })
    );

    // 3. POST /api/courier/apply/messages auto-migrates legacy APPROVED app on non-COURIER user to SUSPENDED
    mockAuth.mockResolvedValue({ user: { id: 'cour_legacy', role: 'CUSTOMER' } });
    mockPrisma.courierApplication.findUnique.mockResolvedValueOnce({
      id: 'app_legacy',
      userId: 'cour_legacy',
      city: 'Karabük',
      status: 'APPROVED',
      reviewedByAdminId: 'admin_kbk',
      user: { name: 'Legacy Courier', role: 'CUSTOMER' },
    });
    mockTx.courierApplicationMessage.create.mockResolvedValueOnce({
      id: 'msg_1',
      content: 'Why was I suspended?',
    });
    mockTx.courierApplication.update.mockResolvedValueOnce({ id: 'app_legacy', status: 'SUSPENDED' });

    const { POST: replyPost } = await import('@/app/api/courier/apply/messages/route');
    const resReply = await replyPost(
      new NextRequest('http://localhost:3000/api/courier/apply/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ applicationId: 'app_legacy', content: 'Why was I suspended?' }),
      })
    );
    expect(resReply.status).toBe(201);
    expect(mockTx.courierApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app_legacy' },
        data: expect.objectContaining({ status: 'SUSPENDED' }),
      })
    );
  });
});

describe('Phase F3 — Task 7B: Self-Healing Cron Watchdogs, Rescue Bulk Guards & Early-Close Safety', () => {
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = 'f3-cron-secret-123';
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  afterAll(() => {
    if (originalCronSecret) process.env.CRON_SECRET = originalCronSecret;
    else delete process.env.CRON_SECRET;
  });

  it('POST /api/cron/rescue-lifecycle reaps >15m PROCESSING orders, >30m PENDING orders, >30m stale couriers, and marks ONLY PICKUP expired rescue claims NO_SHOW (never DELIVERY)', async () => {
    // 1. No scheduled items to activate, expire 0, active check 0, groupBy []
    mockPrisma.nightlyRescueItem.findMany
      .mockResolvedValueOnce([]) // toActivate
      .mockResolvedValueOnce([]); // exhausted check
    mockPrisma.nightlyRescueItem.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.nightlyRescueItem.groupBy.mockResolvedValue([]);
    mockPrisma.restaurant.updateMany.mockResolvedValue({ count: 0 });
    mockPrisma.systemSetting.findUnique.mockResolvedValue({ key: 'lastDailyResetDate', value: '2026-12-11' });

    // Order queries in cron:
    // (a) unpaid PROCESSING > 15m
    // (b) unaccepted PENDING > 30m
    // (c) stale pre-pickup courier > 30m
    // (d) linked orders for expiring reminder / expired NO_SHOW claims
    mockPrisma.order.findMany
      .mockResolvedValueOnce([{ id: 'ord_unpaid_15m', orderNumber: 'RP-U15' }])
      .mockResolvedValueOnce([{ id: 'ord_pend_30m', orderNumber: 'RP-P30' }])
      .mockResolvedValueOnce([
        {
          id: 'ord_stale_cour',
          orderNumber: 'RP-SC1',
          status: 'READY_FOR_PICKUP',
          courierId: 'cour_stale',
          restaurantId: 'r1',
          restaurant: { id: 'r1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
        },
      ])
      .mockResolvedValueOnce([
        { id: 'ord_resc_pickup', deliveryType: 'PICKUP', status: 'CONFIRMED', orderGroupId: 'grp_p1' },
        { id: 'ord_resc_delivery', deliveryType: 'DELIVERY', status: 'ON_THE_WAY', orderGroupId: 'grp_d1' },
      ]);

    mockCancelOrderWithRefund.mockResolvedValue({ order: { id: 'ok' } });

    // Claims queries in cron:
    // (1) expiring within 30m -> []
    // (2) expired past pickupWindowEnd -> 1 PICKUP claim + 1 DELIVERY claim
    mockPrisma.nightlyRescueClaim.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'cl_pickup_exp',
          userId: 'cust_1',
          orderId: 'ord_resc_pickup',
          quantity: 1,
          rescueItem: {
            menuItem: { name: 'Rescue Pide' },
            restaurant: { name: 'Safranbolu', city: 'Karabük' },
          },
        },
        {
          id: 'cl_deliv_exp',
          userId: 'cust_2',
          orderId: 'ord_resc_delivery',
          quantity: 1,
          rescueItem: {
            menuItem: { name: 'Rescue Kebab' },
            restaurant: { name: 'Safranbolu', city: 'Karabük' },
          },
        },
      ]);

    mockTx.order.updateMany.mockResolvedValue({ count: 1 });
    mockTx.order.update.mockResolvedValue({ id: 'ord_resc_pickup', status: 'CANCELLED' });
    mockTx.order.findMany.mockResolvedValue([{ status: 'CANCELLED' }]);

    const { POST } = await import('@/app/api/cron/rescue-lifecycle/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/cron/rescue-lifecycle', {
        method: 'POST',
        headers: { authorization: 'Bearer f3-cron-secret-123' },
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.expiredUnpaidCount).toBe(1);
    expect(json.autoCancelledPendingCount).toBe(1);
    expect(json.releasedStaleCouriersCount).toBe(1);
    expect(json.noShowPickupCount).toBe(1);

    // Verify cancelOrderWithRefund was called for both unpaid 15m and unaccepted 30m orders
    expect(mockCancelOrderWithRefund).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'ord_unpaid_15m', actorRole: 'SYSTEM' })
    );
    expect(mockCancelOrderWithRefund).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'ord_pend_30m', actorRole: 'SYSTEM' })
    );

    // Verify ONLY PICKUP claim was marked NO_SHOW — DELIVERY claim MUST NOT be marked NO_SHOW!
    expect(mockTx.nightlyRescueClaim.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'cl_pickup_exp' },
        data: { status: 'NO_SHOW' },
      })
    );
    expect(mockTx.nightlyRescueClaim.update).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'cl_deliv_exp' },
      })
    );
  });

  it('POST /api/restaurant/rescue-bulk blocks unapproved dishes (400) and quantity below quantityClaimed (400)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      ownerId: 'owner_1',
      timezone: 'Europe/Istanbul',
    });

    const { POST } = await import('@/app/api/restaurant/rescue-bulk/route');

    // 1. Unapproved dish -> 400
    mockTx.menuItem.findFirst.mockResolvedValueOnce({
      id: 'item_unapproved',
      price: 120,
      maxDailyQuantity: 10,
      approvalStatus: 'PENDING',
    });
    const resUnapproved = await POST(
      new NextRequest('http://localhost:3000/api/restaurant/rescue-bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId: 'rest_1',
          items: [{ menuItemId: 'item_unapproved', enabled: true, discount: 40, quantity: 5 }],
        }),
      })
    );
    expect(resUnapproved.status).toBe(400);
    expect((await resUnapproved.json()).error).toMatch(/approved/i);

    // 2. Quantity below already claimed -> 400
    mockTx.menuItem.findFirst.mockResolvedValueOnce({
      id: 'item_approved',
      price: 120,
      maxDailyQuantity: 10,
      approvalStatus: 'APPROVED',
    });
    mockTx.nightlyRescueItem.findFirst.mockResolvedValueOnce({
      id: 'nri_1',
      quantityClaimed: 4,
      reason: 'END_OF_DAY',
      conditionNotes: null,
    });
    const resClaimed = await POST(
      new NextRequest('http://localhost:3000/api/restaurant/rescue-bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId: 'rest_1',
          items: [{ menuItemId: 'item_approved', enabled: true, discount: 40, quantity: 2 }],
        }),
      })
    );
    expect(resClaimed.status).toBe(400);
    expect((await resClaimed.json()).error).toMatch(/claimed/i);
  });

  it('POST /api/restaurant/early-close hides active rescue listings and returns activeOrderCount', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      ownerId: 'owner_1',
      name: 'Safranbolu',
      slug: 'safranbolu',
      timezone: 'Europe/Istanbul',
      operatingHours: [],
    });
    mockPrisma.order.count.mockResolvedValueOnce(2);
    mockPrisma.restaurant.update.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu',
      slug: 'safranbolu',
      closedEarlyUntil: new Date(Date.now() + 8 * 3600_000),
      closedEarlyReason: 'Sold out early',
    });
    mockPrisma.nightlyRescueItem.updateMany.mockResolvedValueOnce({ count: 3 });

    const { POST } = await import('@/app/api/restaurant/early-close/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/restaurant/early-close', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId: 'rest_1',
          closeEarly: true,
          reason: 'Sold out early',
        }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.activeOrderCount).toBe(2);
    expect(json.hiddenRescueListings).toBe(3);
    expect(mockPrisma.restaurant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isRescueActive: false }),
      })
    );
    expect(mockPrisma.nightlyRescueItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { restaurantId: 'rest_1', status: { in: ['ACTIVE', 'SCHEDULED'] } },
        data: { status: 'CANCELLED' },
      })
    );
  });
});

describe('Phase F3 — Task 7C: Zero-Limbo Partner Moderation, Offer Ownership & COD/Stripe Analytics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('PUT /api/restaurant/menu/[itemId] on a REJECTED item resets approvalStatus=PENDING and creates a fresh PENDING ModificationRequest', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.menuItem.findUnique.mockResolvedValueOnce({
      id: 'item_rej',
      restaurantId: 'rest_1',
      name: 'Old Dish',
      description: 'Old description text',
      price: 100,
      category: 'Main Course',
      approvalStatus: 'REJECTED',
      isAvailable: true,
      imageUrl: null,
      ingredients: null,
      nutritionInfo: null,
      maxDailyQuantity: null,
      calories: null,
      prepTime: null,
      allergens: [],
      dietaryTags: [],
      restaurant: { id: 'rest_1', ownerId: 'owner_1', city: 'Karabük' },
      itemOptions: [],
    });
    mockPrisma.menuItem.update.mockResolvedValueOnce({
      id: 'item_rej',
      restaurantId: 'rest_1',
      name: 'Fixed Dish',
      description: 'Updated description with details',
      price: 110,
      category: 'Main Course',
      approvalStatus: 'PENDING',
      itemOptions: [],
    });
    mockPrisma.modificationRequest.findFirst.mockResolvedValueOnce(null);
    mockPrisma.modificationRequest.create.mockResolvedValueOnce({
      id: 'mod_resubmit_1',
      status: 'PENDING',
    });

    const { PUT } = await import('@/app/api/restaurant/menu/[itemId]/route');
    const res = await PUT(
      new NextRequest('http://localhost:3000/api/restaurant/menu/item_rej', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Fixed Dish',
          description: 'Updated description with details',
          price: 110,
        }),
      }),
      { params: Promise.resolve({ itemId: 'item_rej' }) }
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.menuItem.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ approvalStatus: 'PENDING' }),
      })
    );
    expect(mockPrisma.modificationRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          restaurantId: 'rest_1',
          relatedMenuItemId: 'item_rej',
          type: 'NEW_MENU_ITEM',
          status: 'PENDING',
        }),
      })
    );
  });

  it('DELETE /api/restaurant/menu/[itemId] auto-cancels open ModificationRequests and active rescue items', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.menuItem.findUnique.mockResolvedValueOnce({
      id: 'item_del',
      restaurantId: 'rest_1',
      restaurant: { ownerId: 'owner_1' },
    });
    mockPrisma.modificationRequest.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.nightlyRescueItem.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.menuItem.delete.mockResolvedValueOnce({ id: 'item_del' });

    const { DELETE } = await import('@/app/api/restaurant/menu/[itemId]/route');
    const res = await DELETE(
      new NextRequest('http://localhost:3000/api/restaurant/menu/item_del', { method: 'DELETE' }),
      { params: Promise.resolve({ itemId: 'item_del' }) }
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.modificationRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          relatedMenuItemId: 'item_del',
          status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        },
        data: expect.objectContaining({ status: 'REJECTED' }),
      })
    );
    expect(mockPrisma.nightlyRescueItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          menuItemId: 'item_del',
          status: { in: ['ACTIVE', 'SCHEDULED'] },
        },
        data: { status: 'CANCELLED' },
      })
    );
  });

  it('PATCH /api/restaurant/offers rejects foreign menuItemId belonging to another restaurant (400)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.offer.findUnique.mockResolvedValueOnce({
      id: 'offer_1',
      restaurantId: 'rest_1',
      startDate: new Date('2026-12-01T00:00:00Z'),
      endDate: new Date('2026-12-31T00:00:00Z'),
      restaurant: { id: 'rest_1', ownerId: 'owner_1' },
    });
    mockPrisma.menuItem.findUnique.mockResolvedValueOnce({
      id: 'item_foreign',
      restaurantId: 'rest_other',
    });

    const { PATCH } = await import('@/app/api/restaurant/offers/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/restaurant/offers', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'offer_1', menuItemId: 'item_foreign' }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/belong/i);
  });

  it('GET /api/restaurant/analytics splits COD (CASH) vs Stripe Card revenue and net settlement', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findFirst.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu',
      commissionRate: 0.15,
      rating: 4.8,
      reviewCount: 20,
    });
    const now = new Date();
    mockPrisma.order.findMany
      .mockResolvedValueOnce([
        {
          id: 'o_cash',
          orderNumber: 'RP-C1',
          status: 'DELIVERED',
          paymentMethod: 'CASH',
          paymentStatus: 'COMPLETED',
          currency: 'TRY',
          subtotal: 200,
          discount: 0,
          deliveryFee: 20,
          serviceFee: 10,
          tax: 16,
          tip: 0,
          total: 246,
          isRescueOrder: false,
          createdAt: now,
          items: [{ name: 'Kebab', quantity: 2, totalPrice: 200, nightlyRescueItemId: null }],
          statusHistory: [],
        },
        {
          id: 'o_card',
          orderNumber: 'RP-S1',
          status: 'DELIVERED',
          paymentMethod: 'CREDIT_CARD',
          paymentStatus: 'COMPLETED',
          currency: 'TRY',
          subtotal: 400,
          discount: 40,
          deliveryFee: 20,
          serviceFee: 20,
          tax: 32,
          tip: 15,
          total: 447,
          isRescueOrder: false,
          createdAt: now,
          items: [{ name: 'Pide', quantity: 4, totalPrice: 400, nightlyRescueItemId: null }],
          statusHistory: [],
        },
      ])
      .mockResolvedValueOnce([
        { id: 'o_cash', orderNumber: 'RP-C1', status: 'DELIVERED', total: 246, subtotal: 200, isRescueOrder: false, createdAt: now, items: [] },
        { id: 'o_card', orderNumber: 'RP-S1', status: 'DELIVERED', total: 447, subtotal: 400, isRescueOrder: false, createdAt: now, items: [] },
      ]);
    mockPrisma.nightlyRescueItem.count.mockResolvedValueOnce(0);
    mockPrisma.menuItem.count.mockResolvedValueOnce(5);

    const { GET } = await import('@/app/api/restaurant/analytics/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/restaurant/analytics'));
    expect(res.status).toBe(200);
    const json = await res.json();
    // Cash gross = 200 (commission = 30), Card gross = 400 - 40 discount - 60 commission = 300 net
    // Net platform settlement = cardNetPayout (300) - codCommissionOwed (30) = 270
    expect(json.sales.codRevenue).toBe(200);
    expect(json.sales.cardRevenue).toBe(400);
    expect(json.sales.codCommissionOwed).toBe(30);
    expect(json.sales.cardNetPayout).toBe(300);
    expect(json.sales.netPlatformSettlement).toBe(270);
  });
});
