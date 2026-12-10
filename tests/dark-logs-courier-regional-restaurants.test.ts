import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCreateAuditLog = vi.fn();

const mockTx = {
  user: { update: vi.fn(), create: vi.fn() },
  courierProfile: { upsert: vi.fn() },
  courierApplication: { update: vi.fn() },
  courierApplicationMessage: { create: vi.fn() },
  restaurant: { create: vi.fn(), update: vi.fn() },
  operatingHours: { createMany: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
  },
  courierApplication: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  courierApplicationMessage: {
    create: vi.fn(),
  },
  restaurant: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  menuItem: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  notification: {
    create: vi.fn(),
    createMany: vi.fn(),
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
  adminId: 'adm_super',
  adminJurisdiction: [],
  effectiveCities: [],
  isGlobal: true,
  adminTier: 'GLOBAL' as const,
  adminScopeRegion: null,
  supervisorId: null,
};

const REGION_TURKEY_CTX = {
  adminId: 'adm_reg_tr',
  adminJurisdiction: ['Karabük'],
  effectiveCities: ['Karabük', 'Kastamonu', 'Bolu', 'Ankara', 'Istanbul'],
  isGlobal: false,
  adminTier: 'REGION' as const,
  adminScopeRegion: 'Turkey',
  supervisorId: 'adm_super',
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

describe('Hybrid Courier Onboarding ("Become a Courier")', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('lets a Customer submit a structured courier application routed strictly to that city/region admins (NOT Global Super Admin)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cust_1',
      name: 'Ali Yılmaz',
      email: 'ali@customer.com',
      role: 'CUSTOMER',
      isActive: true,
    });
    mockPrisma.courierApplication.findFirst.mockResolvedValue(null); // no existing active application
    mockPrisma.courierApplication.create.mockResolvedValue({
      id: 'app_1',
      userId: 'cust_1',
      city: 'Karabük',
      phone: '+905551234567',
      vehicleType: 'MOTORCYCLE',
      licensePlate: '78 ABC 123',
      licenseNumber: 'TR-DRV-9981',
      status: 'PENDING',
    });
    mockPrisma.user.findMany.mockResolvedValue([
      { id: 'adm_super', name: 'Super', email: 's@r.com', adminTier: 'GLOBAL', adminScopeRegion: null, supervisorId: null, adminJurisdiction: [] },
      { id: 'adm_reg_tr', name: 'Kemal', email: 'k@r.com', adminTier: 'REGION', adminScopeRegion: 'Turkey', supervisorId: 'adm_super', adminJurisdiction: ['Karabük'] },
      { id: 'adm_city_kbk', name: 'Elif', email: 'e@r.com', adminTier: 'CITY', adminScopeRegion: 'Turkey', supervisorId: 'adm_reg_tr', adminJurisdiction: ['Karabük'] },
      { id: 'adm_city_kst', name: 'Mehmet', email: 'm@r.com', adminTier: 'CITY', adminScopeRegion: 'Turkey', supervisorId: 'adm_reg_tr', adminJurisdiction: ['Kastamonu'] },
    ]);

    const { POST } = await import('@/app/api/courier/apply/route');
    const req = new NextRequest('http://localhost:3000/api/courier/apply', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        city: 'Karabük',
        phone: '+905551234567',
        vehicleType: 'MOTORCYCLE',
        licensePlate: '78 ABC 123',
        licenseNumber: 'TR-DRV-9981',
        licenseImageUrl: 'https://utfs.io/f/license-photo.jpg',
        notes: 'Available evenings and weekends.',
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    // Notify ONLY Karabük city admin + Turkey regional admin (NOT Global Super Admin and NOT Kastamonu admin)
    expect(mockPrisma.notification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ userId: 'adm_city_kbk' }),
          expect.objectContaining({ userId: 'adm_reg_tr' }),
        ]),
      })
    );
    const notifiedIds = (
      mockPrisma.notification.createMany.mock.calls[0]?.[0]?.data as Array<{ userId: string }>
    ).map((n) => n.userId);
    expect(notifiedIds).not.toContain('adm_super');
    expect(notifiedIds).not.toContain('adm_city_kst');
  });

  it('rejects duplicate active courier applications with 409', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'cust_1',
      name: 'Ali Yılmaz',
      role: 'CUSTOMER',
      isActive: true,
    });
    mockPrisma.courierApplication.findFirst.mockResolvedValue({ id: 'app_existing', status: 'PENDING' });

    const { POST } = await import('@/app/api/courier/apply/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/courier/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          city: 'Karabük',
          phone: '+905551234567',
          vehicleType: 'BICYCLE',
        }),
      })
    );
    expect(res.status).toBe(409);
  });

  it('blocks Global Super Admin and out-of-city admins from approving courier applications (403), and lets area admin approve atomically with rich audit log', async () => {
    const { PATCH } = await import('@/app/api/admin/courier-applications/[id]/route');

    // 1. Global Super Admin -> 403 read-only oversight
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: GLOBAL_CTX });
    const globalRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/courier-applications/app_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE' }),
      }),
      { params: Promise.resolve({ id: 'app_1' }) }
    );
    expect(globalRes.status).toBe(403);

    // 2. Karabük City Admin tries to approve Kastamonu application -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.courierApplication.findUnique.mockResolvedValueOnce({
      id: 'app_kst',
      userId: 'cust_kst',
      city: 'Kastamonu',
      status: 'PENDING',
      vehicleType: 'BICYCLE',
      licensePlate: null,
      user: { id: 'cust_kst', name: 'Zeynep', email: 'z@c.com', role: 'CUSTOMER' },
    });
    const wrongCityRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/courier-applications/app_kst', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE' }),
      }),
      { params: Promise.resolve({ id: 'app_kst' }) }
    );
    expect(wrongCityRes.status).toBe(403);

    // 3. Karabük City Admin approves Karabük application -> 200, promotes role to COURIER, upserts CourierProfile, writes rich audit log
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: CITY_KARABUK_CTX });
    mockPrisma.courierApplication.findUnique.mockResolvedValueOnce({
      id: 'app_1',
      userId: 'cust_1',
      city: 'Karabük',
      status: 'PENDING',
      vehicleType: 'MOTORCYCLE',
      licensePlate: '78 ABC 123',
      user: { id: 'cust_1', name: 'Ali Yılmaz', email: 'ali@customer.com', role: 'CUSTOMER' },
    });
    mockTx.courierApplication.update.mockResolvedValue({
      id: 'app_1',
      status: 'APPROVED',
    });

    const okRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/courier-applications/app_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'APPROVE', note: 'License verified.' }),
      }),
      { params: Promise.resolve({ id: 'app_1' }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'cust_1' },
        data: expect.objectContaining({ role: 'COURIER' }),
      })
    );
    expect(mockTx.courierProfile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'cust_1' },
        create: expect.objectContaining({
          city: 'Karabük',
          vehicleType: 'MOTORCYCLE',
          licensePlate: '78 ABC 123',
        }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'COURIER_APPLICATION_APPROVED',
        targetType: 'COURIER_APPLICATION',
        details: expect.objectContaining({
          summary: expect.stringContaining('Ali Yılmaz'),
          city: 'Karabük',
        }),
      })
    );
  });
});

