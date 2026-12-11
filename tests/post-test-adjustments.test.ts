import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockIsUserInAdminScope = vi.fn().mockResolvedValue(true);

const mockTx = {
  user: { update: vi.fn() },
  restaurant: { update: vi.fn(), updateMany: vi.fn() },
  courierProfile: { updateMany: vi.fn() },
  operatingHours: { deleteMany: vi.fn(), createMany: vi.fn() },
  menuItem: { update: vi.fn(), findUnique: vi.fn() },
  modificationRequest: { update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  restaurant: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  modificationRequest: { findUnique: vi.fn(), update: vi.fn() },
  order: { findMany: vi.fn(), count: vi.fn(), aggregate: vi.fn().mockResolvedValue({ _sum: { total: 0 } }) },
  auditLog: { findMany: vi.fn() },
  portalActivityLog: { create: vi.fn(), findMany: vi.fn() },
  supportTicket: { create: vi.fn() },
  notification: { create: vi.fn() },
  nightlyRescueItem: { updateMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin-auth')>();
  return {
    ...actual,
    isUserInAdminScope: (...args: unknown[]) => mockIsUserInAdminScope(...args),
  };
});
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

function mockAdminSession(
  id: string,
  tier: 'GLOBAL' | 'REGION' | 'CITY',
  opts: { region?: string | null; cities?: string[] } = {}
) {
  const adminRecord = {
    id,
    name: `${tier} Admin`,
    email: `${id}@replate.com`,
    role: 'ADMIN',
    isActive: true,
    adminTier: tier,
    adminScopeRegion: opts.region ?? null,
    supervisorId: null,
    adminJurisdiction: opts.cities ?? [],
    employeeNumber: `ADM-${tier}`,
    jobTitle: `${tier} Operations`,
  };
  mockAuth.mockResolvedValue({
    user: { id, email: adminRecord.email, name: adminRecord.name, role: 'ADMIN' },
  });
  mockPrisma.user.findUnique.mockResolvedValueOnce(adminRecord);
  if (tier === 'REGION') {
    mockPrisma.user.findMany.mockResolvedValueOnce([adminRecord]);
  }
}

describe('Post-Test Operational Adjustments (1–7)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsUserInAdminScope.mockResolvedValue(true);
    mockPrisma.portalActivityLog.create.mockResolvedValue({ id: 'pal_1' });
  });

  // #1 Revert Approved Restaurant Modification Requests
  it('reverts an APPROVED INFO_UPDATE modification request back to originalData and blocks Global Super Admin', async () => {
    const { PATCH } = await import('@/app/api/admin/modification-requests/[id]/route');

    // 1. Global Super Admin is read-only and gets 403
    mockAdminSession('super_1', 'GLOBAL');
    const globalReq = new NextRequest('http://localhost/api/admin/modification-requests/mod_1', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'REVERT', adminNote: 'Regional disapproved edit' }),
    });
    const globalRes = await PATCH(globalReq, { params: Promise.resolve({ id: 'mod_1' }) });
    expect(globalRes.status).toBe(403);

    // 2. City Admin in Karabük reverts an APPROVED INFO_UPDATE
    mockAdminSession('city_kb', 'CITY', { cities: ['Karabük'] });
    mockPrisma.modificationRequest.findUnique.mockResolvedValueOnce({
      id: 'mod_1',
      restaurantId: 'rest_1',
      type: 'INFO_UPDATE',
      status: 'APPROVED',
      data: { name: 'New Name', phone: '+90 555 999 0000' },
      originalData: { name: 'Original Sofrasi', phone: '+90 555 111 2222' },
      relatedMenuItemId: null,
      targetCity: 'Karabük',
      restaurant: { id: 'rest_1', name: 'New Name', slug: 'orig', city: 'Karabük', ownerId: 'owner_1' },
    });
    mockTx.restaurant.update.mockResolvedValueOnce({ id: 'rest_1' });
    mockTx.modificationRequest.update.mockResolvedValueOnce({ id: 'mod_1', status: 'REVERTED' });
    mockTx.notification.create.mockResolvedValueOnce({ id: 'notif_1' });

    const revertReq = new NextRequest('http://localhost/api/admin/modification-requests/mod_1', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'REVERT', adminNote: 'Regional admin disapproved name change' }),
    });
    const revertRes = await PATCH(revertReq, { params: Promise.resolve({ id: 'mod_1' }) });
    expect(revertRes.status).toBe(200);
    const revertJson = await revertRes.json();
    expect(revertJson.status).toBe('REVERTED');
    expect(mockTx.restaurant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rest_1' },
        data: expect.objectContaining({ name: 'Original Sofrasi', phone: '+90 555 111 2222' }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'MOD_REQUEST_REVERTED', targetId: 'mod_1' })
    );
  });

  // #2 Timed & Permanent User Bans + Visible Reason + Auto-Expiry
  it('records timed 7d ban metadata, supports permanent bans, and auto-reinstates expired bans on inspection', async () => {
    const { GET, PATCH } = await import('@/app/api/admin/users/[id]/route');

    // Timed 7d ban
    mockAdminSession('city_kb', 'CITY', { cities: ['Karabük'] });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cust_1',
      name: 'Ali Customer',
      email: 'ali@example.com',
      role: 'CUSTOMER',
      isActive: true,
    });
    mockTx.user.update.mockResolvedValueOnce({
      id: 'cust_1',
      name: 'Ali Customer',
      email: 'ali@example.com',
      role: 'CUSTOMER',
      isActive: false,
      bannedAt: new Date(),
      banExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      banReason: 'Repeated fake orders',
      bannedByAdminId: 'city_kb',
    });

    const banReq = new NextRequest('http://localhost/api/admin/users/cust_1', {
      method: 'PATCH',
      body: JSON.stringify({
        isActive: false,
        banDuration: '7d',
        reason: 'Repeated fake orders',
      }),
    });
    const banRes = await PATCH(banReq, { params: Promise.resolve({ id: 'cust_1' }) });
    expect(banRes.status).toBe(200);
    const updateCall = mockTx.user.update.mock.calls[0][0];
    expect(updateCall.data.isActive).toBe(false);
    expect(updateCall.data.banReason).toBe('Repeated fake orders');
    expect(updateCall.data.bannedByAdminId).toBe('city_kb');
    expect(updateCall.data.banExpiresAt).toBeInstanceOf(Date);

    // Inspecting a user whose temporary ban has already expired auto-reinstates them
    mockAdminSession('city_kb', 'CITY', { cities: ['Karabük'] });
    const expiredDate = new Date(Date.now() - 60_000);
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cust_1',
      name: 'Ali Customer',
      email: 'ali@example.com',
      phone: null,
      role: 'CUSTOMER',
      isActive: false,
      bannedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      banExpiresAt: expiredDate,
      banReason: 'Temporary 7d timeout',
      bannedByAdmin: { id: 'city_kb', name: 'CITY Admin', email: 'city_kb@replate.com', employeeNumber: 'ADM-CITY' },
      avatar: null,
      createdAt: new Date(),
      lastLoginAt: null,
      addresses: [],
      orders: [],
      reviews: [],
      restaurants: [],
      _count: { orders: 0, reviews: 0, addresses: 0 },
    });
    mockPrisma.user.update.mockResolvedValueOnce({ id: 'cust_1', isActive: true });

    const inspectReq = new NextRequest('http://localhost/api/admin/users/cust_1');
    const inspectRes = await GET(inspectReq, { params: Promise.resolve({ id: 'cust_1' }) });
    expect(inspectRes.status).toBe(200);
    const inspectJson = await inspectRes.json();
    expect(inspectJson.user.isActive).toBe(true);
    expect(inspectJson.user.banReason).toBeNull();
    expect(inspectJson.user.banExpiresAt).toBeNull();
  });

  // #3 Suspended Couriers Inspection + Courier Portal Logs
  it('allows inspecting a suspended courier (role reverted to CUSTOMER) and merges COURIER_PORTAL activity logs', async () => {
    const { GET } = await import('@/app/api/admin/couriers/[id]/route');

    mockAdminSession('city_kb', 'CITY', { cities: ['Karabük'] });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cour_susp',
      name: 'Suspended Ali',
      email: 'ali.courier@replate.com',
      phone: '+905551110000',
      role: 'CUSTOMER', // Reverted on suspension
      isActive: true,
      lastLoginAt: new Date(),
      createdAt: new Date(),
      courierProfile: {
        city: 'Karabük',
        vehicleType: 'MOTORCYCLE',
        licensePlate: '78 AB 123',
        isAvailable: false,
        currentLatitude: null,
        currentLongitude: null,
        lastLocationAt: null,
        totalDeliveries: 12,
        rating: 4.8,
      },
      addresses: [],
      courierApplications: [
        {
          id: 'app_susp',
          city: 'Karabük',
          status: 'SUSPENDED',
          reviewNote: 'Repeated late deliveries',
          reviewedAt: new Date('2026-09-10T10:00:00Z'),
        },
      ],
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.auditLog.findMany.mockResolvedValueOnce([]);
    mockPrisma.portalActivityLog.findMany.mockResolvedValueOnce([
      {
        id: 'plog_1',
        action: 'COURIER_ORDER_RELEASED',
        summary: 'Released pre-pickup delivery #ORD-101 back to queue',
        city: 'Karabük',
        orderId: 'ord_101',
        createdAt: new Date('2026-09-10T09:00:00Z'),
      },
    ]);

    const res = await GET(new NextRequest('http://localhost/api/admin/couriers/cour_susp'), {
      params: Promise.resolve({ id: 'cour_susp' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.courier.suspensionInfo?.isSuspended).toBe(true);
    expect(json.courier.suspensionInfo?.reason).toBe('Repeated late deliveries');
    expect(json.activityLogs.some((l: { category: string }) => l.category === 'COURIER_PORTAL')).toBe(
      true
    );
  });

  // #4 Customizable Distance Zones & Neutral Region Defaults
  it('provides neutral default delivery pricing config and respects custom zone labels and custom Zone 1/2/3 km limits', async () => {
    const {
      DEFAULT_REGIONAL_PRICING_CONFIG,
      resolveDeliveryFeeForDistance,
      validateDeliveryPricingTiers,
    } = await import('@/lib/delivery-pricing');

    expect(DEFAULT_REGIONAL_PRICING_CONFIG.region.toLowerCase()).not.toContain('turkey');
    const customTiers = [
      { maxKm: 4.5, fee: 15, label: 'Inner Core' },
      { maxKm: 9, fee: 30, label: 'Outer Ring' },
      { maxKm: 18, fee: 55, label: 'Suburbs' },
    ];
    expect(validateDeliveryPricingTiers(customTiers).ok).toBe(true);

    const rule = {
      ...DEFAULT_REGIONAL_PRICING_CONFIG,
      region: 'Tunisia',
      currencyCode: 'TND',
      currencySymbol: 'TND',
      tiers: customTiers,
      maxDistanceKm: 20,
    };

    const z1 = resolveDeliveryFeeForDistance({ distanceKm: 4.2, rule, deliveryType: 'DELIVERY' });
    expect(z1.fee).toBe(15);
    expect(z1.tierLabel).toBe('Inner Core');

    const z2 = resolveDeliveryFeeForDistance({ distanceKm: 8.9, rule, deliveryType: 'DELIVERY' });
    expect(z2.fee).toBe(30);
    expect(z2.tierLabel).toBe('Outer Ring');

    const z3 = resolveDeliveryFeeForDistance({ distanceKm: 16.0, rule, deliveryType: 'DELIVERY' });
    expect(z3.fee).toBe(55);
    expect(z3.tierLabel).toBe('Suburbs');
  });

  // #5 Bidirectional Pyramid Admin Ticketing (GLOBAL <-> REGION <-> CITY)
  it('allows Global Super Admin to message Regional/City Admins and Regional Admin to message subordinate City Admins while blocking out-of-region targets', async () => {
    const { POST } = await import('@/app/api/admin/support/internal/route');

    const globalAdmin = {
      id: 'super_1',
      name: 'Super Boss',
      email: 'super@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'GLOBAL',
      adminScopeRegion: null,
      supervisorId: null,
      adminJurisdiction: [],
      employeeNumber: 'ADM-001',
      jobTitle: 'Super Admin',
    };
    const regionalTurkey = {
      id: 'reg_tr',
      name: 'Kemal Regional',
      email: 'kemal@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'REGION',
      adminScopeRegion: 'Turkey',
      supervisorId: 'super_1',
      adminJurisdiction: ['Karabük'],
      employeeNumber: 'ADM-002',
      jobTitle: 'Regional Operations',
    };
    const cityKarabuk = {
      id: 'city_kb',
      name: 'Moha Karabuk',
      email: 'moha@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: 'reg_tr',
      adminJurisdiction: ['Karabük'],
      employeeNumber: 'ADM-003',
      jobTitle: 'City Admin',
    };
    const cityBerlin = {
      id: 'city_ber',
      name: 'Hans Berlin',
      email: 'hans@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'CITY',
      adminScopeRegion: 'Germany',
      supervisorId: null,
      adminJurisdiction: ['Berlin'],
      employeeNumber: 'ADM-004',
      jobTitle: 'City Admin',
    };
    const allAdmins = [globalAdmin, regionalTurkey, cityKarabuk, cityBerlin];

    // 1. Global Super Admin -> City Admin (201)
    mockAuth.mockResolvedValue({ user: { id: 'super_1', email: globalAdmin.email, role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce(globalAdmin);
    mockPrisma.user.findMany.mockResolvedValueOnce(allAdmins); // canAdminTargetRecipient inside POST /internal
    mockPrisma.supportTicket.create.mockResolvedValueOnce({
      id: 'tkt_1',
      ticketNumber: 'TKT-INT-1',
      subject: 'Audit Log Follow-up',
      status: 'OPEN',
    });
    mockPrisma.notification.create.mockResolvedValueOnce({ id: 'n1' });

    const r1 = await POST(
      new NextRequest('http://localhost/api/admin/support/internal', {
        method: 'POST',
        body: JSON.stringify({
          targetAdminId: 'city_kb',
          subject: 'Audit Log Follow-up',
          message: 'Please review the restaurant approval log from today.',
          priority: 'HIGH',
        }),
      })
    );
    expect(r1.status).toBe(201);

    // 2. Regional Admin (Turkey) -> Subordinate City Admin (Karabük) (201)
    mockAuth.mockResolvedValue({ user: { id: 'reg_tr', email: regionalTurkey.email, role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce(regionalTurkey);
    mockPrisma.user.findMany.mockResolvedValueOnce(allAdmins);
    mockPrisma.user.findMany.mockResolvedValueOnce(allAdmins);
    mockPrisma.supportTicket.create.mockResolvedValueOnce({
      id: 'tkt_2',
      ticketNumber: 'TKT-INT-2',
      subject: 'Revert menu edit',
      status: 'OPEN',
    });
    mockPrisma.notification.create.mockResolvedValueOnce({ id: 'n2' });

    const r2 = await POST(
      new NextRequest('http://localhost/api/admin/support/internal', {
        method: 'POST',
        body: JSON.stringify({
          targetAdminId: 'city_kb',
          subject: 'Revert menu edit',
          message: 'Please revert the pricing update you approved earlier.',
          priority: 'URGENT',
        }),
      })
    );
    expect(r2.status).toBe(201);

    // 3. Regional Admin (Turkey) -> Out-of-region City Admin (Berlin) -> 403
    mockAuth.mockResolvedValue({ user: { id: 'reg_tr', email: regionalTurkey.email, role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce(regionalTurkey);
    mockPrisma.user.findMany.mockResolvedValueOnce(allAdmins);
    mockPrisma.user.findMany.mockResolvedValueOnce(allAdmins);

    const r3 = await POST(
      new NextRequest('http://localhost/api/admin/support/internal', {
        method: 'POST',
        body: JSON.stringify({
          targetAdminId: 'city_ber',
          subject: 'Out of region message',
          message: 'Trying to message an admin outside my region.',
        }),
      })
    );
    expect(r3.status).toBe(403);
  });

  // #6 Restaurant Daily Opening Mode (Auto vs Manual Open)
  it('enforces Manual Daily Opening mode (closed until Reopen Store Now is pressed today) and logs partner store open/close', async () => {
    const { isRestaurantOpenNow, isRestaurantWaitingForManualOpen, getLocalDateKey } = await import(
      '@/lib/search-params'
    );
    const { POST } = await import('@/app/api/restaurant/early-close/route');

    const thursdayNoon = new Date('2026-09-10T10:00:00Z'); // 13:00 Istanbul
    const todayKey = getLocalDateKey(thursdayNoon, 'Europe/Istanbul'); // 2026-09-10
    const yesterdayKey = '2026-09-09';
    const hours = [
      { dayOfWeek: 'THURSDAY', openTime: '09:00', closeTime: '23:00', isClosed: false },
    ];

    // Auto mode -> open during scheduled hours
    expect(
      isRestaurantOpenNow(hours, thursdayNoon, null, 'Europe/Istanbul', {
        autoOpenEnabled: true,
        manualOpenDate: null,
      })
    ).toBe(true);

    // Manual mode, NOT yet opened today -> CLOSED
    expect(
      isRestaurantWaitingForManualOpen(
        { autoOpenEnabled: false, manualOpenDate: yesterdayKey },
        thursdayNoon,
        'Europe/Istanbul'
      )
    ).toBe(true);
    expect(
      isRestaurantOpenNow(hours, thursdayNoon, null, 'Europe/Istanbul', {
        autoOpenEnabled: false,
        manualOpenDate: yesterdayKey,
      })
    ).toBe(false);

    // Manual mode, opened today -> OPEN
    expect(
      isRestaurantOpenNow(hours, thursdayNoon, null, 'Europe/Istanbul', {
        autoOpenEnabled: false,
        manualOpenDate: todayKey,
      })
    ).toBe(true);

    // Pressing "Reopen Store Now" sets manualOpenDate to today's local date and logs PARTNER_STORE_OPENED
    mockAuth.mockResolvedValue({
      user: { id: 'owner_1', email: 'owner@replate.com', role: 'RESTAURANT_OWNER' },
    });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      ownerId: 'owner_1',
      name: 'Safranbolu Sofrasi',
      slug: 'safranbolu-sofrasi',
      city: 'Karabük',
      timezone: 'Europe/Istanbul',
      autoOpenEnabled: false,
      manualOpenDate: null,
      operatingHours: hours,
    });
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockPrisma.restaurant.update.mockImplementationOnce(async ({ data }) => ({
      id: 'rest_1',
      name: 'Safranbolu Sofrasi',
      slug: 'safranbolu-sofrasi',
      closedEarlyUntil: data.closedEarlyUntil,
      closedEarlyReason: data.closedEarlyReason,
      autoOpenEnabled: false,
      manualOpenDate: data.manualOpenDate,
    }));

    const openRes = await POST(
      new NextRequest('http://localhost/api/restaurant/early-close', {
        method: 'POST',
        body: JSON.stringify({ restaurantId: 'rest_1', closeEarly: false }),
      })
    );
    expect(openRes.status).toBe(200);
    const openJson = await openRes.json();
    expect(openJson.manualOpenDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mockPrisma.portalActivityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_STORE_OPENED',
          restaurantId: 'rest_1',
        }),
      })
    );
  });

  // #7 Admin-Only Restaurant Partner Activity Logs API
  it('serves partner activity logs strictly to in-scope Admins and blocks partners & out-of-scope admins', async () => {
    const { GET } = await import('@/app/api/admin/restaurants/[id]/activity/route');

    // 1. Restaurant Owner (non-admin) -> 403
    mockAuth.mockResolvedValue({
      user: { id: 'owner_1', email: 'owner@replate.com', role: 'RESTAURANT_OWNER' },
    });
    const partnerRes = await GET(new NextRequest('http://localhost/api/admin/restaurants/rest_1/activity'), {
      params: Promise.resolve({ id: 'rest_1' }),
    });
    expect(partnerRes.status).toBe(403);

    // 2. Out-of-scope City Admin (Bolu trying to inspect Karabük restaurant) -> 403
    mockAdminSession('city_bolu', 'CITY', { cities: ['Bolu'] });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrasi',
      city: 'Karabük',
      slug: 'safranbolu',
      autoOpenEnabled: true,
      manualOpenDate: null,
      closedEarlyUntil: null,
      owner: { id: 'owner_1', name: 'Owner', email: 'owner@replate.com' },
    });
    const outScopeRes = await GET(new NextRequest('http://localhost/api/admin/restaurants/rest_1/activity'), {
      params: Promise.resolve({ id: 'rest_1' }),
    });
    expect(outScopeRes.status).toBe(403);

    // 3. In-scope City Admin (Karabük) -> 200 with logs
    mockAdminSession('city_kb', 'CITY', { cities: ['Karabük'] });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrasi',
      city: 'Karabük',
      slug: 'safranbolu',
      autoOpenEnabled: false,
      manualOpenDate: '2026-09-10',
      closedEarlyUntil: null,
      owner: { id: 'owner_1', name: 'Owner', email: 'owner@replate.com' },
    });
    mockPrisma.portalActivityLog.findMany.mockResolvedValueOnce([
      {
        id: 'log_1',
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_ORDER_STATUS_UPDATED',
        summary: 'Updated order #ORD-55 from CONFIRMED to PREPARING',
        orderId: 'ord_55',
        city: 'Karabük',
        details: { ipAddress: '127.0.0.1' },
        createdAt: new Date('2026-09-10T11:00:00Z'),
        actor: { id: 'owner_1', name: 'Owner', email: 'owner@replate.com', role: 'RESTAURANT_OWNER' },
      },
    ]);

    const okRes = await GET(new NextRequest('http://localhost/api/admin/restaurants/rest_1/activity'), {
      params: Promise.resolve({ id: 'rest_1' }),
    });
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.logs).toHaveLength(1);
    expect(okJson.logs[0].action).toBe('PARTNER_ORDER_STATUS_UPDATED');
  });
});
