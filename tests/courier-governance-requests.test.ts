import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockEmitOrderEvent = vi.fn();

const mockTx = {
  courierProfile: { upsert: vi.fn(), update: vi.fn() },
  courierRequest: { update: vi.fn() },
  courierApplication: { findFirst: vi.fn(), update: vi.fn() },
  user: { update: vi.fn() },
  order: { findMany: vi.fn(), update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn(), findMany: vi.fn() },
  courierProfile: { findUnique: vi.fn(), upsert: vi.fn() },
  courierRequest: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
  courierApplication: { findMany: vi.fn() },
  auditLog: { findMany: vi.fn() },
  order: { count: vi.fn(), findMany: vi.fn() },
  notification: { createMany: vi.fn(), create: vi.fn() },
  portalActivityLog: { create: vi.fn(), findMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/lib/services/order-status', () => ({
  emitOrderEvent: (...args: unknown[]) => mockEmitOrderEvent(...args),
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

function mockCityAdmin(id: string, cities: string[]) {
  mockAuth.mockResolvedValue({
    user: { id, email: `${id}@replate.com`, name: 'City Admin', role: 'ADMIN' },
  });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id,
    name: 'City Admin',
    email: `${id}@replate.com`,
    role: 'ADMIN',
    isActive: true,
    adminTier: 'CITY',
    adminScopeRegion: 'Turkey',
    supervisorId: null,
    adminJurisdiction: cities,
  });
}

