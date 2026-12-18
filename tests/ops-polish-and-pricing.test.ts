import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { areCitiesMatching } from '@/lib/city-match';

const mockAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCreateAuditLog = vi.fn();
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });

const mockTx = {
  restaurant: { findUnique: vi.fn() },
  menuItem: { findFirst: vi.fn(), updateMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  nightlyRescueItem: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  nightlyRescueClaim: { create: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn() },
  offer: { findMany: vi.fn() },
  orderGroup: { create: vi.fn() },
  order: { create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  notification: { create: vi.fn() },
  courierProfile: { upsert: vi.fn(), update: vi.fn() },
  user: { update: vi.fn() },
  courierApplication: { update: vi.fn(), create: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
  courierApplicationMessage: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  order: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
  restaurant: { findUnique: vi.fn(), update: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  courierApplication: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn() },
  notification: { createMany: vi.fn() },
  deliveryPricingRule: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/lib/email', () => ({
  sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args),
}));
vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: () => mockRequireAdmin(),
  requireOperationalAdmin: (ctx: { isGlobal: boolean }) =>
    ctx.isGlobal ? { ok: false, status: 403, error: 'Global read-only' } : { ok: true },
  requireRegionalAdmin: (ctx: { adminTier: string }) =>
    ctx.adminTier === 'REGION'
      ? { ok: true }
      : { ok: false, status: 403, error: 'Regional Admin only' },
  isUserInAdminScope: async () => true,
  canAdminAccessCity: (
    ctx: { isGlobal: boolean; effectiveCities?: string[]; adminJurisdiction: string[] },
    city?: string | null
  ) => {
    if (ctx.isGlobal) return true;
    if (!city) return false;
    const pool = ctx.effectiveCities?.length ? ctx.effectiveCities : ctx.adminJurisdiction;
    return pool.some((c) => areCitiesMatching(c, city));
  },
  parseAdminScopeMode: () => 'region',
  expandCityMatchers: (c: string[]) => c,
  buildScopedRestaurantWhere: () => ({}),
  buildScopedOrderWhere: () => ({}),
  buildScopedUserWhere: () => ({}),
  buildScopedModRequestWhere: () => ({}),
  buildScopedCustomerTicketWhere: () => ({}),
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

const TURKEY_REGION_CTX = {
  adminId: 'adm_reg_tr',
  isGlobal: false,
  adminTier: 'REGION' as const,
  adminScopeRegion: 'Turkey',
  supervisorId: null,
  adminJurisdiction: ['Karabük'],
  effectiveCities: ['Karabük', 'Ankara', 'Istanbul', 'Kastamonu', 'Izmir'],
};

const KARABUK_CITY_CTX = {
  adminId: 'adm_city_kbk',
  isGlobal: false,
  adminTier: 'CITY' as const,
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_reg_tr',
  adminJurisdiction: ['Karabük'],
  effectiveCities: ['Karabük'],
};

const GLOBAL_CTX = {
  adminId: 'adm_global',
  isGlobal: true,
  adminTier: 'GLOBAL' as const,
  adminScopeRegion: null,
  supervisorId: null,
  adminJurisdiction: [],
  effectiveCities: [],
};

describe('1. Courier Pre-Pickup Release vs. Post-Pickup Cancel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('blocks courier from cancelling BEFORE pickup (400) and allows RELEASE back to available queue (200)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_pre',
      orderNumber: 'RP-PRE1',
      customerId: 'cust_1',
      courierId: 'cour_1',
      status: 'READY_FOR_PICKUP',
      paymentMethod: 'CASH',
      restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', ownerId: 'owner_1' },
    });

    const { PATCH } = await import('@/app/api/courier/orders/[id]/status/route');

    // Attempt to CANCEL before pickup -> 400
    const cancelRes = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_pre/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'CANCELLED', note: 'Changed my mind' }),
      }),
      { params: Promise.resolve({ id: 'ord_pre' }) }
    );
    expect(cancelRes.status).toBe(400);
    expect((await cancelRes.json()).error).toMatch(/Release Order/i);

    // RELEASE before pickup -> 200, unassigns courierId, preserves READY_FOR_PICKUP
    mockTx.order.update.mockResolvedValue({
      id: 'ord_pre',
      status: 'READY_FOR_PICKUP',
      courierId: null,
    });
    const releaseRes = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_pre/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'RELEASE', note: 'Flat tire on way to restaurant' }),
      }),
      { params: Promise.resolve({ id: 'ord_pre' }) }
    );
    expect(releaseRes.status).toBe(200);
    const json = await releaseRes.json();
    expect(json.released).toBe(true);
    expect(json.order.status).toBe('READY_FOR_PICKUP');
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ courierId: null }),
      })
    );
  });

  it('blocks RELEASE once order has been PICKED_UP (400)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_post',
      orderNumber: 'RP-POST1',
      customerId: 'cust_1',
      courierId: 'cour_1',
      status: 'PICKED_UP',
      paymentMethod: 'CASH',
      restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', ownerId: 'owner_1' },
    });

    const { PATCH } = await import('@/app/api/courier/orders/[id]/status/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/courier/orders/ord_post/status', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'RELEASE', note: 'Cannot complete now' }),
      }),
      { params: Promise.resolve({ id: 'ord_post' }) }
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/already been picked up/i);
  });
});

