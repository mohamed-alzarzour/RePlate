import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { authConfig } from '@/lib/auth.config';

const mockAuth = vi.fn();
const mockPrisma = {
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  order: {
    count: vi.fn(),
    aggregate: vi.fn(),
  },
  favorite: {
    count: vi.fn(),
  },
  address: {
    count: vi.fn(),
  },
  nightlyRescueClaim: {
    findMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  modificationRequest: {
    findMany: vi.fn(),
    groupBy: vi.fn(),
  },
  menuItem: {
    findMany: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({
  auth: () => mockAuth(),
}));

vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

vi.mock('@/lib/auditLog', () => ({
  createAuditLog: vi.fn(),
  getClientIP: () => '127.0.0.1',
}));

describe('Profile Session Sync & Avatar Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updates JWT token fields when updateSession passes nested { user: { name, email, image } }', async () => {
    const token = await authConfig.callbacks.jwt({
      token: { id: 'u1', name: 'Old Name', email: 'old@replate.com', picture: null },
      trigger: 'update',
      session: {
        user: {
          name: 'Updated Name',
          email: 'updated@replate.com',
          image: 'https://utfs.io/f/avatar-123.png',
        },
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);

    expect(token.name).toBe('Updated Name');
    expect(token.email).toBe('updated@replate.com');
    expect(token.picture).toBe('https://utfs.io/f/avatar-123.png');
  });

  it('allows relative /images/... profile avatar paths and rejects javascript: URLs in PATCH /api/user/profile', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'u1', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValue({ email: 'ali@customer.com' });
    mockPrisma.user.update.mockResolvedValue({
      id: 'u1',
      name: 'Ali Yılmaz',
      email: 'ali@customer.com',
      phone: '+905551112233',
      avatar: '/images/avatar-ali.png',
      birthDate: null,
      role: 'CUSTOMER',
      emailVerified: true,
      notificationPreferences: null,
    });

    const { PATCH } = await import('@/app/api/user/profile/route');

    // Relative local image path should succeed
    const okReq = new NextRequest('http://localhost:3000/api/user/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Ali Yılmaz',
        email: 'ali@customer.com',
        image: '/images/avatar-ali.png',
      }),
    });
    const okRes = await PATCH(okReq);
    expect(okRes.status).toBe(200);

    // Malicious javascript: URI must be rejected with 400
    const badReq = new NextRequest('http://localhost:3000/api/user/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Ali Yılmaz',
        email: 'ali@customer.com',
        image: 'javascript:alert(1)',
      }),
    });
    const badRes = await PATCH(badReq);
    expect(badRes.status).toBe(400);
  });
});

describe('Strict Super Admin RBAC & Staff Profile Management', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('blocks a Normal (Regional) Admin from creating ANY admin account even within their own city (403)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'regional_admin_1', role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'regional_admin_1',
      role: 'ADMIN',
      isActive: true,
      adminJurisdiction: ['Karabük'],
    });

    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Test',
        surname: 'SubAdmin',
        email: 'subadmin@replate.com',
        phone: '+905551234567',
        employeeNumber: 'ADM-999',
        password: 'StrongPassword#1',
        adminJurisdiction: ['Karabük'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('allows a Super Admin (Global) to create a Normal Admin with full staff profile and any world cities', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'super_admin_1', role: 'ADMIN' } });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'super_admin_1',
        role: 'ADMIN',
        isActive: true,
        adminJurisdiction: [],
      })
      .mockResolvedValueOnce(null) // email check
      .mockResolvedValueOnce(null); // employeeNumber check

    mockPrisma.user.create.mockResolvedValue({
      id: 'new_world_admin',
      name: 'Leyla Kaya',
      surname: 'Kaya',
      email: 'leyla@replate.com',
      phone: '+44 7700 900123',
      employeeNumber: 'ADM-2026-010',
      department: 'Operations',
      jobTitle: 'Regional Operations Admin',
      adminNotes: 'EMEA Lead',
      role: 'ADMIN',
      isActive: true,
      adminJurisdiction: ['London', 'Tokyo', 'Dubai'],
      lastLoginAt: null,
      createdAt: new Date(),
    });

    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Leyla',
        surname: 'Kaya',
        email: 'leyla@replate.com',
        phone: '+44 7700 900123',
        employeeNumber: 'ADM-2026-010',
        department: 'Operations',
        jobTitle: 'Regional Operations Admin',
        adminNotes: 'EMEA Lead',
        password: 'StrongPassword#1',
        adminJurisdiction: ['London', 'Tokyo', 'Dubai'],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.admin.name).toBe('Leyla Kaya');
    expect(json.admin.surname).toBe('Kaya');
    expect(json.admin.phone).toBe('+44 7700 900123');
    expect(json.admin.employeeNumber).toBe('ADM-2026-010');
    expect(json.admin.adminJurisdiction).toEqual(['London', 'Tokyo', 'Dubai']);
    expect(json.admin.passwordHash).toBeUndefined();
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Leyla Kaya',
          surname: 'Kaya',
          phone: '+44 7700 900123',
          employeeNumber: 'ADM-2026-010',
          department: 'Operations',
          jobTitle: 'Regional Operations Admin',
          adminJurisdiction: ['London', 'Tokyo', 'Dubai'],
        }),
      })
    );
  });

  it('allows Normal Admin to change CUSTOMER -> RESTAURANT_OWNER but blocks promoting to ADMIN or editing ADMINs', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'regional_admin_1', role: 'ADMIN' } });
    // requireAdmin reads admin user + allAdmins
    mockPrisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
      if (where.id === 'regional_admin_1') {
        return {
          id: 'regional_admin_1',
          role: 'ADMIN',
          isActive: true,
          adminJurisdiction: ['Karabük'],
        };
      }
      if (where.id === 'cust_1') {
        return { id: 'cust_1', role: 'CUSTOMER', isActive: true, email: 'ali@customer.com' };
      }
      if (where.id === 'super_admin_1') {
        return { id: 'super_admin_1', role: 'ADMIN', isActive: true, email: 'admin@replate.com' };
      }
      return null;
    });
    mockPrisma.user.findMany.mockResolvedValue([{ adminJurisdiction: ['Karabük'] }]);
    mockPrisma.user.findFirst.mockImplementation(async ({ where }: { where?: { AND?: Array<{ id?: string }> } }) => {
      const targetId = where?.AND?.[0]?.id;
      return targetId === 'cust_1' ? { id: 'cust_1' } : null;
    });
    mockPrisma.user.update.mockResolvedValue({
      id: 'cust_1',
      name: 'Ali Yılmaz',
      email: 'ali@customer.com',
      role: 'RESTAURANT_OWNER',
      isActive: true,
      emailVerified: true,
    });

    const { PATCH } = await import('@/app/api/admin/users/[id]/route');

    // Allowed: CUSTOMER -> RESTAURANT_OWNER
    const okRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/cust_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'RESTAURANT_OWNER' }),
      }),
      { params: Promise.resolve({ id: 'cust_1' }) }
    );
    expect(okRes.status).toBe(200);

    // Blocked: CUSTOMER -> ADMIN
    const promoteAdminRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/cust_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'ADMIN' }),
      }),
      { params: Promise.resolve({ id: 'cust_1' }) }
    );
    expect(promoteAdminRes.status).toBe(403);

    // Blocked: banning an existing ADMIN
    const banAdminRes = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/super_admin_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive: false }),
      }),
      { params: Promise.resolve({ id: 'super_admin_1' }) }
    );
    expect(banAdminRes.status).toBe(403);
  });
});