describe('Courier Area Lock, City Transfer & Quit Resignation Governance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.portalActivityLog.create.mockResolvedValue({ id: 'pal_1' });
    mockPrisma.notification.createMany.mockResolvedValue({ count: 1 });
  });

  it('locks operating city on POST /api/courier/location (403) while allowing GPS & licensePlate updates', async () => {
    const { POST } = await import('@/app/api/courier/location/route');

    mockAuth.mockResolvedValue({
      user: { id: 'cour_1', email: 'c1@replate.com', name: 'Burak', role: 'COURIER' },
    });
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({ city: 'Karabük' });

    const blockedRes = await POST(
      new NextRequest('http://localhost/api/courier/location', {
        method: 'POST',
        body: JSON.stringify({ city: 'Bolu' }),
      })
    );
    expect(blockedRes.status).toBe(403);
    const blockedJson = await blockedRes.json();
    expect(blockedJson.error).toMatch(/locked/i);

    // Updating GPS + licensePlate succeeds
    mockPrisma.courierProfile.upsert.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      licensePlate: '78 REP 99',
      currentLatitude: 41.21,
      currentLongitude: 32.63,
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);

    const okRes = await POST(
      new NextRequest('http://localhost/api/courier/location', {
        method: 'POST',
        body: JSON.stringify({ latitude: 41.21, longitude: 32.63, licensePlate: '78 rep 99' }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(mockPrisma.courierProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ licensePlate: '78 REP 99', currentLatitude: 41.21 }),
      })
    );
  });

  it('lets couriers submit CITY_CHANGE & QUIT_COURIER requests while blocking quit during in-transit deliveries', async () => {
    const { POST } = await import('@/app/api/courier/requests/route');

    mockAuth.mockResolvedValue({
      user: { id: 'cour_1', email: 'c1@replate.com', name: 'Burak', role: 'COURIER' },
    });

    // 1. Valid CITY_CHANGE request
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({ city: 'Karabük' });
    mockPrisma.courierRequest.findFirst.mockResolvedValueOnce(null);
    mockPrisma.courierRequest.create.mockResolvedValueOnce({
      id: 'creq_1',
      courierId: 'cour_1',
      type: 'CITY_CHANGE',
      currentCity: 'Karabük',
      requestedCity: 'Bolu',
      reason: 'Moving to Bolu next week',
      status: 'PENDING',
      createdAt: new Date(),
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([]);

    const cityRes = await POST(
      new NextRequest('http://localhost/api/courier/requests', {
        method: 'POST',
        body: JSON.stringify({
          type: 'CITY_CHANGE',
          requestedCity: 'Bolu',
          reason: 'Moving to Bolu next week',
        }),
      })
    );
    expect(cityRes.status).toBe(201);
    expect(mockPrisma.portalActivityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'COURIER_CITY_CHANGE_REQUESTED' }),
      })
    );

    // 2. QUIT_COURIER blocked while carrying in-transit order (409)
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce({ city: 'Karabük' });
    mockPrisma.order.count.mockResolvedValueOnce(1);

    const quitBlocked = await POST(
      new NextRequest('http://localhost/api/courier/requests', {
        method: 'POST',
        body: JSON.stringify({
          type: 'QUIT_COURIER',
          reason: 'Stopping deliveries after this semester',
        }),
      })
    );
    expect(quitBlocked.status).toBe(409);
  });

  it('approves CITY_CHANGE (updating courierProfile.city) and approves QUIT_COURIER (reverting role to CUSTOMER & status RESIGNED)', async () => {
    const { PATCH } = await import('@/app/api/admin/courier-requests/[id]/route');

    // 1. Approve CITY_CHANGE
    mockCityAdmin('admin_kb', ['Karabük']);
    mockPrisma.courierRequest.findUnique.mockResolvedValueOnce({
      id: 'creq_1',
      courierId: 'cour_1',
      type: 'CITY_CHANGE',
      currentCity: 'Karabük',
      requestedCity: 'Bolu',
      reason: 'Moving to Bolu',
      status: 'PENDING',
      courier: {
        id: 'cour_1',
        name: 'Burak',
        email: 'c1@replate.com',
        role: 'COURIER',
        courierProfile: { city: 'Karabük', vehicleType: 'MOTORCYCLE', licensePlate: '78 REP 01' },
      },
    });
    mockPrisma.order.count.mockResolvedValueOnce(0);

    const cityApproveRes = await PATCH(
      new NextRequest('http://localhost/api/admin/courier-requests/creq_1', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'APPROVE', reviewNote: 'Approved for Bolu' }),
      }),
      { params: Promise.resolve({ id: 'creq_1' }) }
    );
    expect(cityApproveRes.status).toBe(200);
    expect(mockTx.courierProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { city: 'Bolu' } })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COURIER_CITY_CHANGE_APPROVED' })
    );

    // 2. Approve QUIT_COURIER -> role CUSTOMER + application status RESIGNED
    mockCityAdmin('admin_kst', ['Kastamonu']);
    mockPrisma.courierRequest.findUnique.mockResolvedValueOnce({
      id: 'creq_2',
      courierId: 'cour_2',
      type: 'QUIT_COURIER',
      currentCity: 'Kastamonu',
      requestedCity: null,
      reason: 'Starting university internship',
      status: 'PENDING',
      courier: {
        id: 'cour_2',
        name: 'Deniz',
        email: 'c2@replate.com',
        role: 'COURIER',
        courierProfile: { city: 'Kastamonu', vehicleType: 'BICYCLE', licensePlate: null },
      },
    });
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockTx.order.findMany.mockResolvedValueOnce([]);
    mockTx.courierApplication.findFirst.mockResolvedValueOnce({ id: 'app_2' });

    const quitApproveRes = await PATCH(
      new NextRequest('http://localhost/api/admin/courier-requests/creq_2', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'APPROVE', reviewNote: 'Thanks for delivering with us!' }),
      }),
      { params: Promise.resolve({ id: 'creq_2' }) }
    );
    expect(quitApproveRes.status).toBe(200);
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: 'cour_2' },
      data: { role: 'CUSTOMER' },
    });
    expect(mockTx.courierApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'app_2' },
        data: expect.objectContaining({ status: 'RESIGNED' }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'COURIER_RESIGNATION_APPROVED' })
    );
  });

  it('logs manual courier GPS updates to PortalActivityLog without spamming silent GPS heartbeats', async () => {
    const { POST } = await import('@/app/api/courier/location/route');

    mockAuth.mockResolvedValue({
      user: { id: 'cour_1', email: 'c1@replate.com', name: 'Burak', role: 'COURIER' },
    });

    // Silent GPS watch tick -> no PortalActivityLog created
    mockPrisma.courierProfile.upsert.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      currentLatitude: 41.21,
      currentLongitude: 32.63,
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);

    const silentRes = await POST(
      new NextRequest('http://localhost/api/courier/location', {
        method: 'POST',
        body: JSON.stringify({ latitude: 41.21, longitude: 32.63 }),
      })
    );
    expect(silentRes.status).toBe(200);
    expect(mockPrisma.portalActivityLog.create).not.toHaveBeenCalled();

    // Explicit manual GPS save -> records COURIER_LOCATION_UPDATED
    mockPrisma.courierProfile.upsert.mockResolvedValueOnce({
      userId: 'cour_1',
      city: 'Karabük',
      currentLatitude: 41.22,
      currentLongitude: 32.64,
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);

    const manualRes = await POST(
      new NextRequest('http://localhost/api/courier/location', {
        method: 'POST',
        body: JSON.stringify({
          latitude: 41.22,
          longitude: 32.64,
          manualLocationUpdate: true,
        }),
      })
    );
    expect(manualRes.status).toBe(200);
    expect(mockPrisma.portalActivityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: 'cour_1',
          actorRole: 'COURIER',
          action: 'COURIER_LOCATION_UPDATED',
        }),
      })
    );
  });

  it('merges COURIER_REQUEST, COURIER_PORTAL, and rich COURIER_REQUEST audit logs in GET /api/admin/couriers/[id]', async () => {
    const { GET } = await import('@/app/api/admin/couriers/[id]/route');

    mockCityAdmin('admin_kb', ['Karabük']);
    const now = new Date('2026-09-11T06:30:00Z');

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cour_1',
      name: 'Burak Demir',
      email: 'c1@replate.com',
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
        currentLatitude: 41.207,
        currentLongitude: 32.622,
        lastLocationAt: now,
        totalDeliveries: 42,
        rating: 4.9,
      },
      addresses: [],
      courierApplications: [
        {
          id: 'app_1',
          city: 'Karabük',
          status: 'APPROVED',
          reviewNote: null,
          reviewedAt: now,
        },
      ],
    });
    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.courierRequest.findMany.mockResolvedValueOnce([
      {
        id: 'creq_1',
        type: 'CITY_CHANGE',
        currentCity: 'Karabük',
        requestedCity: 'Bolu',
        reason: 'Relocating to Bolu campus',
        status: 'PENDING',
        reviewNote: null,
        reviewedAt: null,
        createdAt: new Date('2026-09-11T06:15:00Z'),
        reviewedByAdmin: null,
      },
    ]);
    mockPrisma.courierApplication.findMany.mockResolvedValueOnce([{ id: 'app_1' }]);
    mockPrisma.auditLog.findMany.mockResolvedValueOnce([
      {
        id: 'audit_req_1',
        action: 'COURIER_CITY_CHANGE_APPROVED',
        targetId: 'creq_1',
        targetType: 'COURIER_REQUEST',
        details: {
          summary: 'Approved courier city transfer for Burak Demir: Karabük → Bolu',
          city: 'Bolu',
          reason: 'Verified Bolu address',
        },
        createdAt: new Date('2026-09-11T06:20:00Z'),
        admin: { name: 'Kemal Demir', email: 'admin.karabuk@replate.com' },
      },
    ]);
    mockPrisma.portalActivityLog.findMany.mockResolvedValueOnce([
      {
        id: 'plog_gps',
        action: 'COURIER_LOCATION_UPDATED',
        summary: 'Courier updated GPS position to 41.20700, 32.62200',
        city: 'Karabük',
        orderId: null,
        createdAt: new Date('2026-09-11T06:10:00Z'),
      },
    ]);

    const res = await GET(new NextRequest('http://localhost/api/admin/couriers/cour_1'), {
      params: Promise.resolve({ id: 'cour_1' }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: expect.arrayContaining([
            { targetId: 'cour_1', targetType: 'USER' },
            { targetId: { in: ['creq_1'] }, targetType: 'COURIER_REQUEST' },
            { targetId: { in: ['app_1'] }, targetType: 'COURIER_APPLICATION' },
          ]),
        },
      })
    );

    const categories = json.activityLogs.map((l: { category: string }) => l.category);
    expect(categories).toContain('COURIER_REQUEST');
    expect(categories).toContain('COURIER_PORTAL');
    expect(categories).toContain('ACCOUNT_AUDIT');

    const auditEntry = json.activityLogs.find(
      (l: { category: string }) => l.category === 'ACCOUNT_AUDIT'
    );
    expect(auditEntry.description).toContain('Approved courier city transfer for Burak Demir');
    expect(auditEntry.description).toContain('Kemal Demir');

    const requestEntry = json.activityLogs.find(
      (l: { category: string }) => l.category === 'COURIER_REQUEST'
    );
    expect(requestEntry.title).toContain('Karabük → Bolu');
    expect(requestEntry.description).toContain('Relocating to Bolu campus');
  });
});