describe('2. Admin Order Reactivation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('reactivates a CANCELLED non-refunded order back to CONFIRMED with audit log and notifications', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: KARABUK_CITY_CTX });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_canc',
      orderNumber: 'RP-CANC1',
      status: 'CANCELLED',
      paymentStatus: 'PENDING',
      total: 185,
      customerId: 'cust_1',
      customer: { id: 'cust_1', name: 'Ali Yılmaz' },
      restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', ownerId: 'owner_1' },
      items: [],
    });
    mockTx.order.update.mockResolvedValue({
      id: 'ord_canc',
      orderNumber: 'RP-CANC1',
      status: 'CONFIRMED',
      total: 185,
    });

    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'reactivate_order',
          id: 'ord_canc',
          reason: 'Customer cancelled by mistake',
        }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'CONFIRMED',
          cancelledAt: null,
          courierId: null,
        }),
      })
    );
    expect(mockTx.notification.create).toHaveBeenCalledTimes(2);
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ORDER_REACTIVATED', targetId: 'ord_canc' })
    );
  });

  it('rejects reactivating a REFUNDED order (400)', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: KARABUK_CITY_CTX });
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'ord_ref',
      orderNumber: 'RP-REF1',
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      total: 185,
      customerId: 'cust_1',
      customer: { id: 'cust_1', name: 'Ali' },
      restaurant: { id: 'rest_1', name: 'Safranbolu Sofrası', city: 'Karabük', ownerId: 'owner_1' },
      items: [],
    });

    const { POST } = await import('@/app/api/admin/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reactivate_order', id: 'ord_ref' }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Refunded orders cannot be reactivated/i);
  });
});

describe('3. Regional Admin Creating City Admins Strictly Within Region', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('allows a Turkey Regional Admin to create a City Admin in Ankara and auto-links supervisorId', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'adm_reg_tr', role: 'ADMIN' } });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'adm_reg_tr',
        name: 'Turkey Lead',
        email: 'turkey.admin@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
      })
      .mockResolvedValueOnce(null) // email uniqueness check
      .mockResolvedValueOnce(null); // employeeNumber uniqueness check
    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.user.create.mockResolvedValue({
      id: 'adm_ankara_new',
      name: 'Mert Kaya',
      email: 'mert.ankara@replate.com',
      role: 'ADMIN',
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: 'adm_reg_tr',
      adminJurisdiction: ['Ankara'],
      isActive: true,
    });

    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          firstName: 'Mert',
          surname: 'Kaya',
          email: 'mert.ankara@replate.com',
          employeeNumber: 'ADM-TR-099',
          password: 'StrongPassword#1',
          adminTier: 'CITY',
          adminJurisdiction: ['Ankara'],
        }),
      })
    );

    expect(res.status).toBe(201);
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminTier: 'CITY',
          adminScopeRegion: 'Turkey',
          supervisorId: 'adm_reg_tr',
          adminJurisdiction: ['Ankara'],
        }),
      })
    );
  });

  it('blocks a Turkey Regional Admin from assigning Berlin (403) or creating a REGION/GLOBAL admin (403)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'adm_reg_tr', role: 'ADMIN' } });
    const regUser = {
      id: 'adm_reg_tr',
      name: 'Turkey Lead',
      email: 'turkey.admin@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'REGION',
      adminScopeRegion: 'Turkey',
      supervisorId: null,
      adminJurisdiction: ['Karabük'],
    };

    const { POST } = await import('@/app/api/admin/manage-admins/route');

    // Out-of-region city (Berlin) -> 403
    mockPrisma.user.findUnique.mockResolvedValueOnce(regUser);
    mockPrisma.user.findMany.mockResolvedValueOnce([]);
    const outCityRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          firstName: 'Hans',
          surname: 'Mueller',
          email: 'hans@replate.com',
          password: 'StrongPassword#1',
          adminTier: 'CITY',
          adminJurisdiction: ['Berlin'],
        }),
      })
    );
    expect(outCityRes.status).toBe(403);
    expect((await outCityRes.json()).error).toMatch(/outside your regional jurisdiction/i);

    // Attempting to create REGION admin -> 403
    mockPrisma.user.findUnique.mockResolvedValueOnce(regUser);
    const regTierRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          firstName: 'Second',
          surname: 'Lead',
          email: 'lead2@replate.com',
          password: 'StrongPassword#1',
          adminTier: 'REGION',
          adminScopeRegion: 'Turkey',
          adminJurisdiction: [],
        }),
      })
    );
    expect(regTierRes.status).toBe(403);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });
});

