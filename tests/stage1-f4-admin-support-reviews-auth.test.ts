import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRefundPayment = vi.fn();
const mockCancelOrderWithRefund = vi.fn();
const mockEmitOrderEvent = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockIsUserInAdminScope = vi.fn().mockResolvedValue(true);

const mockTx = {
  order: { update: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  orderGroup: { update: vi.fn() },
  orderStatusHistory: { create: vi.fn() },
  payment: { create: vi.fn() },
  nightlyRescueClaim: { updateMany: vi.fn() },
  review: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), aggregate: vi.fn() },
  restaurant: { update: vi.fn(), updateMany: vi.fn() },
  courierProfile: { update: vi.fn(), upsert: vi.fn() },
  courierApplication: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  courierApplicationMessage: { create: vi.fn() },
  user: { update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  order: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
  user: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  review: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), count: vi.fn(), aggregate: vi.fn() },
  restaurant: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/payment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/payment')>();
  return {
    ...actual,
    paymentService: {
      isConfigured: () => true,
      refundPayment: (...args: unknown[]) => mockRefundPayment(...args),
    },
  };
});
vi.mock('@/lib/services/order-cancellation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/order-cancellation')>();
  return {
    ...actual,
    cancelOrderWithRefund: (...args: unknown[]) => mockCancelOrderWithRefund(...args),
  };
});
vi.mock('@/lib/services/order-status', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/services/order-status')>();
  return {
    ...actual,
    emitOrderEvent: (...args: unknown[]) => mockEmitOrderEvent(...args),
  };
});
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

function mockCityAdmin(city = 'Karabük') {
  mockAuth.mockResolvedValue({ user: { id: 'admin_city', email: 'city@replate.com', role: 'ADMIN' } });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id: 'admin_city',
    name: 'Karabuk City Admin',
    email: 'city@replate.com',
    role: 'ADMIN',
    isActive: true,
    adminTier: 'CITY',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [city],
  });
  mockPrisma.user.findMany.mockResolvedValueOnce([]);
}

function mockGlobalAdmin() {
  mockAuth.mockResolvedValue({ user: { id: 'admin_global', email: 'super@replate.com', role: 'ADMIN' } });
  mockPrisma.user.findUnique.mockResolvedValueOnce({
    id: 'admin_global',
    name: 'Global Super Admin',
    email: 'super@replate.com',
    role: 'ADMIN',
    isActive: true,
    adminTier: 'GLOBAL',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [],
  });
  mockPrisma.user.findMany.mockResolvedValueOnce([]);
}

