import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();

const mockTx = {
  order: { updateMany: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  orderStatusHistory: { create: vi.fn() },
  courierProfile: { update: vi.fn(), upsert: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  order: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
  courierProfile: { upsert: vi.fn(), findUnique: vi.fn() },
  review: { findUnique: vi.fn() },
  reviewResponse: { upsert: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase 5 Courier Portal & Partner Review Reply APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks non-COURIER users from accessing available delivery orders with 403', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    const { GET } = await import('@/app/api/courier/available-orders/route');
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it('prevents double-assignment race when two couriers try to accept the same order', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_2', name: 'Mehmet', role: 'COURIER' } });
    mockPrisma.courierProfile.findUnique.mockResolvedValue({
      userId: 'cour_2',
      city: 'Karabük',
      isAvailable: true,
    });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_1',
      deliveryType: 'DELIVERY',
      deliveryCity: 'Karabük',
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük' },
    });
    mockPrisma.order.count.mockResolvedValue(0);
    mockTx.order.updateMany.mockResolvedValue({ count: 0 }); // Already claimed by another courier

    const { POST } = await import('@/app/api/courier/orders/[id]/accept/route');
    const req = new NextRequest('http://localhost:3000/api/courier/orders/ord_1/accept', {
      method: 'POST',
    });
    const res = await POST(req, { params: Promise.resolve({ id: 'ord_1' }) });
    expect(res.status).toBe(409);
  });

  it('updates courier GPS location and rejects out-of-range coordinates with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    const { POST } = await import('@/app/api/courier/location/route');

    const badReq = new NextRequest('http://localhost:3000/api/courier/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: 999, longitude: 32.62 }),
      headers: { 'content-type': 'application/json' },
    });
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);

    mockPrisma.courierProfile.upsert.mockResolvedValue({
      userId: 'cour_1',
      currentLatitude: 41.205,
      currentLongitude: 32.621,
      isAvailable: true,
    });
    mockPrisma.order.findMany.mockResolvedValue([{ id: 'ord_active', restaurantId: 'rest_1' }]);

    const okReq = new NextRequest('http://localhost:3000/api/courier/location', {
      method: 'POST',
      body: JSON.stringify({ latitude: 41.205, longitude: 32.621, isAvailable: true }),
      headers: { 'content-type': 'application/json' },
    });
    const okRes = await POST(okReq);
    expect(okRes.status).toBe(200);
  });

  it('blocks restaurant owner from replying to another restaurant review with 403', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_attacker', role: 'RESTAURANT_OWNER' } });
    mockPrisma.review.findUnique.mockResolvedValue({
      id: 'rev_1',
      userId: 'cust_1',
      restaurantId: 'rest_victim',
      restaurant: { ownerId: 'owner_victim', name: 'Victim Rest', city: 'Karabük' },
    });

    const { POST } = await import('@/app/api/restaurant/reviews/[reviewId]/reply/route');
    const req = new NextRequest('http://localhost:3000/api/restaurant/reviews/rev_1/reply', {
      method: 'POST',
      body: JSON.stringify({ message: 'Fake reply!' }),
      headers: { 'content-type': 'application/json' },
    });
    const res = await POST(req, { params: Promise.resolve({ reviewId: 'rev_1' }) });
    expect(res.status).toBe(403);
  });
});
