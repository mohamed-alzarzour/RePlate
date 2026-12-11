import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockNotifyAreaAdmins = vi.fn().mockResolvedValue(undefined);

const mockTx = {
  user: { update: vi.fn(), updateMany: vi.fn() },
  modificationRequest: { update: vi.fn(), updateMany: vi.fn() },
  supportTicket: { findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
  restaurant: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
  order: { findMany: vi.fn(), count: vi.fn() },
  courierApplication: { findMany: vi.fn() },
  courierProfile: { findMany: vi.fn() },
  modificationRequest: { findUnique: vi.fn(), findMany: vi.fn(), groupBy: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  menuItem: { findMany: vi.fn() },
  supportTicket: { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  auditLog: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('@/lib/services/support-routing', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/support-routing')>();
  return {
    ...actual,
    notifyAreaAdminsOfNewTicket: (...args: unknown[]) => mockNotifyAreaAdmins(...args),
  };
});
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

function mockCallerGlobal(id = 'admin_global_1') {
  mockAuth.mockResolvedValue({ user: { id, email: 'super@replate.com', role: 'ADMIN' } });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id,
    name: 'Global Super Admin',
    email: 'super@replate.com',
    role: 'ADMIN',
    isActive: true,
    adminTier: 'GLOBAL',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [],
  });
}

function mockCallerRegional(id = 'admin_reg_tr', region = 'Turkey', directCities: string[] = ['Karabük']) {
  mockAuth.mockResolvedValue({ user: { id, email: 'reg@replate.com', role: 'ADMIN' } });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id,
    name: 'Turkey Regional Admin',
    email: 'reg@replate.com',
    role: 'ADMIN',
    isActive: true,
    adminTier: 'REGION',
    adminScopeRegion: region,
    supervisorId: null,
    adminJurisdiction: directCities,
  });
}