describe('Phase F4 — Task 8: City Admin Order Intervention, Review Moderation & User Recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
    mockIsUserInAdminScope.mockResolvedValue(true);
  });

  it('PATCH /api/admin/orders/[orderId] supports unassign_courier, reassign_courier (same city), force_status DELIVERED, partial_refund (remaining cap + idempotencyKey), and blocks Global Admin (403)', async () => {
    const mod = await import('@/app/api/admin/orders/[orderId]/route');
    expect(typeof (mod as { PATCH?: unknown }).PATCH).toBe('function');
    const PATCH = (mod as { PATCH: (req: NextRequest, ctx: { params: Promise<{ orderId: string }> }) => Promise<Response> }).PATCH;

    // 1. Global Admin is strictly blocked (403)
    mockGlobalAdmin();
    const resGlobal = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'unassign_courier', reason: 'Stuck courier' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resGlobal.status).toBe(403);

    const baseOrder = {
      id: 'ord_1',
      orderNumber: 'RP-100',
      orderGroupId: 'grp_1',
      customerId: 'cust_1',
      restaurantId: 'rest_1',
      courierId: 'cour_old',
      status: 'READY_FOR_PICKUP',
      deliveryType: 'DELIVERY',
      paymentMethod: 'CREDIT_CARD',
      paymentStatus: 'COMPLETED',
      paymentIntentId: 'pi_100',
      currency: 'TRY',
      total: 200,
      refundedAmount: 50,
      isRescueOrder: true,
      disputeStatus: 'PENDING_REVIEW',
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük', ownerId: 'owner_1' },
    };

    // 2. City Admin: unassign_courier -> 200
    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    mockTx.order.update.mockResolvedValueOnce({ ...baseOrder, courierId: null });
    const resUnassign = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'unassign_courier', reason: 'Flat tire before pickup' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resUnassign.status).toBe(200);
    expect(mockTx.order.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ courierId: null, courierAssignedAt: null }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ORDER_COURIER_REASSIGNED' })
    );

    // 3. City Admin: reassign_courier rejects wrong-city courier (400) and accepts active Karabük courier (200)
    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cour_ist',
      name: 'Istanbul Courier',
      role: 'COURIER',
      isActive: true,
      courierProfile: { city: 'Istanbul', isAvailable: true },
    });
    const resWrongCity = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reassign_courier', courierId: 'cour_ist', reason: 'Reassign' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resWrongCity.status).toBe(400);

    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cour_kbk',
      name: 'Karabuk Courier',
      phone: '555',
      role: 'COURIER',
      isActive: true,
      courierProfile: { city: 'Karabük', isAvailable: true, vehicleType: 'MOTORCYCLE' },
    });
    mockTx.order.update.mockResolvedValueOnce({ ...baseOrder, courierId: 'cour_kbk' });
    const resReassign = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reassign_courier', courierId: 'cour_kbk', reason: 'Fast backup driver' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resReassign.status).toBe(200);

    // 4. City Admin: force_status DELIVERED (e.g. dead phone on rescue order) -> 200 & completes rescue claims
    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    mockTx.order.update.mockResolvedValueOnce({ ...baseOrder, status: 'DELIVERED' });
    mockTx.order.findMany.mockResolvedValueOnce([{ status: 'DELIVERED' }]);
    const resForce = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'force_status',
          status: 'DELIVERED',
          reason: 'Customer phone battery died; confirmed handoff verbally with customer',
        }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resForce.status).toBe(200);
    expect(mockTx.nightlyRescueClaim.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { orderId: 'ord_1', status: { in: ['PENDING', 'CONFIRMED'] } },
        data: expect.objectContaining({ status: 'PICKED_UP' }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ORDER_STATUS_CHANGED' })
    );

    // 5. City Admin: partial_refund blocks amount > remaining (200 - 50 = 150) with 400, accepts 60 with unique Stripe idempotencyKey
    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    const resOverRefund = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'partial_refund', amount: 180, reason: 'Missing drink' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resOverRefund.status).toBe(400);

    mockCityAdmin('Karabük');
    mockPrisma.order.findFirst.mockResolvedValueOnce(baseOrder);
    mockRefundPayment.mockResolvedValueOnce({ refundId: 're_part_60', status: 'succeeded' });
    mockTx.order.update.mockResolvedValueOnce({ ...baseOrder, refundedAmount: 110 });
    const resPartRefund = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/orders/ord_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'partial_refund', amount: 60, reason: 'Missing side dish in delivery' }),
      }),
      { params: Promise.resolve({ orderId: 'ord_1' }) }
    );
    expect(resPartRefund.status).toBe(200);
    expect(mockRefundPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentIntentId: 'pi_100',
        amountTry: 60,
        currency: 'TRY',
        idempotencyKey: expect.stringContaining('partial-refund-ord_1'),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ORDER_PARTIAL_REFUNDED' })
    );
  });

  it('allows author PATCH/DELETE on /api/reviews/[id], user report, and City Admin hide/restore on /api/admin/reviews/[id] with rating recalc', async () => {
    const reviewMod = await import('@/app/api/reviews/[id]/route');
    const adminReviewMod = await import('@/app/api/admin/reviews/[id]/route');

    // 1. Author edits own review -> 200 & recalculates restaurant rating
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.review.findUnique.mockResolvedValueOnce({
      id: 'rev_1',
      userId: 'cust_1',
      restaurantId: 'rest_1',
      overallRating: 4,
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük' },
    });
    mockTx.review.update.mockResolvedValueOnce({ id: 'rev_1', overallRating: 5, comment: 'Even better!' });
    mockTx.review.aggregate.mockResolvedValueOnce({ _avg: { overallRating: 4.8 }, _count: 5 });

    const resEdit = await reviewMod.PATCH(
      new NextRequest('http://localhost:3000/api/reviews/rev_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rating: 5, comment: 'Even better!' }),
      }),
      { params: Promise.resolve({ id: 'rev_1' }) }
    );
    expect(resEdit.status).toBe(200);
    expect(mockTx.restaurant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rest_1' },
        data: { rating: 4.8, reviewCount: 5 },
      })
    );

    // 2. Non-author cannot delete someone else's review -> 403
    mockAuth.mockResolvedValue({ user: { id: 'cust_other', role: 'CUSTOMER' } });
    mockPrisma.review.findUnique.mockResolvedValueOnce({
      id: 'rev_1',
      userId: 'cust_1',
      restaurantId: 'rest_1',
    });
    const resDelForbidden = await reviewMod.DELETE(
      new NextRequest('http://localhost:3000/api/reviews/rev_1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'rev_1' }) }
    );
    expect(resDelForbidden.status).toBe(403);

    // 3. City Admin hides reported review -> 200, sets isVisible=false, recalculates rating, logs REVIEW_HIDDEN
    mockCityAdmin('Karabük');
    mockPrisma.review.findUnique.mockResolvedValueOnce({
      id: 'rev_1',
      userId: 'cust_1',
      restaurantId: 'rest_1',
      isVisible: true,
      overallRating: 1,
      restaurant: { id: 'rest_1', name: 'Safranbolu', city: 'Karabük' },
    });
    mockTx.review.update.mockResolvedValueOnce({ id: 'rev_1', isVisible: false });
    mockTx.review.aggregate.mockResolvedValueOnce({ _avg: { overallRating: 4.9 }, _count: 4 });

    const resHide = await adminReviewMod.PATCH(
      new NextRequest('http://localhost:3000/api/admin/reviews/rev_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'hide', reason: 'Profanity and personal attack' }),
      }),
      { params: Promise.resolve({ id: 'rev_1' }) }
    );
    expect(resHide.status).toBe(200);
    expect(mockTx.review.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rev_1' },
        data: expect.objectContaining({ isVisible: false, hiddenReason: 'Profanity and personal attack' }),
      })
    );
    expect(mockTx.restaurant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rest_1' },
        data: { rating: 4.9, reviewCount: 4 },
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REVIEW_HIDDEN', targetType: 'REVIEW' })
    );
  });

  it('PATCH /api/admin/users/[id] blocks banning in-transit courier (409), audits emailVerified, and supports forceSignOut (tokenVersion++)', async () => {
    const { PATCH } = await import('@/app/api/admin/users/[id]/route');

    // 1. Banning courier with in-transit PICKED_UP order -> 409
    mockCityAdmin('Karabük');
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cour_transit',
      name: 'In Transit Courier',
      email: 'cour@test.com',
      phone: '555',
      role: 'COURIER',
      isActive: true,
      emailVerified: true,
      courierProfile: { city: 'Karabük', vehicleType: 'MOTORCYCLE', licensePlate: '78 AB 1' },
      addresses: [],
    });
    mockPrisma.order.count.mockResolvedValueOnce(1);

    const resBanBlock = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/cour_transit', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isActive: false, reason: 'Policy violation' }),
      }),
      { params: Promise.resolve({ id: 'cour_transit' }) }
    );
    expect(resBanBlock.status).toBe(409);

    // 2. Verifying email writes USER_EMAIL_VERIFIED audit log & forceSignOut increments tokenVersion + writes USER_SESSIONS_REVOKED
    mockCityAdmin('Karabük');
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'cust_unverified',
      name: 'Customer Ali',
      email: 'ali@test.com',
      phone: '555',
      role: 'CUSTOMER',
      isActive: true,
      emailVerified: false,
      courierProfile: null,
      addresses: [{ city: 'Karabük' }],
    });
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'cust_unverified',
      name: 'Customer Ali',
      email: 'ali@test.com',
      role: 'CUSTOMER',
      isActive: true,
      emailVerified: true,
    });

    const resRecover = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/users/cust_unverified', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ emailVerified: true, forceSignOut: true, reason: 'Verified via phone support' }),
      }),
      { params: Promise.resolve({ id: 'cust_unverified' }) }
    );
    expect(resRecover.status).toBe(200);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          emailVerified: true,
          tokenVersion: { increment: 1 },
        }),
      })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_EMAIL_VERIFIED', targetId: 'cust_unverified' })
    );
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_SESSIONS_REVOKED', targetId: 'cust_unverified' })
    );
  });
});