describe('4. Admin Suspend & Reinstate Courier + Appeal Chat', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('blocks suspending courier with in-transit PICKED_UP order (409) and succeeds when clear (200)', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: KARABUK_CITY_CTX });
    const courierRecord = {
      id: 'cour_1',
      name: 'Burak Yıldız',
      email: 'courier1@replate.com',
      phone: '+905551112233',
      role: 'COURIER',
      isActive: true,
      courierProfile: { city: 'Karabük', vehicleType: 'MOTORCYCLE', licensePlate: '78 REP 01' },
      addresses: [],
    };

    const { PATCH } = await import('@/app/api/admin/couriers/[id]/route');

    // In-transit order -> 409
    mockPrisma.user.findUnique.mockResolvedValueOnce(courierRecord);
    mockPrisma.courierApplication.findFirst.mockResolvedValueOnce(null);
    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.order.count.mockResolvedValueOnce(1);

    const conflictRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/couriers/cour_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'SUSPEND', reason: 'Repeated late pickups' }),
      }),
      { params: Promise.resolve({ id: 'cour_1' }) }
    );
    expect(conflictRes.status).toBe(409);

    // Clear of picked-up orders -> 200, reverts role to CUSTOMER & creates SUSPENDED application
    mockPrisma.user.findUnique.mockResolvedValueOnce(courierRecord);
    mockPrisma.courierApplication.findFirst.mockResolvedValueOnce(null);
    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockTx.order.findMany.mockResolvedValueOnce([]);
    mockTx.courierApplication.create.mockResolvedValueOnce({ id: 'app_susp_1' });

    const okRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/couriers/cour_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'SUSPEND', reason: 'Repeated customer complaints' }),
      }),
      { params: Promise.resolve({ id: 'cour_1' }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: 'cour_1' },
      data: { role: 'CUSTOMER' },
    });
    expect(mockTx.courierApplication.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'SUSPENDED',
          reviewNote: 'Repeated customer complaints',
        }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COURIER_SUSPENDED', targetId: 'cour_1' })
    );
  });

  it('keeps SUSPENDED status when suspended carrier sends appeal message and allows admin REINSTATE', async () => {
    // 1. Suspended user sends appeal via POST /api/courier/apply/messages
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'CUSTOMER' } });
    mockPrisma.courierApplication.findUnique.mockResolvedValueOnce({
      id: 'app_susp_1',
      userId: 'cour_1',
      city: 'Karabük',
      status: 'SUSPENDED',
      reviewedByAdminId: 'adm_city_kbk',
      user: { name: 'Burak Yıldız' },
    });
    mockTx.courierApplicationMessage.create.mockResolvedValueOnce({
      id: 'msg_1',
      content: 'Can you please explain the suspension?',
    });

    const { POST: postAppeal } = await import('@/app/api/courier/apply/messages/route');
    const appealRes = await postAppeal(
      new NextRequest('http://localhost:3000/api/courier/apply/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          applicationId: 'app_susp_1',
          content: 'Can you please explain the suspension?',
        }),
      })
    );
    expect(appealRes.status).toBe(201);
    expect(mockTx.courierApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'SUSPENDED' }),
      })
    );

    // 2. Area Admin reinstates courier via PATCH /api/admin/courier-applications/[id]
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: KARABUK_CITY_CTX });
    mockPrisma.courierApplication.findUnique.mockResolvedValueOnce({
      id: 'app_susp_1',
      userId: 'cour_1',
      city: 'Karabük',
      vehicleType: 'MOTORCYCLE',
      licensePlate: '78 REP 01',
      status: 'SUSPENDED',
      user: { id: 'cour_1', name: 'Burak Yıldız', email: 'courier1@replate.com', role: 'CUSTOMER' },
    });
    mockTx.courierApplication.update.mockResolvedValueOnce({ id: 'app_susp_1', status: 'APPROVED' });

    const { PATCH: patchApp } = await import('@/app/api/admin/courier-applications/[id]/route');
    const reinstateRes = await patchApp(
      new NextRequest('http://localhost:3000/api/admin/courier-applications/app_susp_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'REINSTATE', note: 'Issue resolved after review' }),
      }),
      { params: Promise.resolve({ id: 'app_susp_1' }) }
    );
    expect(reinstateRes.status).toBe(200);
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: 'cour_1' },
      data: { role: 'COURIER' },
    });
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COURIER_REINSTATED', targetId: 'cour_1' })
    );
  });

  it('syncs CourierApplication to SUSPENDED when admin demotes COURIER to CUSTOMER via PATCH /api/admin/users/[id]', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: KARABUK_CITY_CTX });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'ali_1',
      name: 'Ali Yılmaz',
      email: 'ali@customer.com',
      phone: '+905551112233',
      role: 'COURIER',
      isActive: true,
      courierProfile: { city: 'Karabük', vehicleType: 'BICYCLE', licensePlate: null },
      addresses: [{ city: 'Karabük' }],
    });
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockTx.order.findMany.mockResolvedValueOnce([]);
    mockTx.courierApplication.findFirst = vi.fn().mockResolvedValueOnce({ id: 'app_ali_1' });
    mockTx.courierApplication.update.mockResolvedValueOnce({ id: 'app_ali_1', status: 'SUSPENDED' });
    mockTx.user.update.mockResolvedValueOnce({
      id: 'ali_1',
      name: 'Ali Yılmaz',
      email: 'ali@customer.com',
      role: 'CUSTOMER',
      isActive: true,
      emailVerified: true,
    });

    const { PATCH } = await import('@/app/api/admin/users/[id]/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/ali_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'CUSTOMER', reason: 'Suspended from Users Directory' }),
      }),
      { params: Promise.resolve({ id: 'ali_1' }) }
    );

    expect(res.status).toBe(200);
    expect(mockTx.courierApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app_ali_1' },
        data: expect.objectContaining({
          status: 'SUSPENDED',
          reviewNote: 'Suspended from Users Directory',
        }),
      })
    );
    expect(mockTx.courierApplicationMessage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          applicationId: 'app_ali_1',
          isFromAdmin: true,
        }),
      })
    );
    expect(mockTx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'ali_1',
          title: 'Courier Access Suspended',
        }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COURIER_SUSPENDED', targetId: 'ali_1' })
    );
  });
});

