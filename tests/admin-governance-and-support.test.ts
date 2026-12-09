import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCreateAuditLog = vi.fn();

const mockTx = {
  ticketMessage: { create: vi.fn() },
  supportTicket: { update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  restaurant: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
  order: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
  },
  modificationRequest: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
  supportTicket: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  coupon: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  offer: {
    create: vi.fn(),
  },
  notification: {
    create: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('@/lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin-auth')>();
  return {
    ...actual,
    requireAdmin: () => mockRequireAdmin(),
  };
});

const GLOBAL_CTX = {
  adminId: 'adm_super_1',
  adminJurisdiction: [],
  effectiveCities: [],
  isGlobal: true,
  adminTier: 'GLOBAL' as const,
  adminScopeRegion: null,
  supervisorId: null,
};

const GLOBAL_CTX_2 = {
  adminId: 'adm_super_2',
  adminJurisdiction: [],
  effectiveCities: [],
  isGlobal: true,
  adminTier: 'GLOBAL' as const,
  adminScopeRegion: null,
  supervisorId: null,
};

const CITY_KARABUK_CTX = {
  adminId: 'adm_city_kbk',
  adminJurisdiction: ['Karabük'],
  effectiveCities: ['Karabük'],
  isGlobal: false,
  adminTier: 'CITY' as const,
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_reg_tr',
};

const REGION_TURKEY_CTX = {
  adminId: 'adm_reg_tr',
  adminJurisdiction: ['Karabük'],
  effectiveCities: ['Karabük', 'Kastamonu', 'Ankara', 'Istanbul'],
  isGlobal: false,
  adminTier: 'REGION' as const,
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_super_1',
};

const ALL_ADMINS = [
  {
    id: 'adm_super_1',
    name: 'Super Admin One',
    surname: 'Global',
    email: 'admin@replate.com',
    employeeNumber: 'ADM-001',
    department: 'Executive',
    jobTitle: 'Super Administrator',
    adminTier: 'GLOBAL',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [],
    isActive: true,
  },
  {
    id: 'adm_super_2',
    name: 'Selim Demir',
    surname: 'Demir',
    email: 'superadmin2@replate.com',
    employeeNumber: 'ADM-005',
    department: 'Executive',
    jobTitle: 'Super Administrator',
    adminTier: 'GLOBAL',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [],
    isActive: true,
  },
  {
    id: 'adm_reg_tr',
    name: 'Kemal Demir',
    surname: 'Demir',
    email: 'admin.karabuk@replate.com',
    employeeNumber: 'ADM-002',
    department: 'Operations',
    jobTitle: 'Regional Admin',
    adminTier: 'REGION',
    adminScopeRegion: 'Turkey',
    supervisorId: 'adm_super_1',
    adminJurisdiction: ['Karabük'],
    isActive: true,
  },
  {
    id: 'adm_reg_eu',
    name: 'Elena Weber',
    surname: 'Weber',
    email: 'admin.eu@replate.com',
    employeeNumber: 'ADM-006',
    department: 'Operations',
    jobTitle: 'Regional Admin',
    adminTier: 'REGION',
    adminScopeRegion: 'Europe',
    supervisorId: 'adm_super_1',
    adminJurisdiction: ['Berlin'],
    isActive: true,
  },
  {
    id: 'adm_city_kbk',
    name: 'Elif Aydın',
    surname: 'Aydın',
    email: 'admin.elif@replate.com',
    employeeNumber: 'ADM-003',
    department: 'City Ops',
    jobTitle: 'City Admin',
    adminTier: 'CITY',
    adminScopeRegion: 'Turkey',
    supervisorId: 'adm_reg_tr',
    adminJurisdiction: ['Karabük'],
    isActive: true,
  },
  {
    id: 'adm_city_kst',
    name: 'Mehmet Arslan',
    surname: 'Arslan',
    email: 'admin.kastamonu@replate.com',
    employeeNumber: 'ADM-004',
    department: 'City Ops',
    jobTitle: 'City Admin',
    adminTier: 'CITY',
    adminScopeRegion: 'Turkey',
    supervisorId: 'adm_reg_tr',
    adminJurisdiction: ['Kastamonu'],
    isActive: true,
  },
];

