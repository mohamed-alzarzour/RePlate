import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCanAdminAccessCity = vi.fn();
const mockCreateAuditLog = vi.fn();

const mockPrisma = {
  restaurant: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  order: {
    findMany: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
  },
  menuItem: {
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  nightlyRescueItem: {
    count: vi.fn(),
    aggregate: vi.fn(),
  },
  nightlyRescueClaim: {
    aggregate: vi.fn(),
  },
  modificationRequest: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  offer: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  user: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
  auditLog: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));
vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: () => mockRequireAdmin(),
  requireOperationalAdmin: (ctx: { isGlobal?: boolean }) =>
    ctx.isGlobal ? { ok: false, status: 403, error: 'Read-only oversight' } : { ok: true },
  canAdminAccessCity: (...args: unknown[]) => mockCanAdminAccessCity(...args),
  buildScopedRestaurantWhere: () => ({}),
  buildScopedOrderWhere: () => ({}),
}));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
}));

describe('Phase 6 Partner & Admin Portal APIs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCanAdminAccessCity.mockReturnValue(true);
  });

  describe('GET /api/restaurant/analytics', () => {
    it('rejects date ranges exceeding 365 days with 400 to prevent loop DoS', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
      mockPrisma.restaurant.findFirst.mockResolvedValue({
        id: 'rest_1',
        commissionRate: 0.15,
        rating: 4.7,
        reviewCount: 12,
      });

      const { GET } = await import('@/app/api/restaurant/analytics/route');
      const req = new NextRequest(
        'http://localhost:3000/api/restaurant/analytics?from=2020-01-01T00:00:00Z&to=2026-09-01T00:00:00Z'
      );
      const res = await GET(req);
      expect(res.status).toBe(400);
    });

    it('computes real gross sales, platform commission, net payout, and RestaurantOverview stats', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
      mockPrisma.restaurant.findFirst.mockResolvedValue({
        id: 'rest_2',
        commissionRate: 0.15,
        rating: 4.8,
        reviewCount: 25,
      });

      const now = new Date();
      mockPrisma.order.findMany
        .mockResolvedValueOnce([
          {
            id: 'ord_1',
            orderNumber: 'RP-1001',
            status: 'DELIVERED',
            subtotal: 200,
            discount: 20,
            deliveryFee: 15,
            serviceFee: 10,
            tax: 18,
            tip: 5,
            total: 228,
            isRescueOrder: true,
            createdAt: now,
            items: [{ name: 'Adana Kebap', quantity: 2, totalPrice: 200, nightlyRescueItemId: 'res_1' }],
            statusHistory: [],
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'ord_1',
            orderNumber: 'RP-1001',
            status: 'DELIVERED',
            total: 228,
            subtotal: 200,
            isRescueOrder: true,
            createdAt: now,
            items: [{ name: 'Adana Kebap', quantity: 2 }],
          },
        ]);
      mockPrisma.nightlyRescueItem.count.mockResolvedValue(4);
      mockPrisma.menuItem.count.mockResolvedValue(14);

      const { GET } = await import('@/app/api/restaurant/analytics/route');
      const from = new Date(now.getTime() - 7 * 86400000).toISOString();
      const to = now.toISOString();
      const req = new NextRequest(
        `http://localhost:3000/api/restaurant/analytics?restaurantId=rest_2&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      );
      const res = await GET(req);
      expect(res.status).toBe(200);
      const json = await res.json();

      // Verify restaurantId scoping was passed
      expect(mockPrisma.restaurant.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { ownerId: 'owner_1', id: 'rest_2' },
        })
      );

      // Gross = 200, Discount = 20, Commission (15% of 200) = 30, Net Payout = 200 - 20 - 30 = 150
      expect(json.sales.gross).toBeCloseTo(200, 2);
      expect(json.sales.commission).toBeCloseTo(30, 2);
      expect(json.sales.netPayout).toBeCloseTo(150, 2);
      expect(json.sales.commissionRate).toBeCloseTo(0.15, 2);
      expect(json.stats.menu.itemCount).toBe(14);
      expect(json.stats.reviews.average).toBe(4.8);
      expect(json.recentOrders).toHaveLength(1);
    });
  });

  describe('PUT /api/restaurant/menu/[itemId]', () => {
    it('routes price/content edits on APPROVED items into a MENU_UPDATE ModificationRequest', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
      mockPrisma.menuItem.findUnique.mockResolvedValue({
        id: 'item_1',
        name: 'Lahmacun',
        description: 'Traditional crispy Turkish flatbread',
        price: 90,
        category: 'Main Course',
        imageUrl: null,
        ingredients: 'Beef, pepper',
        nutritionInfo: null,
        maxDailyQuantity: 30,
        isAvailable: true,
        approvalStatus: 'APPROVED',
        allergens: ['GLUTEN'],
        dietaryTags: ['HALAL'],
        calories: 420,
        prepTime: 15,
        restaurantId: 'rest_1',
        restaurant: { id: 'rest_1', ownerId: 'owner_1', city: 'Karabük' },
      });
      mockPrisma.modificationRequest.findFirst.mockResolvedValue(null);
      mockPrisma.modificationRequest.create.mockResolvedValue({ id: 'mod_1', status: 'PENDING' });

      const { PUT } = await import('@/app/api/restaurant/menu/[itemId]/route');
      const req = new NextRequest('http://localhost:3000/api/restaurant/menu/item_1', {
        method: 'PUT',
        body: JSON.stringify({
          name: 'Special Lahmacun',
          description: 'Upgraded crispy flatbread with extra herbs',
          price: 120,
          category: 'Main Course',
        }),
        headers: { 'content-type': 'application/json' },
      });

      const res = await PUT(req, { params: Promise.resolve({ itemId: 'item_1' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.pendingApproval).toBe(true);
      expect(mockPrisma.modificationRequest.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'MENU_UPDATE',
            relatedMenuItemId: 'item_1',
            targetCity: 'Karabük',
          }),
        })
      );
      expect(mockPrisma.menuItem.update).not.toHaveBeenCalled();
    });

    it('applies instant availability toggle directly without admin approval queue', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
      mockPrisma.menuItem.findUnique.mockResolvedValue({
        id: 'item_1',
        name: 'Lahmacun',
        isAvailable: true,
        approvalStatus: 'APPROVED',
        restaurantId: 'rest_1',
        restaurant: { id: 'rest_1', ownerId: 'owner_1', city: 'Karabük' },
      });
      mockPrisma.menuItem.update.mockResolvedValue({ id: 'item_1', isAvailable: false });

      const { PUT } = await import('@/app/api/restaurant/menu/[itemId]/route');
      const req = new NextRequest('http://localhost:3000/api/restaurant/menu/item_1', {
        method: 'PUT',
        body: JSON.stringify({ isAvailable: false }),
        headers: { 'content-type': 'application/json' },
      });

      const res = await PUT(req, { params: Promise.resolve({ itemId: 'item_1' }) });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.pendingApproval).toBeFalsy();
      expect(mockPrisma.menuItem.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'item_1' },
          data: expect.objectContaining({ isAvailable: false }),
        })
      );
    });
  });

  describe('Partner & Admin Offers CRUD APIs', () => {
    it('blocks partner from creating an offer on a restaurant they do not own with 403', async () => {
      mockAuth.mockResolvedValue({ user: { id: 'owner_attacker', role: 'RESTAURANT_OWNER' } });
      mockPrisma.restaurant.findUnique.mockResolvedValue({ id: 'rest_victim', ownerId: 'owner_victim' });

      const { POST } = await import('@/app/api/restaurant/offers/route');
      const req = new NextRequest('http://localhost:3000/api/restaurant/offers', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: 'rest_victim',
          title: '50% Off Kebabs',
          discountPercentage: 50,
          startDate: new Date().toISOString(),
          endDate: new Date(Date.now() + 86400000).toISOString(),
        }),
        headers: { 'content-type': 'application/json' },
      });

      const res = await POST(req);
      expect(res.status).toBe(403);
    });

    it('blocks regional admin from deleting an offer outside their jurisdiction with 403', async () => {
      mockRequireAdmin.mockResolvedValue({
        ok: true,
        ctx: { adminId: 'admin_1', isGlobal: false, adminJurisdiction: ['Karabük'] },
      });
      mockCanAdminAccessCity.mockReturnValue(false);
      mockPrisma.offer.findUnique.mockResolvedValue({
        id: 'offer_1',
        title: 'Istanbul Special',
        restaurant: { id: 'rest_ist', city: 'Istanbul' },
      });

      const { DELETE } = await import('@/app/api/admin/offers/route');
      const req = new NextRequest('http://localhost:3000/api/admin/offers?id=offer_1', {
        method: 'DELETE',
      });

      const res = await DELETE(req);
      expect(res.status).toBe(403);
      expect(mockPrisma.offer.delete).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/admin/logs date filtering', () => {
    it('passes from and to date filters into prisma.auditLog.findMany', async () => {
      mockRequireAdmin.mockResolvedValue({
        ok: true,
        ctx: { adminId: 'admin_1', isGlobal: true, adminJurisdiction: [] },
      });
      mockPrisma.auditLog.findMany.mockResolvedValue([]);
      mockPrisma.auditLog.count.mockResolvedValue(0);

      const { GET } = await import('@/app/api/admin/logs/route');
      const req = new NextRequest(
        'http://localhost:3000/api/admin/logs?from=2026-09-01&to=2026-09-15&action=USER_BANNED'
      );
      const res = await GET(req);
      expect(res.status).toBe(200);
      expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            action: 'USER_BANNED',
            createdAt: expect.objectContaining({
              gte: expect.any(Date),
              lte: expect.any(Date),
            }),
          }),
        })
      );
    });
  });
});