describe('5. Restaurant Portal Close Early & Checkout Enforcement', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('sets closedEarlyUntil via POST /api/restaurant/early-close and blocks checkout with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      ownerId: 'owner_1',
      name: 'Safranbolu Sofrası',
      slug: 'safranbolu-sofrasi',
      operatingHours: [],
    });
    const tomorrowOpen = new Date(Date.now() + 14 * 60 * 60 * 1000);
    mockPrisma.restaurant.update.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      slug: 'safranbolu-sofrasi',
      closedEarlyUntil: tomorrowOpen,
      closedEarlyReason: 'Sold out for tonight',
    });

    const { POST: earlyClosePost } = await import('@/app/api/restaurant/early-close/route');
    const closeRes = await earlyClosePost(
      new NextRequest('http://localhost:3000/api/restaurant/early-close', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId: 'rest_1',
          closeEarly: true,
          reason: 'Sold out for tonight',
        }),
      })
    );
    expect(closeRes.status).toBe(200);
    const closeJson = await closeRes.json();
    expect(closeJson.isClosedEarly).toBe(true);
    expect(closeJson.closedEarlyUntil).toBeTruthy();

    // Now customer attempts checkout while restaurant is closed early -> 400
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER', email: 'c@test.com' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      latitude: 41.2061,
      longitude: 32.6204,
      isActive: true,
      isApproved: true,
      closedEarlyUntil: tomorrowOpen,
      closedEarlyReason: 'Sold out for tonight',
      deliveryFee: 20,
      minimumOrderAmount: 80,
    });

    const { POST: checkoutPost } = await import('@/app/api/checkout/route');
    const checkoutRes = await checkoutPost(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
          deliveryType: 'DELIVERY',
          deliveryAddress: 'Cumhuriyet Cad. No:10',
          deliveryCity: 'Karabük',
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(checkoutRes.status).toBe(400);
    expect((await checkoutRes.json()).error).toMatch(/closed early/i);
  });
});