describe('Detailed Restaurant Modification Requests API', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('returns enriched restaurant context, relatedMenuItem, assignedAdmin, and status counts', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'super_admin_1', role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'super_admin_1',
      role: 'ADMIN',
      isActive: true,
      adminJurisdiction: [],
    });
    mockPrisma.modificationRequest.findMany.mockResolvedValue([
      {
        id: 'mod_1',
        restaurantId: 'rest_1',
        type: 'MENU_UPDATE',
        status: 'PENDING',
        targetCity: 'Karabük',
        assignedAdminId: 'super_admin_1',
        relatedMenuItemId: 'item_1',
        data: { name: 'Special Kebab', price: 185 },
        originalData: { name: 'Kebab', price: 150 },
        adminNote: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        restaurant: {
          id: 'rest_1',
          name: 'Karabük Kebap Evi',
          slug: 'karabuk-kebap',
          city: 'Karabük',
          address: 'Cumhuriyet Cad. No:10',
          phone: '+90 555 111 2233',
          email: 'kebap@replate.com',
          imageUrl: 'https://utfs.io/f/logo.png',
          coverImage: 'https://utfs.io/f/cover.png',
          isApproved: true,
          isActive: true,
          rating: 4.7,
          reviewCount: 31,
          deliveryFee: 12,
          minimumOrderAmount: 90,
          estimatedPrepTime: 25,
          owner: {
            id: 'owner_1',
            name: 'Ahmet Usta',
            email: 'partner1@replate.com',
            phone: '+90 555 999 8877',
          },
          _count: { menuItems: 14, orders: 120 },
        },
      },
    ]);
    mockPrisma.modificationRequest.groupBy.mockResolvedValue([
      { status: 'PENDING', _count: { _all: 3 } },
      { status: 'CHANGES_REQUESTED', _count: { _all: 1 } },
      { status: 'APPROVED', _count: { _all: 10 } },
      { status: 'REJECTED', _count: { _all: 2 } },
    ]);
    mockPrisma.menuItem.findMany.mockResolvedValue([
      {
        id: 'item_1',
        name: 'Kebab',
        price: 150,
        category: 'Main Course',
        imageUrl: 'https://utfs.io/f/dish.png',
        approvalStatus: 'APPROVED',
        isAvailable: true,
        isVisible: true,
      },
    ]);
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 'super_admin_1',
        name: 'Mohamed Alzarzour',
        email: 'admin@replate.com',
        employeeNumber: 'ADM-2026-001',
      },
    ]);

    const { GET } = await import('@/app/api/admin/modification-requests/route');
    const req = new NextRequest('http://localhost:3000/api/admin/modification-requests?status=pending');
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.counts).toEqual({
      pending: 3,
      changesRequested: 1,
      approved: 10,
      rejected: 2,
      reverted: 0,
    });
    expect(json.requests).toHaveLength(1);
    expect(json.requests[0].restaurant.slug).toBe('karabuk-kebap');
    expect(json.requests[0].restaurant.owner.phone).toBe('+90 555 999 8877');
    expect(json.requests[0].relatedMenuItem.name).toBe('Kebab');
    expect(json.requests[0].assignedAdmin.employeeNumber).toBe('ADM-2026-001');
  });
});