describe('Tier-2 Regional Admin Direct Restaurant Creation & Editing (Without Owner Requests)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('blocks Global Super Admin and City Admin from creating or directly editing restaurants (403)', async () => {
    const { POST } = await import('@/app/api/admin/restaurants/route');
    const { PATCH } = await import('@/app/api/admin/restaurants/[id]/route');

    const payload = {
      name: 'Bolu Pide Evi',
      city: 'Karabük',
      address: 'Cumhuriyet Cad. No:5',
      description: 'Fresh stone-oven pide.',
      ownerMode: 'existing',
      ownerEmail: 'partner1@replate.com',
    };

    // Global Super Admin -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: GLOBAL_CTX });
    const gRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/restaurants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(gRes.status).toBe(403);

    // City Admin -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: CITY_KARABUK_CTX });
    const cRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/restaurants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );
    expect(cRes.status).toBe(403);

    // City Admin trying direct PATCH edit -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: CITY_KARABUK_CTX });
    const cPatchRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/restaurants/rest_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deliveryFee: 25 }),
      }),
      { params: Promise.resolve({ id: 'rest_1' }) }
    );
    expect(cPatchRes.status).toBe(403);
  });

  it('allows Tier-2 Regional Admin to create a restaurant directly in their region and blocks cities outside their region (403)', async () => {
    const { POST } = await import('@/app/api/admin/restaurants/route');

    // Out-of-region city (Berlin for Turkey Regional Admin) -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_TURKEY_CTX });
    const outRegionRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/restaurants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Berlin Döner',
          city: 'Berlin',
          address: 'Alexanderplatz 1',
          description: 'Outside region test.',
          ownerMode: 'existing',
          ownerEmail: 'partner1@replate.com',
        }),
      })
    );
    expect(outRegionRes.status).toBe(403);

    // In-region city (Karabük) -> 201 + rich audit log
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_TURKEY_CTX });
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'owner_1',
      name: 'Partner One',
      email: 'partner1@replate.com',
      role: 'CUSTOMER',
      isActive: true,
    });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce(null); // slug available
    mockTx.restaurant.create.mockResolvedValue({
      id: 'rest_new_1',
      name: 'Karabük Pide Salonu',
      slug: 'karabuk-pide-salonu',
      city: 'Karabük',
      isApproved: true,
      isVerified: true,
      isActive: true,
    });

    const okRes = await POST(
      new NextRequest('http://localhost:3000/api/admin/restaurants', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Karabük Pide Salonu',
          city: 'Karabük',
          address: 'Cumhuriyet Cad. No:22',
          description: 'Stone oven Turkish pide and lahmacun.',
          ownerMode: 'existing',
          ownerEmail: 'partner1@replate.com',
          publishImmediately: true,
        }),
      })
    );
    expect(okRes.status).toBe(201);
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'owner_1' },
        data: { role: 'RESTAURANT_OWNER' },
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RESTAURANT_CREATED_BY_ADMIN',
        targetType: 'RESTAURANT',
        details: expect.objectContaining({
          summary: expect.stringContaining('Karabük Pide Salonu'),
          city: 'Karabük',
        }),
      })
    );
  });

  it('allows Tier-2 Regional Admin to directly edit a restaurant and records Before -> After field diffs in AuditLog', async () => {
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_TURKEY_CTX });
    mockPrisma.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      slug: 'safranbolu-sofrasi',
      description: 'Old description',
      address: 'Old Street 1',
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78000',
      phone: '+905550001111',
      email: 'old@store.com',
      website: null,
      priceRange: '₺₺',
      deliveryFee: 15,
      minimumOrderAmount: 100,
      estimatedPrepTime: 30,
      commissionRate: 0.15,
      acceptsRescue: true,
      isActive: true,
      isApproved: true,
      isVerified: true,
      ownerId: 'owner_1',
      cuisineTypes: ['TURKISH'],
      imageUrl: null,
      coverImage: null,
    });
    mockPrisma.restaurant.update.mockResolvedValueOnce({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      deliveryFee: 22,
      phone: '+905559998877',
      isActive: true,
    });

    const { PATCH } = await import('@/app/api/admin/restaurants/[id]/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/restaurants/rest_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          deliveryFee: 22,
          phone: '+905559998877',
          reason: 'Regional ops fee adjustment',
        }),
      }),
      { params: Promise.resolve({ id: 'rest_1' }) }
    );

    expect(res.status).toBe(200);
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RESTAURANT_EDITED_BY_ADMIN',
        targetType: 'RESTAURANT',
        details: expect.objectContaining({
          reason: 'Regional ops fee adjustment',
          changes: expect.arrayContaining([
            expect.objectContaining({ field: 'deliveryFee', from: 15, to: 22 }),
            expect.objectContaining({ field: 'phone', from: '+905550001111', to: '+905559998877' }),
          ]),
        }),
      })
    );
  });
});
