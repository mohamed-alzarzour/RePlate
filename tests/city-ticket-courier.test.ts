import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { areCitiesMatching, isDeliveryInRestaurantCity } from '@/lib/city-match';

const mockAuth = vi.fn();
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });
const mockRequireAdmin = vi.fn();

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
  courierProfile: { upsert: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  order: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  orderStatusHistory: { findMany: vi.fn() },
  address: { findFirst: vi.fn() },
  restaurant: { findFirst: vi.fn() },
  supportTicket: { create: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  auditLog: { findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args),
}));
vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: () => mockRequireAdmin(),
  canAdminAccessCity: (ctx: { isGlobal: boolean; adminJurisdiction: string[] }, city?: string | null) => {
    if (ctx.isGlobal) return true;
    if (!city) return false;
    return ctx.adminJurisdiction.some((c) => areCitiesMatching(c, city));
  },
  buildScopedRestaurantWhere: () => ({}),
  buildScopedTicketWhere: () => ({}),
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

describe('Same-City Restaurant Ordering Enforcement', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('matches Turkish and ASCII city spellings accurately while rejecting different cities', () => {
    expect(areCitiesMatching('Karabük', 'Karabuk')).toBe(true);
    expect(areCitiesMatching('İstanbul', 'istanbul')).toBe(true);
    expect(areCitiesMatching('Ankara', 'Karabük')).toBe(false);
    expect(
      isDeliveryInRestaurantCity({
        deliveryCity: 'Kastamonu',
        deliveryAddress: 'Merkez No:5',
        restaurantCity: 'Karabük',
      })
    ).toBe(false);
  });

  it('rejects delivery checkout when delivery city differs from restaurant city (400)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockTx.restaurant.findUnique.mockResolvedValue({
      id: 'rest_kbk',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      isActive: true,
      isApproved: true,
      deliveryFee: 15,
      minimumOrderAmount: 80,
    });

    const { POST } = await import('@/app/api/checkout/route');
    const req = new NextRequest('http://localhost:3000/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        items: [{ menuItemId: 'item_1', restaurantId: 'rest_kbk', quantity: 1 }],
        deliveryType: 'DELIVERY',
        deliveryAddress: 'Atatürk Bulvarı No:40',
        deliveryCity: 'Ankara',
        paymentMethod: 'CASH',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/same city|Karabük|Ankara/i);
    expect(mockTx.order.create).not.toHaveBeenCalled();
  });
});

describe('Support Ticket Creation & Subject Handling', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('handles empty subject string gracefully in POST /api/support/conversations and persists custom subjects', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.address.findFirst.mockResolvedValue({ city: 'Karabük' });
    mockPrisma.supportTicket.create.mockImplementation(
      async ({ data }: { data: { subject: string } }) => ({
        id: 'tkt_1',
        subject: data.subject,
        status: 'OPEN',
        priority: 'MEDIUM',
        user: { id: 'cust_1', name: 'Ali', email: 'ali@customer.com' },
      })
    );

    const { POST } = await import('@/app/api/support/conversations/route');

    // Empty string subject should fall back cleanly to readable default instead of failing 400
    const emptySubjectRes = await POST(
      new NextRequest('http://localhost:3000/api/support/conversations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          issueType: 'ORDER',
          subject: '   ',
          initialMessage: 'Need help with order',
        }),
      })
    );
    expect(emptySubjectRes.status).toBe(201);
    const emptyJson = await emptySubjectRes.json();
    expect(emptyJson.ticket.subject).toBe('Order Issue');

    // Custom subject should be preserved verbatim
    const customRes = await POST(
      new NextRequest('http://localhost:3000/api/support/conversations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          issueType: 'PAYMENT',
          subject: 'Refund question',
          initialMessage: 'Charged twice',
        }),
      })
    );
    expect(customRes.status).toBe(201);
    const customJson = await customRes.json();
    expect(customJson.ticket.subject).toBe('Refund question');
  });

  it('allows concise subjects & messages and returns specific field errors in createTicketAction', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.address.findFirst.mockResolvedValue({ city: 'Karabük' });
    mockPrisma.supportTicket.create.mockResolvedValue({ id: 'tkt_2' });

    const { createTicketAction } = await import('@/lib/actions/support');

    const fd = new FormData();
    fd.set('subject', 'Help');
    fd.set('issueType', 'ORDER');
    fd.set('message', 'Late food');
    const ok = await createTicketAction({ success: false }, fd);
    expect(ok.success).toBe(true);
    expect(mockPrisma.supportTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ subject: 'Help' }),
      })
    );

    // Invalid empty subject returns the specific subject message directly in `error`
    const badFd = new FormData();
    badFd.set('subject', ' ');
    badFd.set('message', 'Hello there');
    const bad = await createTicketAction({ success: false }, badFd);
    expect(bad.success).toBe(false);
    expect(bad.error).toMatch(/subject/i);
  });
});