describe('6. Regional Delivery Pricing RBAC, Quote API & Checkout Distance Fee', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSendEmail.mockResolvedValue({ success: true });
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('allows Tier-2 Regional Admin to save pricing tiers and blocks City/Global Admins (403)', async () => {
    const { PUT } = await import('@/app/api/admin/delivery-pricing/route');
    const payload = {
      region: 'Turkey',
      city: '',
      currencyCode: 'TRY',
      currencySymbol: '₺',
      tiers: [
        { maxKm: 3, fee: 25, label: '0–3 km' },
        { maxKm: 8, fee: 45, label: '3–8 km' },
      ],
      maxDistanceKm: 15,
      outOfRangePolicy: 'SURCHARGE',
      overflowFee: 70,
    };

    // City Admin -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: KARABUK_CITY_CTX });
    const cityRes = await PUT(
      new NextRequest('http://localhost:3000/api/admin/delivery-pricing', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(cityRes.status).toBe(403);

    // Global Admin -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: GLOBAL_CTX });
    const globalRes = await PUT(
      new NextRequest('http://localhost:3000/api/admin/delivery-pricing', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(globalRes.status).toBe(403);

    // Regional Admin -> 200 + audit log
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: TURKEY_REGION_CTX });
    mockPrisma.deliveryPricingRule.upsert.mockResolvedValueOnce({
      id: 'rule_tr',
      ...payload,
      isActive: true,
    });
    const regRes = await PUT(
      new NextRequest('http://localhost:3000/api/admin/delivery-pricing', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(regRes.status).toBe(200);
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DELIVERY_PRICING_UPDATED', targetId: 'rule_tr' })
    );
  });

  it('computes authoritative GPS distance fee in GET /api/delivery-fee and POST /api/checkout', async () => {
    mockPrisma.deliveryPricingRule.findMany.mockResolvedValue([
      {
        id: 'rule_tr',
        region: 'Turkey',
        city: '',
        currencyCode: 'TRY',
        currencySymbol: '₺',
        tiers: [
          { maxKm: 3, fee: 20, label: 'Same Neighborhood (0–3 km)' },
          { maxKm: 7, fee: 40, label: 'Nearby District (3–7 km)' },
          { maxKm: 15, fee: 60, label: 'Across City (7–15 km)' },
        ],
        maxDistanceKm: 20,
        outOfRangePolicy: 'SURCHARGE',
        overflowFee: 80,
        isActive: true,
      },
    ]);

    // Restaurant in Karabük center, customer ~8.1 km away (Safranbolu) -> ₺60 tier!
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      country: 'Turkey',
      latitude: 41.2061,
      longitude: 32.6204,
      deliveryFee: 15, // Old flat fee ignored when GPS exists
      closedEarlyUntil: null,
      closedEarlyReason: null,
    });

    const { GET: quoteGet } = await import('@/app/api/delivery-fee/route');
    const quoteRes = await quoteGet(
      new NextRequest(
        'http://localhost:3000/api/delivery-fee?restaurantId=rest_1&lat=41.2508&lng=32.6942&deliveryType=DELIVERY'
      )
    );
    expect(quoteRes.status).toBe(200);
    const quoteJson = await quoteRes.json();
    expect(quoteJson.fee).toBe(60);
    expect(quoteJson.distanceKm).toBeGreaterThan(7);

    // Checkout applies exact ₺60 server-side distance fee (ignoring flat ₺15)
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER', name: 'Ali', email: 'a@t.com' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      ownerId: 'owner_1',
      city: 'Karabük',
      country: 'Turkey',
      latitude: 41.2061,
      longitude: 32.6204,
      isActive: true,
      isApproved: true,
      closedEarlyUntil: null,
      closedEarlyReason: null,
      deliveryFee: 15,
      minimumOrderAmount: 50,
    });
    mockTx.offer.findMany.mockResolvedValueOnce([]);
    mockTx.menuItem.findFirst.mockResolvedValueOnce({
      id: 'item_1',
      name: 'Kebap',
      price: 100,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    mockTx.orderGroup.create.mockResolvedValueOnce({ id: 'grp_1' });
    mockTx.order.create.mockResolvedValueOnce({
      id: 'ord_dist_1',
      orderNumber: 'RP-DIST1',
      total: 173,
    });

    const { POST: checkoutPost } = await import('@/app/api/checkout/route');
    const res = await checkoutPost(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ menuItemId: 'item_1', restaurantId: 'rest_1', quantity: 1 }],
          deliveryType: 'DELIVERY',
          deliveryAddress: 'Safranbolu Merkez',
          deliveryCity: 'Karabük',
          deliveryLatitude: 41.2508,
          deliveryLongitude: 32.6942,
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockTx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deliveryFee: 60,
          currency: 'TRY',
        }),
      })
    );
  });
});
