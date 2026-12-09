import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockPrisma = {
  order: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
  },
  restaurant: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  menuItem: {
    findMany: vi.fn(),
  },
  modificationRequest: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  restaurantTask: {
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
};

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  auth: () => mockAuth(),
}));

vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase 1 API Security Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks unauthenticated GET /api/orders/[orderId] with 401 instead of leaking order PII', async () => {
    mockAuth.mockResolvedValue(null);
    const { GET } = await import('@/app/api/orders/[orderId]/route');
    const req = new NextRequest('http://localhost:3000/api/orders/ord_secret_1');

    const res = await GET(req, { params: Promise.resolve({ orderId: 'ord_secret_1' }) });
    expect(res.status).toBe(401);
    expect(mockPrisma.order.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.order.findFirst).not.toHaveBeenCalled();
  });

  it('blocks non-owner customer from modifying another restaurant task (Task IDOR)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.restaurantTask.findUnique.mockResolvedValue({
      id: 'task_1',
      restaurant: { ownerId: 'owner_99', city: 'Karabük' },
    });

    const { PUT, DELETE } = await import('@/app/api/restaurant/tasks/[taskId]/route');

    const putReq = new NextRequest('http://localhost:3000/api/restaurant/tasks/task_1', {
      method: 'PUT',
      body: JSON.stringify({ isCompleted: true }),
      headers: { 'content-type': 'application/json' },
    });
    const putRes = await PUT(putReq, { params: Promise.resolve({ taskId: 'task_1' }) });
    expect(putRes.status).toBe(403);
    expect(mockPrisma.restaurantTask.update).not.toHaveBeenCalled();

    const delReq = new NextRequest('http://localhost:3000/api/restaurant/tasks/task_1', {
      method: 'DELETE',
    });
    const delRes = await DELETE(delReq, { params: Promise.resolve({ taskId: 'task_1' }) });
    expect(delRes.status).toBe(403);
    expect(mockPrisma.restaurantTask.delete).not.toHaveBeenCalled();
  });

  it('returns 401 (not 500) on unauthenticated GET /api/admin/manage-admins', async () => {
    mockAuth.mockResolvedValue(null);
    const { GET } = await import('@/app/api/admin/manage-admins/route');

    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('rejects invalid discount percentage (> 90%) in POST /api/restaurant/rescue-bulk', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findUnique.mockResolvedValue({ id: 'rest_1', ownerId: 'owner_1' });

    const { POST } = await import('@/app/api/restaurant/rescue-bulk/route');
    const req = new NextRequest('http://localhost:3000/api/restaurant/rescue-bulk', {
      method: 'POST',
      body: JSON.stringify({
        restaurantId: 'rest_1',
        items: [{ menuItemId: 'item_1', enabled: true, discount: 150, quantity: 5 }],
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('never leaks passwordHash in POST /api/admin/manage-admins response', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'global_admin', role: 'ADMIN' } });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'global_admin',
        role: 'ADMIN',
        isActive: true,
        adminJurisdiction: [],
      })
      .mockResolvedValueOnce(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'new_admin_1',
      name: 'New Regional Admin',
      email: 'regional@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminJurisdiction: ['Karabük'],
      lastLoginAt: null,
      createdAt: new Date(),
    });

    const { POST } = await import('@/app/api/admin/manage-admins/route');
    const req = new NextRequest('http://localhost:3000/api/admin/manage-admins', {
      method: 'POST',
      body: JSON.stringify({
        name: 'New Regional Admin',
        email: 'regional@replate.com',
        password: 'StrongPassword1',
        adminJurisdiction: ['Karabük'],
      }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await POST(req);
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.admin.passwordHash).toBeUndefined();
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ id: true, email: true }),
      })
    );
  });

  it('returns 200 on GET /api/search?q=kebap when optional query params are omitted', async () => {
    mockPrisma.restaurant.findMany.mockResolvedValue([]);
    mockPrisma.menuItem.findMany.mockResolvedValue([]);

    const { GET } = await import('@/app/api/search/route');
    const req = new NextRequest('http://localhost:3000/api/search?q=kebap');
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.restaurants).toEqual([]);
  });

  it('blocks regional admin from approving a modification request outside their jurisdiction', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'admin_karabuk', role: 'ADMIN' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'admin_karabuk',
      role: 'ADMIN',
      isActive: true,
      adminJurisdiction: ['Karabük'],
    });
    mockPrisma.user.findMany.mockResolvedValue([
      { adminJurisdiction: ['Karabük'] },
      { adminJurisdiction: ['Kastamonu'] },
    ]);
    mockPrisma.modificationRequest.findUnique.mockResolvedValue({
      id: 'mod_kastamonu',
      status: 'PENDING',
      type: 'INFO_UPDATE',
      targetCity: 'Kastamonu',
      restaurantId: 'rest_k',
      assignedAdminId: null,
      restaurant: { id: 'rest_k', name: 'Mantı House', ownerId: 'p_4', city: 'Kastamonu' },
    });

    const { PATCH } = await import('@/app/api/admin/modification-requests/[id]/route');
    const req = new NextRequest('http://localhost:3000/api/admin/modification-requests/mod_kastamonu', {
      method: 'PATCH',
      body: JSON.stringify({ action: 'APPROVE' }),
      headers: { 'content-type': 'application/json' },
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: 'mod_kastamonu' }) });
    expect(res.status).toBe(403);
    expect(mockPrisma.modificationRequest.update).not.toHaveBeenCalled();
  });
});