describe('Courier Delivery History & Not-Delivered Reporting', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('returns delivered and not-delivered orders with summary stats from GET /api/courier/history', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    const now = new Date();
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord_del',
        orderNumber: 'RP-101',
        status: 'DELIVERED',
        total: 220,
        deliveryFee: 15,
        tip: 10,
        paymentMethod: 'CASH',
        paymentStatus: 'COMPLETED',
        deliveryAddress: 'Cumhuriyet Cad. No:12',
        deliveryApartment: 'Apt 4',
        deliveryCity: 'Karabük',
        cancellationReason: null,
        createdAt: now,
        actualPickupTime: now,
        actualDeliveryTime: now,
        cancelledAt: null,
        restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', address: 'Merkez' },
        customer: { name: 'Ali Yılmaz', phone: '+905551112233' },
        items: [{ id: 'li_1', name: 'Kebap', quantity: 2 }],
        statusHistory: [{ id: 'sh_1', status: 'DELIVERED', note: 'Delivered', createdAt: now }],
      },
      {
        id: 'ord_fail',
        orderNumber: 'RP-102',
        status: 'CANCELLED',
        total: 140,
        deliveryFee: 12,
        tip: 0,
        paymentMethod: 'CASH',
        paymentStatus: 'FAILED',
        deliveryAddress: '100. Yıl Mah.',
        deliveryApartment: null,
        deliveryCity: 'Karabük',
        cancellationReason: 'Customer unreachable after 3 calls',
        createdAt: now,
        actualPickupTime: now,
        actualDeliveryTime: null,
        cancelledAt: now,
        restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', address: 'Merkez' },
        customer: { name: 'Hasan Kaya', phone: '+905559990011' },
        items: [{ id: 'li_2', name: 'Lahmacun', quantity: 3 }],
        statusHistory: [
          {
            id: 'sh_2',
            status: 'CANCELLED',
            note: 'Customer unreachable after 3 calls',
            createdAt: now,
          },
        ],
      },
    ]);

    const { GET } = await import('@/app/api/courier/history/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/courier/history?filter=all'));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.summary.deliveredCount).toBe(1);
    expect(json.summary.notDeliveredCount).toBe(1);
    expect(json.summary.totalHistory).toBe(2);
    expect(json.summary.successRatePercent).toBe(50);
    expect(json.orders).toHaveLength(2);
    expect(json.orders[0].outcome).toBe('DELIVERED');
    expect(json.orders[1].outcome).toBe('NOT_DELIVERED');
    expect(json.orders[1].cancellationReason).toBe('Customer unreachable after 3 calls');
  });

  it('requires a reason when courier marks an assigned order as CANCELLED (not delivered)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_active',
      orderNumber: 'RP-201',
      customerId: 'cust_1',
      courierId: 'cour_1',
      status: 'ON_THE_WAY',
      paymentMethod: 'CASH',
      restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', ownerId: 'owner_1' },
    });

    const { PATCH } = await import('@/app/api/courier/orders/[id]/status/route');

    // Missing note -> 400
    const noReasonRes = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_active/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED' }),
      }),
      { params: Promise.resolve({ id: 'ord_active' }) }
    );
    expect(noReasonRes.status).toBe(400);

    // With valid reason -> 200
    mockTx.order.update.mockResolvedValue({ id: 'ord_active', status: 'CANCELLED' });
    const okRes = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_active/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          status: 'CANCELLED',
          note: 'Customer unreachable at delivery address',
        }),
      }),
      { params: Promise.resolve({ id: 'ord_active' }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'CANCELLED',
          cancellationReason: 'Customer unreachable at delivery address',
        }),
      })
    );
  });
});

