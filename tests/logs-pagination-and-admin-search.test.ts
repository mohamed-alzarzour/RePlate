import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  DEFAULT_LOG_PAGE_SIZE,
  paginateTimelineEntries,
  parseLogQueryParams,
} from '@/lib/log-pagination';

const mockAuth = vi.fn();
const mockPrisma = {
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  restaurant: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  restaurantTask: { create: vi.fn() },
  portalActivityLog: { create: vi.fn(), findMany: vi.fn() },
  modificationRequest: { findMany: vi.fn() },
  auditLog: { findMany: vi.fn() },
  order: { findFirst: vi.fn(), findMany: vi.fn() },
  supportTicket: { findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

function mockAdmin(id: string, tier: 'GLOBAL' | 'REGION' | 'CITY', cities: string[], region: string | null = 'Turkey') {
  mockAuth.mockResolvedValue({
    user: { id, email: `${id}@replate.com`, name: `Admin ${id}`, role: 'ADMIN' },
  });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id,
    name: `Admin ${id}`,
    email: `${id}@replate.com`,
    role: 'ADMIN',
    isActive: true,
    adminTier: tier,
    adminScopeRegion: region,
    supervisorId: null,
    adminJurisdiction: cities,
  });
}

describe('Log Pagination (20/page + Day-by-Day), Complete Partner Logs, Order Forensics & Scoped Admin Search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.portalActivityLog.create.mockResolvedValue({ id: 'pal_1' });
  });

  it('paginates logs 20 per page and builds accurate Day-by-Day page counts (100 entries = 5 pages)', () => {
    const entries: Array<{ id: string; timestamp: string; text: string }> = [];
    // 100 entries on 2026-12-11 (should be 5 pages of 20)
    for (let i = 0; i < 100; i++) {
      const mins = String(i % 60).padStart(2, '0');
      const hrs = String(10 + Math.floor(i / 60)).padStart(2, '0');
      entries.push({
        id: `d1-${i}`,
        timestamp: `2026-12-11T${hrs}:${mins}:00.000Z`,
        text: `Day 1 activity #${i}`,
      });
    }
    // 25 entries on 2026-12-10 (should be 2 pages of 20)
    for (let i = 0; i < 25; i++) {
      entries.push({
        id: `d2-${i}`,
        timestamp: `2026-12-10T12:${String(i).padStart(2, '0')}:00.000Z`,
        text: `Day 2 activity #${i}`,
      });
    }

    const qDay1Page1 = parseLogQueryParams(new URLSearchParams('date=2026-12-11&page=1'));
    expect(qDay1Page1.limit).toBe(DEFAULT_LOG_PAGE_SIZE);

    const res1 = paginateTimelineEntries(entries, {
      getTimestamp: (e) => e.timestamp,
      getSearchText: (e) => e.text,
      query: qDay1Page1,
    });
    expect(res1.items).toHaveLength(20);
    expect(res1.pagination.total).toBe(100);
    expect(res1.pagination.totalPages).toBe(5);
    expect(res1.pagination.startItem).toBe(1);
    expect(res1.pagination.endItem).toBe(20);
    expect(res1.availableDays).toEqual([
      { date: '2026-12-11', count: 100, pages: 5 },
      { date: '2026-12-10', count: 25, pages: 2 },
    ]);

    const qDay1Page5 = parseLogQueryParams(new URLSearchParams('date=2026-12-11&page=5'));
    const res5 = paginateTimelineEntries(entries, {
      getTimestamp: (e) => e.timestamp,
      query: qDay1Page5,
    });
    expect(res5.items).toHaveLength(20);
    expect(res5.pagination.startItem).toBe(81);
    expect(res5.pagination.endItem).toBe(100);
    expect(res5.pagination.hasNext).toBe(false);
    expect(res5.pagination.hasPrev).toBe(true);

    // Day 2 page 2 has remaining 5 items
    const qDay2Page2 = parseLogQueryParams(new URLSearchParams('date=2026-12-10&page=2'));
    const resDay2 = paginateTimelineEntries(entries, {
      getTimestamp: (e) => e.timestamp,
      query: qDay2Page2,
    });
    expect(resDay2.items).toHaveLength(5);
    expect(resDay2.pagination.totalPages).toBe(2);
  });

  it('logs restaurant kitchen task creation and merges partner/mod/audit logs with 20/page pagination', async () => {
    const { POST: createTask } = await import('@/app/api/restaurant/tasks/route');
    mockAuth.mockResolvedValue({
      user: { id: 'owner_1', email: 'owner@replate.com', name: 'Hasan Usta', role: 'RESTAURANT_OWNER' },
    });
    mockPrisma.restaurant.findFirst.mockResolvedValueOnce({
      id: 'rest_1',
      city: 'Karabük',
      name: 'Safranbolu Sofrası',
    });
    mockPrisma.restaurantTask.create.mockResolvedValueOnce({
      id: 'task_1',
      restaurantId: 'rest_1',
      content: 'Prep dough for evening service',
      priority: 'HIGH',
      dueDate: null,
      isCompleted: false,
    });

    const taskRes = await createTask(
      new NextRequest('http://localhost/api/restaurant/tasks', {
        method: 'POST',
        body: JSON.stringify({ content: 'Prep dough for evening service', priority: 'HIGH' }),
      })
    );
    expect(taskRes.status).toBe(201);
    expect(mockPrisma.portalActivityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_TASK_CREATED',
          restaurantId: 'rest_1',
        }),
      })
    );

    // Now test GET /api/admin/restaurants/[id]/activity merged + paginated
    const { GET: getActivity } = await import('@/app/api/admin/restaurants/[id]/activity/route');
    mockAdmin('city_kb', 'CITY', ['Karabük']);
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      slug: 'safranbolu-sofrasi',
      autoOpenEnabled: true,
      manualOpenDate: null,
      closedEarlyUntil: null,
      owner: { id: 'owner_1', name: 'Hasan Usta', email: 'owner@replate.com' },
    });
    mockPrisma.portalActivityLog.findMany.mockResolvedValueOnce([
      {
        id: 'pal_1',
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_TASK_CREATED',
        summary: 'Created kitchen task "Prep dough"',
        orderId: null,
        city: 'Karabük',
        details: { changes: [{ field: 'price', label: 'Price', from: 100, to: 120 }] },
        createdAt: new Date('2026-12-11T08:00:00Z'),
        actor: { id: 'owner_1', name: 'Hasan Usta', email: 'owner@replate.com', role: 'RESTAURANT_OWNER' },
      },
    ]);
    mockPrisma.modificationRequest.findMany.mockResolvedValueOnce([
      {
        id: 'mod_1',
        type: 'INFO_UPDATE',
        status: 'APPROVED',
        data: { phone: '+905559998877' },
        originalData: { phone: '+905550001122' },
        adminNote: 'Verified phone',
        createdAt: new Date('2026-12-10T10:00:00Z'),
        updatedAt: new Date('2026-12-10T10:30:00Z'),
      },
    ]);
    mockPrisma.auditLog.findMany.mockResolvedValueOnce([
      {
        id: 'aud_1',
        action: 'MOD_REQUEST_APPROVED',
        details: { summary: 'Approved phone update for Safranbolu Sofrası' },
        ipAddress: '127.0.0.1',
        createdAt: new Date('2026-12-10T10:30:00Z'),
        admin: { id: 'city_kb', name: 'City Admin', email: 'city_kb@replate.com' },
      },
    ]);

    const actRes = await getActivity(
      new NextRequest('http://localhost/api/admin/restaurants/rest_1/activity?page=1&limit=20'),
      { params: Promise.resolve({ id: 'rest_1' }) }
    );
    expect(actRes.status).toBe(200);
    const actJson = await actRes.json();
    expect(actJson.logs).toHaveLength(3);
    expect(actJson.pagination.limit).toBe(20);
    expect(actJson.categoryCounts).toEqual({
      ALL: 3,
      PARTNER_PORTAL: 1,
      MOD_REQUEST: 1,
      ADMIN_AUDIT: 1,
    });
    expect(actJson.availableDays.map((d: { date: string }) => d.date)).toEqual([
      '2026-12-11',
      '2026-12-10',
    ]);
  });

  it('resolves WHO cancelled an order and HOW in GET /api/admin/orders/[orderId]', async () => {
    const { GET } = await import('@/app/api/admin/orders/[orderId]/route');

    mockAdmin('super_1', 'GLOBAL', [], null);
    const cancelledAt = new Date('2026-12-11T06:44:45Z');

    mockPrisma.order.findFirst.mockResolvedValueOnce({
      id: 'ord_cancel_1',
      orderNumber: 'cmxifzv4n008',
      status: 'CANCELLED',
      paymentStatus: 'COMPLETED',
      paymentMethod: 'CREDIT_CARD',
      deliveryType: 'DELIVERY',
      disputeStatus: 'PENDING_REVIEW',
      cancellationReason: 'Customer unreachable after 15 minutes at gate',
      cancelledAt,
      cancelledBy: 'cour_kerem',
      subtotal: 215,
      deliveryFee: 20,
      serviceFee: 10.75,
      tax: 17.2,
      tip: 0,
      discount: 0,
      total: 262.95,
      refundedAmount: 0,
      currency: 'TRY',
      createdAt: new Date('2026-12-11T06:10:00Z'),
      customer: { id: 'cust_1', name: 'Murat Özkan', email: 'murat@customer.com', phone: '+905553000001' },
      restaurant: {
        id: 'rest_bolu',
        name: 'Abant Gölü Restaurant',
        slug: 'abant-golu',
        city: 'Bolu',
        phone: '+903742120000',
        owner: { id: 'own_bolu', name: 'Bolu Partner', email: 'partner7@replate.com', role: 'RESTAURANT_OWNER' },
      },
      courier: {
        id: 'cour_kerem',
        name: 'Kerem Aydın',
        email: 'kerem@courier.com',
        phone: '+905557778899',
        role: 'COURIER',
      },
      items: [{ id: 'it_1', name: 'Signature Main Course', quantity: 1, unitPrice: 215, totalPrice: 215 }],
      statusHistory: [
        {
          id: 'sh_1',
          status: 'CANCELLED',
          note: 'Post-pickup delivery failure reported',
          changedBy: 'cour_kerem',
          createdAt: cancelledAt,
        },
      ],
      payments: [],
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: 'cour_kerem',
        name: 'Kerem Aydın',
        email: 'kerem@courier.com',
        role: 'COURIER',
        employeeNumber: null,
      },
    ]);
    mockPrisma.auditLog.findMany.mockResolvedValueOnce([]);
    mockPrisma.portalActivityLog.findMany.mockResolvedValueOnce([]);

    const res = await GET(new NextRequest('http://localhost/api/admin/orders/cmxifzv4n008'), {
      params: Promise.resolve({ orderId: 'cmxifzv4n008' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.cancellationSummary).not.toBeNull();
    expect(json.cancellationSummary.cancelledBy.name).toBe('Kerem Aydın');
    expect(json.cancellationSummary.cancelledBy.role).toBe('COURIER');
    expect(json.cancellationSummary.channel).toMatch(/Courier Post-Pickup Delivery Failure/i);
    expect(json.cancellationSummary.reason).toContain('Customer unreachable');
    expect(json.orderActivityTrail[0].actorName).toBe('Kerem Aydın');
  });

  it('surfaces connected Customer, Restaurant & Courier when searching an Order in GET /api/admin/search', async () => {
    const { GET } = await import('@/app/api/admin/search/route');

    mockAdmin('city_bolu', 'CITY', ['Bolu']);
    const now = new Date('2026-12-11T06:44:45Z');

    // Matching order by orderNumber, while direct user/restaurant/courier name queries return empty
    mockPrisma.order.findMany.mockResolvedValueOnce([
      {
        id: 'ord_cancel_1',
        orderNumber: 'cmxifzv4n008',
        status: 'CANCELLED',
        paymentStatus: 'COMPLETED',
        paymentMethod: 'CREDIT_CARD',
        deliveryType: 'DELIVERY',
        disputeStatus: 'PENDING_REVIEW',
        total: 262.95,
        refundedAmount: 0,
        currency: 'TRY',
        isRescueOrder: false,
        cancellationReason: 'Customer unreachable',
        cancelledAt: now,
        cancelledBy: 'cour_kerem',
        deliveryCity: 'Bolu',
        createdAt: now,
        customer: {
          id: 'cust_1',
          name: 'Murat Özkan',
          email: 'murat@customer.com',
          phone: '+905553000001',
          role: 'CUSTOMER',
          isActive: true,
          banExpiresAt: null,
          banReason: null,
          createdAt: now,
        },
        restaurant: {
          id: 'rest_bolu',
          name: 'Abant Gölü Restaurant',
          slug: 'abant-golu',
          city: 'Bolu',
          phone: null,
          isActive: true,
          isApproved: true,
          rating: 4.7,
          owner: { id: 'own_bolu', name: 'Bolu Partner', email: 'partner7@replate.com' },
        },
        courier: {
          id: 'cour_kerem',
          name: 'Kerem Aydın',
          email: 'kerem@courier.com',
          phone: '+905557778899',
          role: 'COURIER',
          isActive: true,
          courierProfile: {
            city: 'Bolu',
            vehicleType: 'MOTORCYCLE',
            licensePlate: '14 REP 07',
            isAvailable: true,
            totalDeliveries: 18,
            rating: 4.8,
          },
        },
        items: [{ id: 'it_1', name: 'Signature Main Course', quantity: 1, totalPrice: 215 }],
        statusHistory: [{ status: 'CANCELLED', note: 'Delivery failed', changedBy: 'cour_kerem', createdAt: now }],
      },
    ]);
    // users, restaurants, couriers, tickets direct search return empty — hydration must still populate them!
    mockPrisma.user.findMany
      .mockResolvedValueOnce([]) // direct users
      .mockResolvedValueOnce([]) // direct couriers
      .mockResolvedValueOnce([
        { id: 'cour_kerem', name: 'Kerem Aydın', email: 'kerem@courier.com', role: 'COURIER' },
      ]); // cancelActorMap lookup
    mockPrisma.restaurant.findMany.mockResolvedValueOnce([]);
    mockPrisma.supportTicket.findMany.mockResolvedValueOnce([]);

    const res = await GET(new NextRequest('http://localhost/api/admin/search?q=cmxifzv4n008'));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.scope.tier).toBe('CITY');
    expect(json.scope.cities).toEqual(['Bolu']);
    expect(json.results.orders).toHaveLength(1);
    expect(json.results.orders[0].cancelledBy.name).toBe('Kerem Aydın');

    // Connected Customer, Restaurant & Courier automatically hydrated from the matched Order!
    expect(json.results.users).toHaveLength(1);
    expect(json.results.users[0].name).toBe('Murat Özkan');
    expect(json.results.users[0].linkedFromOrders).toContain('#cmxifzv4n008');

    expect(json.results.restaurants).toHaveLength(1);
    expect(json.results.restaurants[0].name).toBe('Abant Gölü Restaurant');
    expect(json.results.restaurants[0].linkedFromOrders).toContain('#cmxifzv4n008');

    expect(json.results.couriers).toHaveLength(1);
    expect(json.results.couriers[0].name).toBe('Kerem Aydın');
    expect(json.results.couriers[0].linkedFromOrders).toContain('#cmxifzv4n008');

    // City admin does not search platform admins
    expect(json.results.admins).toEqual([]);
  });
});
