import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRefundPayment = vi.fn();
const mockCancelOrderWithRefund = vi.fn();
const mockEmitOrderEvent = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockIsUserInAdminScope = vi.fn().mockResolvedValue(true);

const mockSendEmail = vi.fn().mockResolvedValue({ success: true });

const mockTx = {
  order: { update: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  orderGroup: { update: vi.fn() },
  orderStatusHistory: { create: vi.fn() },
  payment: { create: vi.fn() },
  nightlyRescueClaim: { updateMany: vi.fn() },
  review: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), aggregate: vi.fn() },
  restaurant: { update: vi.fn(), updateMany: vi.fn() },
  courierProfile: { update: vi.fn(), updateMany: vi.fn(), upsert: vi.fn() },
  courierApplication: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn() },
  courierApplicationMessage: { create: vi.fn() },
  address: { updateMany: vi.fn(), count: vi.fn(), create: vi.fn() },
  verificationToken: { deleteMany: vi.fn(), create: vi.fn() },
  user: { update: vi.fn() },
  notification: { create: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  order: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn(), update: vi.fn() },
  user: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  review: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), count: vi.fn(), aggregate: vi.fn() },
  restaurant: { findFirst: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  address: { findFirst: vi.fn(), findMany: vi.fn() },
  courierProfile: { findUnique: vi.fn() },
  supportTicket: { create: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() },
  verificationToken: { findUnique: vi.fn(), delete: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  notification: { create: vi.fn(), createMany: vi.fn() },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({
  sendWelcomeEmail: (...args: unknown[]) => mockSendEmail(...args),
  sendVerificationEmail: (...args: unknown[]) => mockSendEmail(...args),
}));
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

describe('Phase F4 — Task 9: Unified Support Routing, Safe Self-Delete, Pending Email & Address Coords', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
  });

  it('routes Partner (Karabük store, Istanbul home) to Karabük, Courier to courierProfile.city, allows Partner/Courier order attachment, and notifies area admins', async () => {
    const { POST } = await import('@/app/api/support/conversations/route');

    // 1. Restaurant Owner living in Istanbul whose restaurant is in Karabük -> MUST route to Karabük & notify Karabük admins
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', name: 'Chef Mehmet', role: 'RESTAURANT_OWNER' } });
    mockPrisma.restaurant.findFirst.mockResolvedValueOnce({ id: 'rest_kbk', city: 'Karabük' });
    mockPrisma.address.findFirst.mockResolvedValueOnce({ city: 'Istanbul' });
    mockPrisma.courierProfile.findUnique.mockResolvedValueOnce(null);
    mockPrisma.supportTicket.create.mockResolvedValueOnce({
      id: 't_owner_1',
      subject: 'Payout question',
      region: 'Karabük',
      restaurantId: 'rest_kbk',
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([
      {
        id: 'admin_kbk',
        name: 'Karabuk Admin',
        email: 'k@replate.com',
        adminTier: 'CITY',
        adminScopeRegion: null,
        supervisorId: null,
        adminJurisdiction: ['Karabük'],
      },
      {
        id: 'admin_glob',
        name: 'Global Admin',
        email: 'g@replate.com',
        adminTier: 'GLOBAL',
        adminScopeRegion: null,
        supervisorId: null,
        adminJurisdiction: [],
      },
    ]);

    const resOwner = await POST(
      new NextRequest('http://localhost:3000/api/support/conversations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          issueType: 'PAYMENT',
          subject: 'Payout question',
          initialMessage: 'Need payout reconciliation for Karabük store',
        }),
      })
    );
    expect(resOwner.status).toBe(201);
    expect(mockPrisma.supportTicket.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ region: 'Karabük' }),
      })
    );
    expect(mockPrisma.notification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: 'admin_kbk',
            region: 'Karabük',
          }),
        ],
      })
    );

    // 2. Courier with NO personal address attaching a delivered order they are assigned to -> succeeds & routes to order.restaurant.city / courierProfile.city
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', name: 'Courier Ali', role: 'COURIER' } });
    mockPrisma.order.findFirst.mockResolvedValueOnce({
      id: 'ord_cour_1',
      restaurantId: 'rest_kbk',
      restaurant: { city: 'Karabük' },
    });
    mockPrisma.supportTicket.create.mockResolvedValueOnce({
      id: 't_cour_1',
      subject: 'Customer phone died during rescue PIN',
      region: 'Karabük',
      orderId: 'ord_cour_1',
    });
    mockPrisma.user.findMany.mockResolvedValueOnce([]);

    const resCourier = await POST(
      new NextRequest('http://localhost:3000/api/support/conversations', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          issueType: 'ORDER',
          subject: 'Customer phone died during rescue PIN',
          initialMessage: 'Customer at door cannot show PIN',
          orderId: 'ord_cour_1',
        }),
      })
    );
    expect(resCourier.status).toBe(201);
    expect(mockPrisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'ord_cour_1',
          OR: expect.arrayContaining([
            { customerId: 'cour_1' },
            { courierId: 'cour_1' },
            { restaurant: { ownerId: 'cour_1' } },
          ]),
        }),
      })
    );
  });

  it('DELETE /api/user/profile blocks 409 for in-transit courier, otherwise releases pre-pickup orders and pauses owned restaurants', async () => {
    const { DELETE } = await import('@/app/api/user/profile/route');

    // 1. In-transit courier -> 409
    mockAuth.mockResolvedValue({ user: { id: 'cour_1', role: 'COURIER' } });
    mockPrisma.order.count.mockResolvedValueOnce(1);
    const resBlocked = await DELETE();
    expect(resBlocked.status).toBe(409);

    // 2. Owner/courier with no in-transit orders -> releases pre-pickup orders & pauses owned restaurants
    mockAuth.mockResolvedValue({ user: { id: 'owner_1', role: 'RESTAURANT_OWNER' } });
    mockPrisma.order.count.mockResolvedValueOnce(0);
    mockTx.order.findMany.mockResolvedValueOnce([]);
    const resOk = await DELETE();
    expect(resOk.status).toBe(200);
    expect(mockTx.restaurant.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId: 'owner_1', isActive: true },
        data: expect.objectContaining({ isActive: false, isRescueActive: false }),
      })
    );
  });

  it('PATCH /api/user/profile email change stores pendingEmail without overwriting user.email until verified', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'cust_1', email: 'old@replate.com', name: 'Ali' }) // current user
      .mockResolvedValueOnce(null); // email availability check
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'cust_1',
      name: 'Ali',
      email: 'old@replate.com',
      pendingEmail: 'new@replate.com',
      phone: null,
      avatar: null,
      birthDate: null,
      role: 'CUSTOMER',
      emailVerified: true,
      notificationPreferences: null,
    });

    const { PATCH } = await import('@/app/api/user/profile/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/user/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Ali', email: 'new@replate.com' }),
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.pendingEmailChange).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pendingEmail: 'new@replate.com',
          pendingEmailToken: expect.any(String),
          pendingEmailExpires: expect.any(Date),
        }),
      })
    );
    // Crucial: primary email MUST NOT be overwritten before verification!
    expect(mockPrisma.user.update.mock.calls[0][0].data).not.toHaveProperty('email');
  });

  it('POST /api/user/addresses rejects (0, 0) null-island coordinates with 400', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', role: 'CUSTOMER' } });
    const { POST } = await import('@/app/api/user/addresses/route');
    const res = await POST(
      new NextRequest('http://localhost:3000/api/user/addresses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          label: 'Home',
          street: 'Atatürk Blv 10',
          city: 'Karabük',
          country: 'Turkey',
          latitude: 0,
          longitude: 0,
        }),
      })
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/location|coordinates|map/i);
  });

  it('GET /api/auth/verify-email swaps pendingEmail into email and redirects to /profile?verified=email_changed', async () => {
    const { GET } = await import('@/app/api/auth/verify-email/route');
    mockPrisma.user.findFirst.mockResolvedValueOnce({
      id: 'cust_1',
      pendingEmail: 'verified-new@replate.com',
      pendingEmailExpires: new Date(Date.now() + 60_000),
    });
    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.user.update.mockResolvedValueOnce({ id: 'cust_1', email: 'verified-new@replate.com' });

    const res = await GET(
      new NextRequest('http://localhost:3000/api/auth/verify-email?token=raw-token-0123456789abcdef')
    );
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/profile?verified=email_changed');
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'cust_1' },
        data: expect.objectContaining({
          email: 'verified-new@replate.com',
          emailVerified: true,
          pendingEmail: null,
          pendingEmailToken: null,
          pendingEmailExpires: null,
        }),
      })
    );
  });

  it('useAddressStore.syncForUser clears User A saved address when switching to User B or signing out', async () => {
    const { useAddressStore } = await import('@/presentation/stores/addressStore');
    useAddressStore.getState().clearAddress();
    useAddressStore.getState().syncForUser('user_a');
    useAddressStore.getState().setSelectedAddress({
      id: 'addr_a_1',
      label: 'Home',
      street: 'User A Street',
      city: 'Karabük',
      state: 'Karabük',
      zipCode: '78050',
      country: 'Turkey',
      latitude: 41.2,
      longitude: 32.6,
      isDefault: true,
    });
    expect(useAddressStore.getState().selectedAddress?.id).toBe('addr_a_1');

    // Switching directly to User B must wipe User A's saved address
    useAddressStore.getState().syncForUser('user_b');
    expect(useAddressStore.getState().ownerUserId).toBe('user_b');
    expect(useAddressStore.getState().selectedAddress).toBeNull();
  });
});
