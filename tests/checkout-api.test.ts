import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });

const mockTx = {
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { create: vi.fn(), updateMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn() },
  offer: { findMany: vi.fn() },
  orderGroup: { create: vi.fn() },
  order: { create: vi.fn(), update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn() },
  order: { findUnique: vi.fn() },
  menuItem: { findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args) }));
vi.mock('@/infrastructure/database/prisma/client', () => ({ prisma: mockPrisma, default: mockPrisma }));

describe('Phase 2 Checkout & Order Cancel APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
  });

  it('rejects checkout with 403 PHONE_VERIFICATION_REQUIRED when customer phone is not verified', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_unverified', email: 'new@test.com', name: 'New User', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      phone: '+905551112233',
      phoneVerified: false,
      isActive: true,
    });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1, price: 100 }],
        deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
        deliveryType: 'DELIVERY',
        paymentMethod: 'CASH',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe('PHONE_VERIFICATION_REQUIRED');
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects negative quantity or tampered zero-quantity payload with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: -5, price: 0 }],
        deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
        deliveryType: 'DELIVERY',
        paymentMethod: 'CASH',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('ignores client-supplied price and computes order total exclusively from database menu & option prices', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });

    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 100,
    });
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_1',
      name: 'Signature Main Course',
      price: 180,
      isAvailable: true,
      isVisible: true,
      approvalStatus: 'APPROVED',
      maxDailyQuantity: 40,
      soldCount: 2,
    });
    mockTx.menuItemOptionChoice.findMany.mockResolvedValue([
      { id: 'ch_1', name: 'Large', priceAdd: 45, option: { id: 'opt_1', name: 'Portion Size' } },
    ]);
    mockTx.offer.findMany.mockResolvedValue([]);
    mockTx.menuItem.updateMany.mockResolvedValue({ count: 1 });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_1' });
    mockTx.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_1',
      orderNumber: data.orderNumber,
      ...data,
    }));

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [
          {
            menuItemId: 'item_1',
            restaurantId: 'rest_1',
            quantity: 1,
            price: 0.01, // Attacker tries to tamper price!
            selectedChoiceIds: ['ch_1'],
          },
        ],
        deliveryType: 'DELIVERY',
        deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
        paymentMethod: 'CASH',
        tip: 10,
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const createdArgs = mockTx.order.create.mock.calls[0][0].data;
    // DB price (180) + choice (45) = 225 subtotal (NEVER 0.01!)
    expect(createdArgs.subtotal).toBe(225);
    expect(createdArgs.deliveryFee).toBe(15);
    expect(createdArgs.serviceFee).toBe(11.25); // 5% of 225
    expect(createdArgs.tax).toBe(18);           // 8% of 225
    expect(createdArgs.tip).toBe(10);
    expect(createdArgs.total).toBe(279.25);     // 225 + 15 + 11.25 + 18 + 10
  });

  it('blocks customer self-cancellation once order reaches PREPARING', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'RP123',
      customerId: 'cust_1',
      status: 'PREPARING',
      restaurant: { ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      items: [],
    });

    const { POST } = await import('@/app/api/orders/[orderId]/cancel/route');
    const req = new NextRequest('http://localhost:3000/api/orders/ord_1/cancel', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Changed mind' }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req, { params: Promise.resolve({ orderId: 'ord_1' }) });
    expect(res.status).toBe(400);
  });

  it('rejects regular delivery checkout when below restaurant minimumOrderAmount', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 150,
    });
    mockTx.offer.findMany.mockResolvedValue([]);
    mockTx.menuItem.findFirst.mockResolvedValue({
      id: 'item_1',
      name: 'Mercimek Çorbası',
      price: 60,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
        deliveryType: 'DELIVERY',
        deliveryAddress: 'Cumhuriyet Cad. No:12, Karabük',
        paymentMethod: 'CASH',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain('minimum order');
  });

  it('enforces coupon per-user limit and applies valid coupon discount atomically', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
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
    mockTx.coupon.findUnique.mockResolvedValue({
      id: 'cpn_1',
      code: 'WELCOME20',
      discountType: 'PERCENT',
      value: 20,
      isActive: true,
      expirationDate: new Date(Date.now() + 86_400_000),
      usageLimit: 100,
      usedCount: 5,
      maxUsesPerUser: 1,
      minOrderAmount: 100,
    });
    mockTx.couponUsage.count.mockResolvedValue(0);
    mockTx.coupon.updateMany.mockResolvedValue({ count: 1 });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_2' });
    mockTx.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_2',
      orderNumber: data.orderNumber,
      ...data,
    }));

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
        deliveryType: 'PICKUP',
        paymentMethod: 'CASH',
        couponCode: 'welcome20',
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const createdArgs = mockTx.order.create.mock.calls[0][0].data;
    expect(createdArgs.deliveryFee).toBe(0); // PICKUP has zero delivery fee
    expect(createdArgs.discount).toBe(40);   // 20% of 200
    expect(createdArgs.couponCode).toBe('WELCOME20');
    expect(mockTx.couponUsage.create).toHaveBeenCalledTimes(1);
  });

  it('hydrates live available items and reports unavailable ones on reorder', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_old',
      customerId: 'cust_1',
      restaurant: {
        id: 'rest_1',
        name: 'Safranbolu Sofrası',
        slug: 'safranbolu-sofrasi',
        isActive: true,
        isApproved: true,
        deliveryFee: 15,
        minimumOrderAmount: 100,
      },
      items: [
        { menuItemId: 'item_live', name: 'Live Item', quantity: 2, selectedOptions: null, specialInstructions: 'No onion' },
        { menuItemId: 'item_gone', name: 'Removed Item', quantity: 1, selectedOptions: null, specialInstructions: null },
      ],
    });
    mockPrisma.menuItem.findMany.mockResolvedValue([
      { id: 'item_live', name: 'Live Item', price: 140, imageUrl: null, maxDailyQuantity: 10, soldCount: 3 },
    ]);

    const { POST } = await import('@/app/api/orders/[orderId]/reorder/route');
    const req = new NextRequest('http://localhost:3000/api/orders/ord_old/reorder', { method: 'POST' });
    const res = await POST(req, { params: Promise.resolve({ orderId: 'ord_old' }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.items).toHaveLength(1);
    expect(json.items[0].price).toBe(140);
    expect(json.items[0].maxQuantity).toBe(7);
    expect(json.unavailableItems).toEqual(['Removed Item']);
  });
});
