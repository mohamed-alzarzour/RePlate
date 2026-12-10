import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();

const mockTx = {
  nightlyRescueClaim: { update: vi.fn() },
  order: { findUnique: vi.fn(), update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  nightlyRescueItem: {
    findMany: vi.fn(),
    updateMany: vi.fn(),
    groupBy: vi.fn(),
  },
  nightlyRescueClaim: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  restaurant: {
    updateMany: vi.fn(),
    findMany: vi.fn(),
  },
  favorite: {
    findMany: vi.fn(),
  },
  notification: {
    findMany: vi.fn(),
    createMany: vi.fn(),
  },
  menuItem: {
    updateMany: vi.fn(),
  },
  verificationToken: {
    deleteMany: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase 4 Rescue Lifecycle Cron & Partner Pickup Verification', () => {
  const originalCronSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = 'super-secret-cron-token-12345';
  });

  afterEach(() => {
    if (originalCronSecret) process.env.CRON_SECRET = originalCronSecret;
    else delete process.env.CRON_SECRET;
  });

  it('rejects cron trigger without valid Bearer CRON_SECRET with 401', async () => {
    const { POST } = await import('@/app/api/cron/rescue-lifecycle/route');
    const req = new NextRequest('http://localhost:3000/api/cron/rescue-lifecycle', {
      method: 'POST',
      headers: { authorization: 'Bearer wrong-token' },
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('transitions SCHEDULED->ACTIVE, expires stale items, and runs daily reset when requested', async () => {
    mockPrisma.nightlyRescueItem.findMany.mockResolvedValue([
      {
        id: 'nri_1',
        restaurantId: 'rest_1',
        restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük' },
      },
    ]);
    mockPrisma.nightlyRescueItem.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.restaurant.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.favorite.findMany.mockResolvedValue([
      { userId: 'cust_1', restaurantId: 'rest_1' },
    ]);
    mockPrisma.notification.findMany.mockResolvedValue([]);
    mockPrisma.notification.createMany.mockResolvedValue({ count: 1 });
    mockPrisma.nightlyRescueItem.groupBy.mockResolvedValue([{ restaurantId: 'rest_1' }]);
    mockPrisma.menuItem.updateMany.mockResolvedValue({ count: 4 });
    mockPrisma.verificationToken.deleteMany.mockResolvedValue({ count: 2 });

    const { POST } = await import('@/app/api/cron/rescue-lifecycle/route');
    const req = new NextRequest(
      'http://localhost:3000/api/cron/rescue-lifecycle?forceDailyReset=true',
      {
        method: 'POST',
        headers: { authorization: 'Bearer super-secret-cron-token-12345' },
      }
    );

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.activatedCount).toBe(1);
    expect(json.notifiedUsers).toBe(1);
    expect(json.resetMenuItems).toBe(4);
    expect(json.prunedTokens).toBe(2);
  });

  it('blocks partner from verifying another restaurant pickup PIN with 403', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_attacker', role: 'RESTAURANT_OWNER' } });
    mockPrisma.nightlyRescueClaim.findFirst.mockResolvedValue({
      id: 'claim_1',
      pickupCode: 'RP-482910',
      status: 'CONFIRMED',
      quantity: 2,
      totalPrice: 120,
      userId: 'cust_1',
      orderId: 'ord_1',
      user: { name: 'Ali Yılmaz' },
      rescueItem: {
        menuItem: { name: 'Adana Kebap' },
        restaurant: { id: 'rest_victim', ownerId: 'owner_victim', name: 'Victim', city: 'Karabük' },
      },
    });

    const { POST } = await import('@/app/api/restaurant/rescue/verify-pickup/route');
    const req = new NextRequest('http://localhost:3000/api/restaurant/rescue/verify-pickup', {
      method: 'POST',
      body: JSON.stringify({ pickupCode: '482910' }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it('marks claim PICKED_UP and completes linked pickup order when valid PIN is verified by owner', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.nightlyRescueClaim.findFirst.mockResolvedValue({
      id: 'claim_1',
      pickupCode: 'RP-482910',
      status: 'CONFIRMED',
      quantity: 2,
      totalPrice: 120,
      userId: 'cust_1',
      orderId: 'ord_1',
      user: { name: 'Ali Yılmaz' },
      rescueItem: {
        menuItem: { name: 'Adana Kebap' },
        restaurant: { id: 'rest_1', ownerId: 'owner_1', name: 'Safranbolu', city: 'Karabük' },
      },
    });
    mockTx.nightlyRescueClaim.update.mockResolvedValue({
      id: 'claim_1',
      pickupCode: 'RP-482910',
      status: 'PICKED_UP',
      pickedUpAt: new Date(),
    });
    mockTx.order.findUnique.mockResolvedValue({
      id: 'ord_1',
      orderNumber: 'RP-ORD-1',
      status: 'CONFIRMED',
      paymentMethod: 'CASH',
      paymentStatus: 'PENDING',
    });

    const { POST } = await import('@/app/api/restaurant/rescue/verify-pickup/route');
    const req = new NextRequest('http://localhost:3000/api/restaurant/rescue/verify-pickup', {
      method: 'POST',
      body: JSON.stringify({ pickupCode: '482910' }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockTx.nightlyRescueClaim.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'claim_1' },
        data: expect.objectContaining({ status: 'PICKED_UP' }),
      })
    );
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'ord_1' },
        data: expect.objectContaining({ status: 'DELIVERED', paymentStatus: 'COMPLETED' }),
      })
    );
  });
});