describe('Phase F5 — Task 10: Governance Health Radar, Atomic Cleanup, Last-Super-Admin Guard & Deadlock Overrides', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
    mockTx.modificationRequest.updateMany.mockResolvedValue({ count: 0 });
    mockTx.supportTicket.findMany.mockResolvedValue([]);
    mockTx.supportTicket.updateMany.mockResolvedValue({ count: 0 });
    mockTx.user.updateMany.mockResolvedValue({ count: 0 });
  });

  it('blocks deactivating, downgrading, or revoking the last active GLOBAL Super Admin (400)', async () => {
    const { PATCH, DELETE } = await import('@/app/api/admin/manage-admins/route');

    // 1. Attempt to downgrade the sole active GLOBAL Super Admin -> 400
    mockCallerGlobal('super_1');
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'super_1',
      role: 'ADMIN',
      name: 'Only Super Admin',
      surname: null,
      email: 'super@replate.com',
      phone: null,
      employeeNumber: null,
      department: null,
      jobTitle: null,
      isActive: true,
      adminTier: 'GLOBAL',
      adminScopeRegion: null,
      supervisorId: null,
      adminJurisdiction: [],
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: 'super_1', adminTier: 'GLOBAL', adminScopeRegion: null, adminJurisdiction: [] },
    ]);

    const resDowngrade = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'super_1', adminTier: 'REGION', adminScopeRegion: 'Turkey' }),
      })
    );
    expect(resDowngrade.status).toBe(400);
    expect((await resDowngrade.json()).error).toMatch(/last active.*super admin/i);

    // 2. Attempt to revoke the last active GLOBAL Super Admin via DELETE -> 400
    mockCallerGlobal('super_actor');
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'super_sole',
      name: 'Sole Super Admin',
      email: 'sole@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'GLOBAL',
      adminScopeRegion: null,
      supervisorId: null,
      adminJurisdiction: [],
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: 'super_sole', adminTier: 'GLOBAL', adminScopeRegion: null, adminJurisdiction: [] },
    ]);

    const resRevoke = await DELETE(
      new NextRequest('http://localhost:3000/api/admin/manage-admins?id=super_sole', {
        method: 'DELETE',
      })
    );
    expect(resRevoke.status).toBe(400);
    expect((await resRevoke.json()).error).toMatch(/last active.*super admin/i);
  });

  it('deactivating a City Admin atomically unclaims ModificationRequests, resets IN_PROGRESS tickets to OPEN, notifies Regional Admin, and preserves historical audit logs', async () => {
    const { PATCH } = await import('@/app/api/admin/manage-admins/route');
    mockCallerGlobal('super_1');

    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'city_admin_kbk',
      role: 'ADMIN',
      name: 'Karabuk Admin',
      surname: 'Yilmaz',
      email: 'kbk@replate.com',
      phone: null,
      employeeNumber: 'EMP-10',
      department: 'Ops',
      jobTitle: 'City Admin',
      isActive: true,
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: 'reg_admin_tr',
      adminJurisdiction: ['Karabük'],
    });
    mockTx.modificationRequest.updateMany.mockResolvedValueOnce({ count: 2 });
    mockTx.supportTicket.updateMany
      .mockResolvedValueOnce({ count: 3 }) // IN_PROGRESS customer tickets reset to OPEN
      .mockResolvedValueOnce({ count: 1 }); // ADMIN_INTERNAL flagged URGENT
    mockTx.user.update.mockResolvedValueOnce({
      id: 'city_admin_kbk',
      name: 'Karabuk Admin',
      surname: 'Yilmaz',
      email: 'kbk@replate.com',
      phone: null,
      employeeNumber: 'EMP-10',
      department: 'Ops',
      jobTitle: 'City Admin',
      adminNotes: null,
      adminTier: 'CITY',
      adminScopeRegion: 'Turkey',
      supervisorId: 'reg_admin_tr',
      supervisor: null,
      role: 'ADMIN',
      isActive: false,
      adminJurisdiction: ['Karabük'],
      lastLoginAt: null,
      createdAt: new Date(),
    });

    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: 'city_admin_kbk', isActive: false }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockTx.modificationRequest.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { assignedAdminId: 'city_admin_kbk', status: { in: ['PENDING', 'CHANGES_REQUESTED'] } },
        data: { assignedAdminId: null },
      })
    );
    expect(mockTx.supportTicket.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { channel: 'CUSTOMER_SUPPORT', handledByAdminId: 'city_admin_kbk', status: 'IN_PROGRESS' },
        data: { status: 'OPEN', handledByAdminId: null },
      })
    );
    expect(mockTx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'reg_admin_tr',
          type: 'SYSTEM',
        }),
      })
    );

    // Regional Admin can still view historical logs of a revoked subordinate admin via adminScopeRegion matching
    const { GET: getLogs } = await import('@/app/api/admin/logs/route');
    mockCallerRegional('reg_admin_tr', 'Turkey', ['Karabük']);
    // requireAdmin REGION lookup + logs route lookup
    const activeAdmins = [
      {
        id: 'reg_admin_tr',
        name: 'Turkey Regional Admin',
        email: 'reg@replate.com',
        employeeNumber: 'EMP-02',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
      },
    ];
    mockPrisma.user.findMany
      .mockResolvedValueOnce(activeAdmins) // requireAdmin()
      .mockResolvedValueOnce(activeAdmins); // logs route allAdmins
    mockPrisma.auditLog.findMany.mockResolvedValueOnce([
      {
        id: 'log_hist_1',
        action: 'ORDER_CANCELLED',
        adminId: 'revoked_city_admin',
        adminScopeRegion: 'Karabük',
        targetId: 'ord_99',
        targetType: 'ORDER',
        details: { summary: 'Historical action before revocation' },
        ipAddress: '127.0.0.1',
        createdAt: new Date(),
        admin: {
          id: 'revoked_city_admin',
          name: 'Former Karabuk Admin',
          email: 'former@replate.com',
          employeeNumber: 'EMP-09',
          role: 'CUSTOMER',
          isActive: true,
          adminTier: 'CITY',
          adminScopeRegion: null,
          adminJurisdiction: [],
        },
      },
    ]);
    mockPrisma.auditLog.count.mockResolvedValueOnce(1);

    const logRes = await getLogs(new NextRequest('http://localhost:3000/api/admin/logs'));
    expect(logRes.status).toBe(200);
    const logJson = await logRes.json();
    expect(logJson.logs).toHaveLength(1);
    expect(logJson.logs[0].adminId).toBe('revoked_city_admin');
    // Verify the Prisma where clause includes historical adminScopeRegion OR condition
    const findManyCall = mockPrisma.auditLog.findMany.mock.calls[0][0];
    expect(JSON.stringify(findManyCall.where)).toContain('adminScopeRegion');
  });

  it('GET /api/admin/governance-health detects uncovered cities, null-region tickets, orphaned mod requests/tickets, and broken hierarchy', async () => {
    const mod = await import('@/app/api/admin/governance-health/route');
    expect(typeof mod.GET).toBe('function');

    mockCallerGlobal('super_1');
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: 'super_1',
        name: 'Super Admin',
        email: 'super@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'GLOBAL',
        adminScopeRegion: null,
        supervisorId: null,
        adminJurisdiction: [],
      },
      {
        id: 'city_kbk',
        name: 'Karabuk Admin',
        email: 'kbk@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'CITY',
        adminScopeRegion: 'Turkey',
        supervisorId: 'reg_inactive',
        adminJurisdiction: ['Karabük'],
      },
      {
        id: 'reg_inactive',
        name: 'Inactive Region Admin',
        email: 'oldreg@replate.com',
        role: 'ADMIN',
        isActive: false,
        adminTier: 'REGION',
        adminScopeRegion: 'Mars',
        supervisorId: null,
        adminJurisdiction: [],
      },
      {
        id: 'reg_empty',
        name: 'Broken Region Admin',
        email: 'empty@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'UnknownLand',
        supervisorId: null,
        adminJurisdiction: [],
      },
    ]);

    mockPrisma.restaurant.findMany.mockResolvedValueOnce([
      { id: 'r_uncov', name: 'Mars Grill', city: 'Tunis', isApproved: false, isActive: true },
      { id: 'r_kbk', name: 'Safranbolu', city: 'Karabük', isApproved: true, isActive: true },
    ]);
    mockPrisma.courierApplication.findMany.mockResolvedValueOnce([
      { id: 'ca_1', city: 'Tunis', status: 'PENDING' },
    ]);
    mockPrisma.supportTicket.findMany
      .mockResolvedValueOnce([
        // open customer tickets (includes one with region: null and one in uncovered Tunis)
        {
          id: 't_null',
          subject: 'No city attached',
          status: 'OPEN',
          priority: 'HIGH',
          region: null,
          handledByAdminId: null,
          createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
          user: { id: 'u1', name: 'Ali', email: 'ali@test.com', role: 'CUSTOMER' },
        },
        {
          id: 't_tunis',
          subject: 'Tunis help',
          status: 'IN_PROGRESS',
          priority: 'MEDIUM',
          region: 'Tunis',
          handledByAdminId: 'reg_inactive',
          createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
          user: { id: 'u2', name: 'Sami', email: 'sami@test.com', role: 'CUSTOMER' },
        },
      ])
      .mockResolvedValueOnce([
        // open ADMIN_INTERNAL tickets
        {
          id: 't_int_orph',
          subject: 'Need escalation',
          status: 'OPEN',
          priority: 'HIGH',
          targetAdminId: 'reg_inactive',
          createdAt: new Date(),
          user: { id: 'city_kbk', name: 'Karabuk Admin', email: 'kbk@replate.com' },
        },
      ]);
    mockPrisma.order.findMany.mockResolvedValueOnce([
      {
        id: 'ord_stuck',
        status: 'PENDING',
        deliveryType: 'DELIVERY',
        courierId: null,
        createdAt: new Date(Date.now() - 60 * 60 * 1000),
        restaurant: { city: 'Karabük' },
      },
    ]);
    mockPrisma.modificationRequest.findMany.mockResolvedValueOnce([
      {
        id: 'mod_orph',
        type: 'INFO_UPDATE',
        status: 'PENDING',
        targetCity: 'Karabük',
        assignedAdminId: 'reg_inactive',
        createdAt: new Date(),
        restaurant: { id: 'r_kbk', name: 'Safranbolu', city: 'Karabük' },
      },
    ]);
    mockPrisma.courierProfile.findMany.mockResolvedValueOnce([
      { city: 'Karabük', isAvailable: true },
    ]);

    const res = await mod.GET(new NextRequest('http://localhost:3000/api/admin/governance-health'));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.uncoveredCities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          city: 'Tunis',
          pendingRestaurants: 1,
          pendingCourierApps: 1,
          openTickets: 1,
        }),
      ])
    );
    expect(data.nullRegionTickets).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 't_null' })])
    );
    expect(data.orphanedModRequests).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'mod_orph' })])
    );
    expect(data.orphanedTickets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 't_tunis' }),
        expect.objectContaining({ id: 't_int_orph' }),
      ])
    );
    expect(data.brokenRegionalAdmins).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'reg_empty' })])
    );
    expect(data.citySlaHealth).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          city: 'Karabük',
          stuckOrdersOver45m: 1,
          onlineCouriers: 1,
          isCovered: true,
        }),
      ])
    );
  });

  it('Global Super Admin can triage a null-region ticket (triage_region) and UNCLAIM a stuck ModificationRequest, while routine mutations remain 403', async () => {
    const supportMod = await import('@/app/api/admin/support/[id]/route');
    const modReqMod = await import('@/app/api/admin/modification-requests/[id]/route');

    // 1. Global Super Admin triages region: null ticket -> 200, logs TICKET_TRIAGED, notifies area admins
    mockCallerGlobal('super_1');
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 't_null',
      userId: 'cust_1',
      channel: 'CUSTOMER_SUPPORT',
      targetAdminId: null,
      region: null,
      subject: 'Unrouted help',
      status: 'OPEN',
      priority: 'MEDIUM',
      user: { name: 'Ali', role: 'CUSTOMER' },
    });
    mockPrisma.supportTicket.update.mockResolvedValueOnce({
      id: 't_null',
      subject: 'Unrouted help',
      region: 'Karabük',
      status: 'OPEN',
      priority: 'MEDIUM',
    });

    const resTriage = await supportMod.PATCH(
      new NextRequest('http://localhost:3000/api/admin/support/t_null', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'triage_region', region: 'Karabük' }),
      }),
      { params: Promise.resolve({ id: 't_null' }) }
    );
    expect(resTriage.status).toBe(200);
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'TICKET_TRIAGED', targetId: 't_null' })
    );
    expect(mockNotifyAreaAdmins).toHaveBeenCalledWith(
      expect.objectContaining({ ticketId: 't_null', region: 'Karabük' })
    );

    // 2. Global Super Admin still gets 403 on routine status change of customer ticket
    mockCallerGlobal('super_1');
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 't_kbk',
      userId: 'cust_1',
      channel: 'CUSTOMER_SUPPORT',
      targetAdminId: null,
      region: 'Karabük',
      subject: 'Normal ticket',
      status: 'OPEN',
      priority: 'MEDIUM',
    });
    const resRoutine403 = await supportMod.PATCH(
      new NextRequest('http://localhost:3000/api/admin/support/t_kbk', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'RESOLVED' }),
      }),
      { params: Promise.resolve({ id: 't_kbk' }) }
    );
    expect(resRoutine403.status).toBe(403);

    // 3. Global Super Admin can UNCLAIM a stuck ModificationRequest -> 200, but gets 403 on APPROVE
    mockCallerGlobal('super_1');
    mockPrisma.modificationRequest.findUnique.mockResolvedValueOnce({
      id: 'mod_stuck',
      type: 'INFO_UPDATE',
      status: 'PENDING',
      targetCity: 'Karabük',
      assignedAdminId: 'city_admin_departed',
      restaurantId: 'rest_1',
      restaurant: { id: 'rest_1', name: 'Safranbolu', ownerId: 'o1', city: 'Karabük' },
    });
    mockPrisma.modificationRequest.update.mockResolvedValueOnce({
      id: 'mod_stuck',
      assignedAdminId: null,
    });
    const resUnclaim = await modReqMod.PATCH(
      new NextRequest('http://localhost:3000/api/admin/modification-requests/mod_stuck', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'UNCLAIM' }),
      }),
      { params: Promise.resolve({ id: 'mod_stuck' }) }
    );
    expect(resUnclaim.status).toBe(200);
    expect(mockPrisma.modificationRequest.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'mod_stuck' },
        data: { assignedAdminId: null },
      })
    );

    mockCallerGlobal('super_1');
    const resApprove403 = await modReqMod.PATCH(
      new NextRequest('http://localhost:3000/api/admin/modification-requests/mod_stuck', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE' }),
      }),
      { params: Promise.resolve({ id: 'mod_stuck' }) }
    );
    expect(resApprove403.status).toBe(403);
  });

  it('Regional Admin can view and reclaim subordinate City Admins ModificationRequests and filter Support by subordinate City Admin', async () => {
    const modList = await import('@/app/api/admin/modification-requests/route');
    const modItem = await import('@/app/api/admin/modification-requests/[id]/route');
    const supportList = await import('@/app/api/admin/support/route');

    const trAdmins = [
      {
        id: 'reg_tr',
        name: 'Turkey Regional',
        email: 'reg@replate.com',
        employeeNumber: 'EMP-02',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
      },
      {
        id: 'city_bolu',
        name: 'Bolu City Admin',
        email: 'bolu@replate.com',
        employeeNumber: 'EMP-03',
        isActive: true,
        adminTier: 'CITY',
        adminScopeRegion: 'Turkey',
        supervisorId: 'reg_tr',
        adminJurisdiction: ['Bolu'],
      },
    ];

    // 1. Regional Admin GET /api/admin/modification-requests sees items claimed by subordinate city_bolu
    mockCallerRegional('reg_tr', 'Turkey', ['Karabük']);
    mockPrisma.user.findMany.mockResolvedValueOnce(trAdmins); // requireAdmin()
    mockPrisma.modificationRequest.findMany.mockResolvedValueOnce([
      {
        id: 'mod_bolu',
        type: 'INFO_UPDATE',
        status: 'PENDING',
        targetCity: 'Bolu',
        assignedAdminId: 'city_bolu',
        relatedMenuItemId: null,
        restaurant: { id: 'r_bolu', name: 'Bolu Kitchen', city: 'Bolu', owner: { email: 'b@t.com' } },
      },
    ]);
    mockPrisma.modificationRequest.groupBy.mockResolvedValueOnce([]);
    mockPrisma.user.findMany.mockResolvedValueOnce([
      { id: 'city_bolu', name: 'Bolu City Admin', email: 'bolu@replate.com', employeeNumber: 'EMP-03' },
    ]);

    const listRes = await modList.GET(
      new NextRequest('http://localhost:3000/api/admin/modification-requests?status=pending')
    );
    expect(listRes.status).toBe(200);
    const listWhere = mockPrisma.modificationRequest.findMany.mock.calls[0][0].where;
    // Must NOT exclude items assigned to subordinate city_bolu
    expect(JSON.stringify(listWhere)).not.toContain('"assignedAdminId":"reg_tr"');

    // 2. Regional Admin can reclaim (CLAIM) subordinate city_bolu's claimed request -> 200 (not 409)
    mockCallerRegional('reg_tr', 'Turkey', ['Karabük']);
    mockPrisma.user.findMany.mockResolvedValueOnce(trAdmins);
    mockPrisma.modificationRequest.findUnique.mockResolvedValueOnce({
      id: 'mod_bolu',
      type: 'INFO_UPDATE',
      status: 'PENDING',
      targetCity: 'Bolu',
      assignedAdminId: 'city_bolu',
      restaurantId: 'r_bolu',
      restaurant: { id: 'r_bolu', name: 'Bolu Kitchen', ownerId: 'ob', city: 'Bolu' },
    });
    mockPrisma.modificationRequest.update.mockResolvedValueOnce({ id: 'mod_bolu', assignedAdminId: 'reg_tr' });

    const reclaimRes = await modItem.PATCH(
      new NextRequest('http://localhost:3000/api/admin/modification-requests/mod_bolu', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'CLAIM' }),
      }),
      { params: Promise.resolve({ id: 'mod_bolu' }) }
    );
    expect(reclaimRes.status).toBe(200);

    // 3. Regional Admin GET /api/admin/support returns filterableAdmins containing subordinate city_bolu & filters by ?adminId=city_bolu
    mockCallerRegional('reg_tr', 'Turkey', ['Karabük']);
    mockPrisma.user.findMany
      .mockResolvedValueOnce(trAdmins) // requireAdmin()
      .mockResolvedValueOnce(trAdmins); // support GET subordinate filterableAdmins
    mockPrisma.supportTicket.findMany.mockResolvedValueOnce([]);
    mockPrisma.supportTicket.count.mockResolvedValueOnce(0);

    const supRes = await supportList.GET(
      new NextRequest('http://localhost:3000/api/admin/support?channel=CUSTOMER_SUPPORT&adminId=city_bolu')
    );
    expect(supRes.status).toBe(200);
    const supJson = await supRes.json();
    expect(supJson.filterableAdmins).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'city_bolu' })])
    );
    expect(JSON.stringify(mockPrisma.supportTicket.findMany.mock.calls[0][0].where)).toContain('city_bolu');
  });
});