describe('Admin Tier Limits (3-City Max for CITY, Hybrid Region+City for REGION, City-Free GLOBAL)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockAuth.mockResolvedValue({ user: { id: 'adm_super_1', role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'adm_super_1',
      name: 'Super Admin One',
      email: 'admin@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'GLOBAL',
      adminJurisdiction: [],
      adminScopeRegion: null,
      supervisorId: null,
    });
  });

  it('rejects creating a CITY admin with more than 3 cities (400)', async () => {
    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Can',
        surname: 'Yılmaz',
        email: 'can@replate.com',
        password: 'StrongPassword#1',
        adminTier: 'CITY',
        adminJurisdiction: ['Karabük', 'Bolu', 'Kastamonu', 'Ankara'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/at most 3 cities/i);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('allows creating a REGION admin with a country/region and 0 direct cities (201)', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce(null); // email unique check
    mockPrisma.user.create.mockResolvedValue({
      id: 'adm_new_reg',
      name: 'Deniz Aksoy',
      email: 'deniz@replate.com',
      adminTier: 'REGION',
      adminScopeRegion: 'Turkey',
      adminJurisdiction: [],
      role: 'ADMIN',
      isActive: true,
    });

    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Deniz',
        surname: 'Aksoy',
        email: 'deniz@replate.com',
        password: 'StrongPassword#1',
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        adminJurisdiction: [],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminTier: 'REGION',
          adminScopeRegion: 'Turkey',
          adminJurisdiction: [],
        }),
      })
    );
  });

  it('requires adminScopeRegion when creating a REGION admin (400)', async () => {
    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Deniz',
        surname: 'Aksoy',
        email: 'deniz@replate.com',
        password: 'StrongPassword#1',
        adminTier: 'REGION',
        adminJurisdiction: ['Karabük'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/region|country/i);
  });
});

describe('Global Super Admin Read-Only Operational Oversight & Strict Area Independence', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('blocks Global Super Admin from operational mutations (POST /api/admin, PATCH user, PATCH mod-request, POST coupon) with 403', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: GLOBAL_CTX });

    const { POST: adminActionPost } = await import('@/app/api/admin/route');
    const res1 = await adminActionPost(
      new NextRequest('http://localhost:3000/api/admin', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'approve_restaurant', id: 'rest_1' }),
      })
    );
    expect(res1.status).toBe(403);

    const { PATCH: patchUser } = await import('@/app/api/admin/users/[id]/route');
    const res2 = await patchUser(
      new NextRequest('http://localhost:3000/api/admin/users/cust_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: 'cust_1' }) }
    );
    expect(res2.status).toBe(403);

    const { PATCH: patchMod } = await import('@/app/api/admin/modification-requests/[id]/route');
    const res3 = await patchMod(
      new NextRequest('http://localhost:3000/api/admin/modification-requests/mod_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE' }),
      }),
      { params: Promise.resolve({ id: 'mod_1' }) }
    );
    expect(res3.status).toBe(403);

    const { POST: createCoupon } = await import('@/app/api/admin/coupons/route');
    const res4 = await createCoupon(
      new NextRequest('http://localhost:3000/api/admin/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: 'SAVE20',
          discountType: 'PERCENT',
          value: 20,
          expirationDate: '2027-01-01T00:00:00.000Z',
        }),
      })
    );
    expect(res4.status).toBe(403);
  });

  it('scopes GET /api/admin?tab=users strictly to non-admin users within a City Admin area', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.user.count.mockResolvedValue(0);

    const { GET } = await import('@/app/api/admin/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/admin?tab=users'));
    expect(res.status).toBe(200);

    const callArg = mockPrisma.user.findMany.mock.calls[0]?.[0];
    expect(JSON.stringify(callArg?.where)).toContain('Karabük');
    expect(JSON.stringify(callArg?.where)).toContain('"not":"ADMIN"');
  });

  it('rejects a City Admin attempting to inspect or ban a user outside their city (403)', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.user.findFirst.mockResolvedValue(null); // Not in Karabük scope

    const { GET } = await import('@/app/api/admin/users/[id]/route');
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/users/cust_ankara'), {
      params: Promise.resolve({ id: 'cust_ankara' }),
    });
    expect(res.status).toBe(403);
  });
});