describe('City-Scoped Admin Courier Monitoring, History & Logs', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('blocks a Karabük City Admin from viewing a Kastamonu courier detail/logs with 403', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_kbk',
        isGlobal: false,
        adminTier: 'CITY',
        adminScopeRegion: 'Turkey',
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
        effectiveCities: ['Karabük'],
      },
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cour_kastamonu',
      name: 'Deniz Şahin',
      email: 'courier2@replate.com',
      phone: '+905554445566',
      role: 'COURIER',
      isActive: true,
      lastLoginAt: new Date(),
      createdAt: new Date(),
      courierProfile: {
        city: 'Kastamonu',
        vehicleType: 'BICYCLE',
        licensePlate: null,
        isAvailable: true,
        currentLatitude: 41.3895,
        currentLongitude: 33.784,
        lastLocationAt: new Date(),
        totalDeliveries: 68,
        rating: 4.8,
      },
      addresses: [],
    });
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord_k1',
        deliveryCity: 'Kastamonu',
        restaurant: { city: 'Kastamonu' },
      },
    ]);

    const { GET } = await import('@/app/api/admin/couriers/[id]/route');
    const res = await GET(
      new NextRequest('http://localhost:3000/api/admin/couriers/cour_kastamonu'),
      { params: Promise.resolve({ id: 'cour_kastamonu' }) }
    );
    expect(res.status).toBe(403);
  });

  it('returns courier delivery history and combined activity logs for an authorized city admin', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_kbk',
        isGlobal: false,
        adminTier: 'CITY',
        adminScopeRegion: 'Turkey',
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
        effectiveCities: ['Karabük'],
      },
    });
    const now = new Date();
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cour_kbk',
      name: 'Burak Yıldız',
      email: 'courier1@replate.com',
      phone: '+905551112233',
      role: 'COURIER',
      isActive: true,
      lastLoginAt: now,
      createdAt: now,
      courierProfile: {
        city: 'Karabük',
        vehicleType: 'MOTORCYCLE',
        licensePlate: '78 REP 01',
        isAvailable: true,
        currentLatitude: 41.2075,
        currentLongitude: 32.622,
        lastLocationAt: now,
        totalDeliveries: 124,
        rating: 4.9,
      },
      addresses: [],
    });
    mockPrisma.order.findMany.mockResolvedValue([
      {
        id: 'ord_1',
        orderNumber: 'RP-301',
        status: 'DELIVERED',
        total: 185,
        deliveryFee: 15,
        tip: 10,
        paymentMethod: 'CASH',
        paymentStatus: 'COMPLETED',
        deliveryAddress: 'Cumhuriyet Cad.',
        deliveryCity: 'Karabük',
        cancellationReason: null,
        createdAt: now,
        actualPickupTime: now,
        actualDeliveryTime: now,
        cancelledAt: null,
        restaurant: { id: 'r1', name: 'Safranbolu Sofrası', city: 'Karabük', address: 'Merkez' },
        customer: { id: 'c1', name: 'Ali Yılmaz', phone: '+905551112233' },
        items: [{ id: 'i1', name: 'Kebap', quantity: 1 }],
        statusHistory: [
          {
            id: 'sh_1',
            status: 'DELIVERED',
            note: 'Courier marked order delivered',
            changedBy: 'cour_kbk',
            createdAt: now,
          },
        ],
      },
    ]);
    mockPrisma.auditLog.findMany.mockResolvedValue([]);

    const { GET } = await import('@/app/api/admin/couriers/[id]/route');
    const res = await GET(
      new NextRequest('http://localhost:3000/api/admin/couriers/cour_kbk'),
      { params: Promise.resolve({ id: 'cour_kbk' }) }
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.courier.city).toBe('Karabük');
    expect(json.stats.deliveredCount).toBe(1);
    expect(json.deliveries).toHaveLength(1);
    expect(json.activityLogs.length).toBeGreaterThanOrEqual(1);
  });
});