describe('Targeted Admin-to-Admin Support & Super Admin Customer Ticket Oversight', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('returns eligible Regional & Super Admin recipients for City Admin via GET /api/admin/support/recipients', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.user.findMany.mockResolvedValue(ALL_ADMINS);

    const { GET } = await import('@/app/api/admin/support/recipients/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.regionalAdmins.map((a: { id: string }) => a.id)).toEqual(['adm_reg_tr']);
    expect(json.superAdmins.map((a: { id: string }) => a.id).sort()).toEqual([
      'adm_super_1',
      'adm_super_2',
    ]);
  });

  it('creates a targeted ADMIN_INTERNAL ticket to a specifically selected Super Admin and rejects unauthorized targets', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.user.findMany.mockResolvedValue(ALL_ADMINS);
    mockPrisma.supportTicket.create.mockResolvedValue({
      id: 'tkt_int_1',
      subject: 'Need escalation for payment gateway',
      channel: 'ADMIN_INTERNAL',
      userId: 'adm_city_kbk',
      targetAdminId: 'adm_super_2',
      status: 'OPEN',
      priority: 'HIGH',
    });

    const { POST } = await import('@/app/api/admin/support/internal/route');

    // Authorized: City Admin -> specifically chosen Super Admin #2
    const okRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/internal', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetAdminId: 'adm_super_2',
          subject: 'Need escalation for payment gateway',
          message: 'Please review merchant payout hold in Karabük.',
          priority: 'HIGH',
        }),
      })
    );
    expect(okRes.status).toBe(201);
    expect(mockPrisma.supportTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: 'ADMIN_INTERNAL',
          userId: 'adm_city_kbk',
          targetAdminId: 'adm_super_2',
        }),
      })
    );
    expect(mockPrisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'adm_super_2',
        }),
      })
    );

    // Unauthorized: City Admin in Turkey -> Europe Regional Admin (403)
    const badRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/internal', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetAdminId: 'adm_reg_eu',
          subject: 'Cross region message',
          message: 'Should be rejected.',
        }),
      })
    );
    expect(badRes.status).toBe(403);
  });

  it('isolates Super Admin default inbox strictly to tickets addressed to them and allows read-only customer ticket search by adminId', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: GLOBAL_CTX });
    mockPrisma.supportTicket.findMany.mockResolvedValue([]);
    mockPrisma.supportTicket.count.mockResolvedValue(0);
    mockPrisma.user.findMany.mockResolvedValue(ALL_ADMINS);

    const { GET } = await import('@/app/api/admin/support/route');

    // Default inbox for Super Admin 1 => ADMIN_INTERNAL where targetAdminId === adm_super_1
    const inboxRes = await GET(new NextRequest('http://localhost:3000/api/admin/support'));
    expect(inboxRes.status).toBe(200);
    const inboxWhere = mockPrisma.supportTicket.findMany.mock.calls[0]?.[0]?.where;
    expect(JSON.stringify(inboxWhere)).toContain('"channel":"ADMIN_INTERNAL"');
    expect(JSON.stringify(inboxWhere)).toContain('"targetAdminId":"adm_super_1"');

    // Customer Ticket Oversight filtered by specific City Admin (adm_city_kbk)
    const oversightRes = await GET(
      new NextRequest(
        'http://localhost:3000/api/admin/support?channel=CUSTOMER_SUPPORT&adminId=adm_city_kbk'
      )
    );
    expect(oversightRes.status).toBe(200);
    const oversightJson = await oversightRes.json();
    expect(oversightJson.readOnly).toBe(true);
    const oversightWhere = mockPrisma.supportTicket.findMany.mock.calls[1]?.[0]?.where;
    expect(JSON.stringify(oversightWhere)).toContain('"channel":"CUSTOMER_SUPPORT"');
    expect(JSON.stringify(oversightWhere)).toContain('"handledByAdminId":"adm_city_kbk"');
    expect(JSON.stringify(oversightWhere)).toContain('Karabük');
  });

  it('blocks Super Admin from replying to CUSTOMER_SUPPORT tickets (403) and blocks non-targeted Super Admin from replying to another Super Admin internal ticket (403)', async () => {
    const { POST } = await import('@/app/api/admin/support/[id]/route');

    // 1. Global Super Admin tries to reply to CUSTOMER_SUPPORT ticket => 403
    mockAuth.mockResolvedValue({ user: { id: 'adm_super_1', role: 'ADMIN' } });
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: GLOBAL_CTX });
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 'tkt_cust_1',
      userId: 'cust_1',
      channel: 'CUSTOMER_SUPPORT',
      targetAdminId: null,
      region: 'Karabük',
      status: 'OPEN',
      subject: 'Late delivery',
    });

    const custReplyRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/tkt_cust_1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: 'Super admin attempting reply' }),
      }),
      { params: Promise.resolve({ id: 'tkt_cust_1' }) }
    );
    expect(custReplyRes.status).toBe(403);

    // 2. Super Admin #2 tries to reply to ADMIN_INTERNAL ticket addressed ONLY to Super Admin #1 => 403
    mockAuth.mockResolvedValue({ user: { id: 'adm_super_2', role: 'ADMIN' } });
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: GLOBAL_CTX_2 });
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 'tkt_int_1',
      userId: 'adm_city_kbk',
      channel: 'ADMIN_INTERNAL',
      targetAdminId: 'adm_super_1',
      region: 'Karabük',
      status: 'OPEN',
      subject: 'Direct message to Super Admin 1',
    });

    const wrongAdminReply = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/tkt_int_1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: 'Intruding reply' }),
      }),
      { params: Promise.resolve({ id: 'tkt_int_1' }) }
    );
    expect(wrongAdminReply.status).toBe(403);

    // 3. Super Admin #1 (exact targetAdminId) replies => 200
    mockAuth.mockResolvedValue({ user: { id: 'adm_super_1', role: 'ADMIN' } });
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: GLOBAL_CTX });
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 'tkt_int_1',
      userId: 'adm_city_kbk',
      channel: 'ADMIN_INTERNAL',
      targetAdminId: 'adm_super_1',
      region: 'Karabük',
      status: 'OPEN',
      subject: 'Direct message to Super Admin 1',
    });
    mockTx.ticketMessage.create.mockResolvedValue({
      id: 'msg_1',
      content: 'Handled!',
      isFromAdmin: true,
      sender: { id: 'adm_super_1', name: 'Super Admin One', avatar: null, role: 'ADMIN' },
    });

    const targetReply = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/tkt_int_1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: 'Handled!' }),
      }),
      { params: Promise.resolve({ id: 'tkt_int_1' }) }
    );
    expect(targetReply.status).toBe(200);
    expect(mockTx.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'adm_city_kbk' }),
      })
    );

    // 4. Region Admin replies to CUSTOMER_SUPPORT ticket in Karabük => 200 & stamps handledByAdminId
    mockAuth.mockResolvedValue({ user: { id: 'adm_reg_tr', role: 'ADMIN' } });
    mockRequireAdmin.mockResolvedValue({ ok: true, ctx: REGION_TURKEY_CTX });
    mockPrisma.supportTicket.findUnique.mockResolvedValueOnce({
      id: 'tkt_cust_1',
      userId: 'cust_1',
      channel: 'CUSTOMER_SUPPORT',
      targetAdminId: null,
      region: 'Karabük',
      status: 'OPEN',
      subject: 'Late delivery',
    });
    mockTx.ticketMessage.create.mockResolvedValue({
      id: 'msg_2',
      content: 'On it!',
      isFromAdmin: true,
      sender: { id: 'adm_reg_tr', name: 'Kemal Demir', avatar: null, role: 'ADMIN' },
    });

    const regionReply = await POST(
      new NextRequest('http://localhost:3000/api/admin/support/tkt_cust_1', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: 'On it!' }),
      }),
      { params: Promise.resolve({ id: 'tkt_cust_1' }) }
    );
    expect(regionReply.status).toBe(200);
    expect(mockTx.supportTicket.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          handledByAdminId: 'adm_reg_tr',
        }),
      })
    );
  });
});
