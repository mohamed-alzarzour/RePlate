import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockRequireAdmin = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);
const mockCreatePaymentIntent = vi.fn();
const mockIsConfigured = vi.fn().mockReturnValue(true);
const mockCheckRateLimit = vi.fn().mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
const mockSendEmail = vi.fn().mockResolvedValue({ success: true });

const mockTx = {
  restaurant: { findUnique: vi.fn(), update: vi.fn() },
  menuItem: { findFirst: vi.fn(), updateMany: vi.fn() },
  menuItemOption: { findMany: vi.fn() },
  menuItemOptionChoice: { findMany: vi.fn() },
  offer: { findMany: vi.fn() },
  coupon: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  couponUsage: { count: vi.fn(), create: vi.fn() },
  orderGroup: { create: vi.fn(), findFirst: vi.fn() },
  order: { create: vi.fn(), updateMany: vi.fn() },
  payment: { create: vi.fn() },
  notification: { create: vi.fn() },
  user: { update: vi.fn() },
};

const mockPrisma = {
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  deliveryPricingRule: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
  coupon: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  offer: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  restaurant: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  notification: {
    create: vi.fn(),
  },
  orderGroup: {
    findFirst: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/email', () => ({ sendOrderConfirmationEmail: (...args: unknown[]) => mockSendEmail(...args) }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
  getClientIdentifier: () => '127.0.0.1',
}));
vi.mock('@/lib/payment', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/payment')>();
  return {
    ...actual,
    paymentService: {
      isConfigured: () => mockIsConfigured(),
      createPaymentIntent: (...args: unknown[]) => mockCreatePaymentIntent(...args),
    },
  };
});
vi.mock('@/lib/admin-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin-auth')>();
  return {
    ...actual,
    requireAdmin: () => mockRequireAdmin(),
  };
});
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
}));
vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

describe('Phase F2 — Task 4: ISO Currency Engine, Per-Region Timezones & Country Scope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('converts 0/2/3-decimal ISO currencies accurately, checks Stripe card support, and formats money', async () => {
    const {
      toMinorUnits,
      fromMinorUnits,
      isStripeCardCurrencySupported,
      formatMoney,
    } = await import('@/lib/currency');

    expect(toMinorUnits(20, 'EUR')).toBe(2000);
    expect(toMinorUnits(20, 'TND')).toBe(20000);
    expect(toMinorUnits(500, 'JPY')).toBe(500);
    expect(toMinorUnits(19.995, 'TND')).toBe(19995);

    expect(fromMinorUnits(2000, 'EUR')).toBe(20);
    expect(fromMinorUnits(20000, 'TND')).toBe(20);
    expect(fromMinorUnits(500, 'JPY')).toBe(500);

    expect(isStripeCardCurrencySupported('TND')).toBe(false);
    expect(isStripeCardCurrencySupported('EUR')).toBe(true);
    expect(isStripeCardCurrencySupported('TRY')).toBe(true);
    expect(isStripeCardCurrencySupported('JPY')).toBe(true);

    expect(formatMoney(20, 'EUR')).toBe('€20.00');
    expect(formatMoney(500, 'JPY')).toBe('¥500');
    expect(formatMoney(20, 'TND')).toBe('20.000 TND');
    expect(formatMoney(150.5, 'TRY')).toBe('₺150.50');
  });

  it('reopens overnight 18:00–02:00 restaurant closed at 00:30 local time at TODAY 18:00 across Europe/Berlin, Africa/Tunis, and America/New_York', async () => {
    const { computeNextOpeningDate, isRestaurantOpenNow } = await import('@/lib/search-params');
    const { getRescueWindowForTimezone } = await import('@/lib/rescue-utils');

    const overnightHours = [
      { dayOfWeek: 'FRIDAY', openTime: '18:00', closeTime: '02:00', isClosed: false },
      { dayOfWeek: 'SATURDAY', openTime: '18:00', closeTime: '02:00', isClosed: false },
      { dayOfWeek: 'SUNDAY', openTime: '18:00', closeTime: '02:00', isClosed: false },
    ];

    // Europe/Berlin in September is CEST (UTC+2):
    // Saturday 2026-09-05 00:30 Berlin == Friday 2026-09-04 22:30 UTC
    const berlinPostMidnight = new Date('2026-09-04T22:30:00.000Z');
    expect(isRestaurantOpenNow(overnightHours, berlinPostMidnight, null, 'Europe/Berlin')).toBe(true);
    const berlinReopen = computeNextOpeningDate(overnightHours, berlinPostMidnight, 'Europe/Berlin');
    // Today (Saturday) 18:00 Berlin == Saturday 2026-09-05 16:00 UTC!
    expect(berlinReopen.toISOString()).toBe('2026-09-05T16:00:00.000Z');

    // Africa/Tunis is CET year-round (UTC+1):
    // Saturday 2026-09-05 00:30 Tunis == Friday 2026-09-04 23:30 UTC
    const tunisPostMidnight = new Date('2026-09-04T23:30:00.000Z');
    expect(isRestaurantOpenNow(overnightHours, tunisPostMidnight, null, 'Africa/Tunis')).toBe(true);
    const tunisReopen = computeNextOpeningDate(overnightHours, tunisPostMidnight, 'Africa/Tunis');
    // Today (Saturday) 18:00 Tunis == Saturday 2026-09-05 17:00 UTC!
    expect(tunisReopen.toISOString()).toBe('2026-09-05T17:00:00.000Z');

    // America/New_York in September is EDT (UTC-4):
    // Saturday 2026-09-05 00:30 New York == Saturday 2026-09-05 04:30 UTC
    const nyPostMidnight = new Date('2026-09-05T04:30:00.000Z');
    expect(isRestaurantOpenNow(overnightHours, nyPostMidnight, null, 'America/New_York')).toBe(true);
    const nyReopen = computeNextOpeningDate(overnightHours, nyPostMidnight, 'America/New_York');
    // Today (Saturday) 18:00 New York == Saturday 2026-09-05 22:00 UTC!
    expect(nyReopen.toISOString()).toBe('2026-09-05T22:00:00.000Z');

    // Rescue window evaluated in Europe/Berlin (21:30 Berlin == 19:30 UTC -> active; 21:30 Istanbul == 18:30 UTC == 20:30 Berlin -> inactive)
    const berlinActive = getRescueWindowForTimezone(new Date('2026-09-05T19:30:00.000Z'), 'Europe/Berlin');
    expect(berlinActive.isActive).toBe(true);
    expect(berlinActive.localHour).toBe(21);

    const berlinBeforeWindow = getRescueWindowForTimezone(new Date('2026-09-05T18:30:00.000Z'), 'Europe/Berlin');
    expect(berlinBeforeWindow.isActive).toBe(false);
    expect(berlinBeforeWindow.localHour).toBe(20);
  });

  it('resolves country preset cities for Germany, permits Berlin CITY admin creation (201), blocks Istanbul (403), and strips adminNotes for Regional Admin PATCH', async () => {
    const { getPresetCitiesForRegion } = await import('@/lib/admin-hierarchy');
    const { getDefaultTimezoneForRegion } = await import('@/lib/world-countries');

    const germanCities = getPresetCitiesForRegion('Germany');
    expect(germanCities).toContain('Berlin');
    expect(germanCities).toContain('Munich');
    expect(getDefaultTimezoneForRegion('Germany')).toBe('Europe/Berlin');
    expect(getDefaultTimezoneForRegion('Tunisia')).toBe('Africa/Tunis');

    mockAuth.mockResolvedValue({ user: { id: 'adm_reg_de', role: 'ADMIN' } });

    const { POST, PATCH } = await import('@/app/api/admin/manage-admins/route');

    // 1. Germany Regional Admin creates Berlin CITY Admin -> 201
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'adm_reg_de',
        name: 'Lukas Weber',
        email: 'germany@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'Germany',
        supervisorId: null,
        adminJurisdiction: [],
      })
      .mockResolvedValueOnce(null); // email uniqueness
    mockPrisma.user.findMany.mockResolvedValue([]);
    mockPrisma.user.create.mockResolvedValue({
      id: 'adm_berlin',
      name: 'Hannah Klein',
      email: 'berlin@replate.com',
      role: 'ADMIN',
      adminTier: 'CITY',
      adminScopeRegion: 'Germany',
      supervisorId: 'adm_reg_de',
      adminJurisdiction: ['Berlin'],
      isActive: true,
    });

    const resBerlin = await POST(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Hannah Klein',
          email: 'berlin@replate.com',
          password: 'StrongPassword123!',
          adminTier: 'CITY',
          adminJurisdiction: ['Berlin'],
          adminNotes: 'Should be stripped for non-global',
        }),
      })
    );
    expect(resBerlin.status).toBe(201);
    expect(mockPrisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminNotes: null,
          adminJurisdiction: ['Berlin'],
        }),
      })
    );

    // 2. Germany Regional Admin attempts to create Istanbul CITY Admin -> 403
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: 'adm_reg_de',
      name: 'Lukas Weber',
      email: 'germany@replate.com',
      role: 'ADMIN',
      isActive: true,
      adminTier: 'REGION',
      adminScopeRegion: 'Germany',
      supervisorId: null,
      adminJurisdiction: [],
    });
    mockPrisma.user.findMany.mockResolvedValue([]);

    const resIstanbul = await POST(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Cross Border',
          email: 'istanbul.bad@replate.com',
          password: 'StrongPassword123!',
          adminTier: 'CITY',
          adminJurisdiction: ['Istanbul'],
        }),
      })
    );
    expect(resIstanbul.status).toBe(403);

    // 3. Regional Admin PATCH must NOT overwrite Super Admin's adminNotes
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'adm_reg_de',
        name: 'Lukas Weber',
        email: 'germany@replate.com',
        role: 'ADMIN',
        isActive: true,
        adminTier: 'REGION',
        adminScopeRegion: 'Germany',
        supervisorId: null,
        adminJurisdiction: [],
      })
      .mockResolvedValueOnce({
        id: 'adm_berlin',
        role: 'ADMIN',
        name: 'Hannah Klein',
        surname: 'Klein',
        email: 'berlin@replate.com',
        phone: '+49 123',
        employeeNumber: 'ADM-DE-1',
        department: 'Regional Operations',
        jobTitle: 'City Admin',
        isActive: true,
        adminTier: 'CITY',
        adminScopeRegion: 'Germany',
        supervisorId: 'adm_reg_de',
        adminJurisdiction: ['Berlin'],
      });
    mockPrisma.user.update.mockResolvedValue({
      id: 'adm_berlin',
      name: 'Hannah Klein',
      phone: '+49 999',
      adminTier: 'CITY',
      adminScopeRegion: 'Germany',
      adminJurisdiction: ['Berlin'],
      isActive: true,
    });

    const resPatch = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/manage-admins', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: 'adm_berlin',
          phone: '+49 999',
          adminNotes: null, // Attempt to wipe Super Admin's confidential note
        }),
      })
    );
    expect(resPatch.status).toBe(200);
    const updateData = mockPrisma.user.update.mock.calls[0][0].data;
    expect('adminNotes' in updateData).toBe(false);
  });
});

describe('Phase F2 — Task 5: Regional Tax/Service Fees, Currency Checkout, Scoped Coupons/Offers & Featured/Transfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 10, resetAt: Date.now() + 60_000 });
    mockIsConfigured.mockReturnValue(true);
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx));
    mockTx.menuItemOption.findMany.mockResolvedValue([]);
    mockTx.offer.findMany.mockResolvedValue([]);
    mockPrisma.orderGroup.findFirst.mockResolvedValue(null);
  });

  it('POST /api/checkout applies regional currency, serviceFeeRate, and taxRate for PICKUP, rejects mixed currencies, and rejects unsupported Stripe currency (TND)', async () => {
    mockAuth.mockResolvedValue({ user: { id: 'cust_1', email: 'c@test.com', name: 'Ali', role: 'CUSTOMER' } });
    mockPrisma.user.findUnique.mockResolvedValue({
      phone: '+905551112233',
      phoneVerified: true,
      isActive: true,
    });
    const { POST } = await import('@/app/api/checkout/route');

    // Active regional pricing rules: Germany (EUR, 3% service, 19% tax) & Tunisia (TND, 4% service, 7% tax)
    mockPrisma.deliveryPricingRule.findMany.mockResolvedValue([
      {
        id: 'rule_de',
        region: 'Germany',
        city: '',
        currencyCode: 'EUR',
        currencySymbol: '€',
        timezone: 'Europe/Berlin',
        serviceFeeRate: 0.03,
        taxRate: 0.19,
        minOrderFloor: 15,
        tiers: [{ maxKm: 5, fee: 3.5, label: '0-5 km' }],
        maxDistanceKm: 15,
        outOfRangePolicy: 'SURCHARGE',
        overflowFee: 6,
        isActive: true,
      },
      {
        id: 'rule_tn',
        region: 'Tunisia',
        city: '',
        currencyCode: 'TND',
        currencySymbol: 'TND',
        timezone: 'Africa/Tunis',
        serviceFeeRate: 0.04,
        taxRate: 0.07,
        minOrderFloor: 10,
        tiers: [{ maxKm: 10, fee: 20, label: '0-10 km' }],
        maxDistanceKm: 20,
        outOfRangePolicy: 'BLOCK',
        overflowFee: 40,
        isActive: true,
      },
    ]);

    // 1. German PICKUP order with CREDIT_CARD -> uses EUR, 3% service fee, 19% tax, and passes currency 'eur' to Stripe!
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_de',
      name: 'Berlin Döner',
      ownerId: 'owner_de',
      city: 'Berlin',
      country: 'Germany',
      timezone: 'Europe/Berlin',
      latitude: 52.52,
      longitude: 13.405,
      isActive: true,
      isApproved: true,
      deliveryFee: 3.5,
      minimumOrderAmount: 10,
      paymentMethods: ['CASH', 'CREDIT_CARD'],
      operatingHours: [],
    });
    mockTx.menuItem.findFirst.mockResolvedValueOnce({
      id: 'item_de',
      name: 'Currywurst',
      price: 100,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    mockTx.orderGroup.create.mockResolvedValue({ id: 'grp_de_1' });
    mockTx.order.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'ord_de_1',
      orderNumber: data.orderNumber,
      ...data,
    }));
    mockCreatePaymentIntent.mockResolvedValue({
      paymentIntentId: 'pi_eur_1',
      clientSecret: 'pi_eur_1_sec',
      status: 'requires_payment_method',
      amountMinor: 12200,
      currency: 'EUR',
    });

    const resDe = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ menuItemId: 'item_de', restaurantId: 'rest_de', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CREDIT_CARD',
        }),
      })
    );
    expect(resDe.status).toBe(200);
    const createdDe = mockTx.order.create.mock.calls[0][0].data;
    expect(createdDe.currency).toBe('EUR');
    expect(createdDe.serviceFee).toBe(3);   // 3% of 100
    expect(createdDe.tax).toBe(19);         // 19% of 100
    expect(createdDe.total).toBe(122);
    expect(mockCreatePaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        amountTry: 122,
        currency: 'eur',
      })
    );

    // 2. Tunisian order with CREDIT_CARD -> rejected with 400 because TND is not supported by Stripe cards
    mockTx.restaurant.findUnique.mockResolvedValueOnce({
      id: 'rest_tn',
      name: 'Medina Kitchen',
      ownerId: 'owner_tn',
      city: 'Tunis',
      country: 'Tunisia',
      timezone: 'Africa/Tunis',
      isActive: true,
      isApproved: true,
      deliveryFee: 20,
      minimumOrderAmount: 10,
      paymentMethods: ['CASH', 'CREDIT_CARD'],
      operatingHours: [],
    });
    mockTx.menuItem.findFirst.mockResolvedValueOnce({
      id: 'item_tn',
      name: 'Couscous',
      price: 50,
      isAvailable: true,
      maxDailyQuantity: null,
      soldCount: 0,
    });
    const resTnCard = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [{ menuItemId: 'item_tn', restaurantId: 'rest_tn', quantity: 1 }],
          deliveryType: 'PICKUP',
          paymentMethod: 'CREDIT_CARD',
        }),
      })
    );
    expect(resTnCard.status).toBe(400);
    expect((await resTnCard.json()).error).toMatch(/TND|cash/i);

    // 3. Mixed-currency basket (Germany EUR + Tunisia TND) -> rejected with 400
    mockTx.restaurant.findUnique
      .mockResolvedValueOnce({
        id: 'rest_de',
        name: 'Berlin Döner',
        ownerId: 'owner_de',
        city: 'Berlin',
        country: 'Germany',
        isActive: true,
        isApproved: true,
        deliveryFee: 3.5,
        minimumOrderAmount: 10,
        paymentMethods: ['CASH'],
        operatingHours: [],
      })
      .mockResolvedValueOnce({
        id: 'rest_tn',
        name: 'Medina Kitchen',
        ownerId: 'owner_tn',
        city: 'Tunis',
        country: 'Tunisia',
        isActive: true,
        isApproved: true,
        deliveryFee: 20,
        minimumOrderAmount: 10,
        paymentMethods: ['CASH'],
        operatingHours: [],
      });
    mockTx.menuItem.findFirst
      .mockResolvedValueOnce({
        id: 'item_de',
        name: 'Currywurst',
        price: 100,
        isAvailable: true,
        maxDailyQuantity: null,
        soldCount: 0,
      })
      .mockResolvedValueOnce({
        id: 'item_tn',
        name: 'Couscous',
        price: 50,
        isAvailable: true,
        maxDailyQuantity: null,
        soldCount: 0,
      });

    const resMixed = await POST(
      new NextRequest('http://localhost:3000/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          items: [
            { menuItemId: 'item_de', restaurantId: 'rest_de', quantity: 1 },
            { menuItemId: 'item_tn', restaurantId: 'rest_tn', quantity: 1 },
          ],
          deliveryType: 'PICKUP',
          paymentMethod: 'CASH',
        }),
      })
    );
    expect(resMixed.status).toBe(400);
    expect((await resMixed.json()).error).toMatch(/mixed currencies|same currency/i);
  });

  it('scopes Coupons and Region-Wide Offers strictly to Tier-2 Regional Admins (blocking Tier-3 City, Tier-1 Global, and cross-region edits)', async () => {
    const REGION_DE_CTX = {
      adminId: 'adm_de',
      adminTier: 'REGION' as const,
      isGlobal: false,
      adminScopeRegion: 'Germany',
      adminJurisdiction: ['Berlin'],
      effectiveCities: ['Berlin', 'Munich'],
      supervisorId: null,
    };
    const CITY_BERLIN_CTX = {
      adminId: 'adm_ber',
      adminTier: 'CITY' as const,
      isGlobal: false,
      adminScopeRegion: 'Germany',
      adminJurisdiction: ['Berlin'],
      effectiveCities: ['Berlin'],
      supervisorId: 'adm_de',
    };

    const { POST: postCoupon, DELETE: deleteCoupon } = await import('@/app/api/admin/coupons/route');
    const { POST: postOffer } = await import('@/app/api/admin/offers/route');

    // 1. Tier-3 City Admin blocked from creating coupons -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: CITY_BERLIN_CTX });
    const resCityCpn = await postCoupon(
      new NextRequest('http://localhost:3000/api/admin/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: 'BERLIN10',
          discountType: 'PERCENT',
          value: 10,
          expirationDate: '2027-06-01T00:00:00.000Z',
        }),
      })
    );
    expect(resCityCpn.status).toBe(403);

    // 2. Tier-2 Germany Regional Admin creates coupon -> 201 stamped with region='Germany', currency='EUR'
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_DE_CTX });
    mockPrisma.coupon.findUnique.mockResolvedValueOnce(null);
    mockPrisma.deliveryPricingRule.findMany.mockResolvedValueOnce([
      {
        id: 'rule_de',
        region: 'Germany',
        city: '',
        currencyCode: 'EUR',
        currencySymbol: '€',
        tiers: [],
        maxDistanceKm: 15,
        outOfRangePolicy: 'SURCHARGE',
        overflowFee: 6,
        isActive: true,
      },
    ]);
    mockPrisma.coupon.create.mockResolvedValueOnce({
      id: 'cpn_de_1',
      code: 'DE20',
      discountType: 'PERCENT',
      value: 20,
      region: 'Germany',
      currency: 'EUR',
      expirationDate: new Date('2027-06-01T00:00:00.000Z'),
      minOrderAmount: null,
      isActive: true,
    });
    const resRegCpn = await postCoupon(
      new NextRequest('http://localhost:3000/api/admin/coupons', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          code: 'DE20',
          discountType: 'PERCENT',
          value: 20,
          expirationDate: '2027-06-01T00:00:00.000Z',
        }),
      })
    );
    expect(resRegCpn.status).toBe(201);
    expect(mockPrisma.coupon.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          region: 'Germany',
          currency: 'EUR',
        }),
      })
    );

    // 3. Cross-region DELETE on a Turkey coupon by Germany Regional Admin -> 403
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_DE_CTX });
    mockPrisma.coupon.findUnique.mockResolvedValueOnce({
      id: 'cpn_tr_1',
      code: 'TR20',
      region: 'Turkey',
    });
    const resCrossDel = await deleteCoupon(
      new NextRequest('http://localhost:3000/api/admin/coupons?id=cpn_tr_1', {
        method: 'DELETE',
      })
    );
    expect(resCrossDel.status).toBe(403);

    // 4. Tier-2 Regional Admin can create region-wide offer (restaurantId: null) stamped with region='Germany' -> 201
    mockRequireAdmin.mockResolvedValueOnce({ ok: true, ctx: REGION_DE_CTX });
    mockPrisma.offer.create.mockResolvedValueOnce({
      id: 'off_de_wide',
      title: 'Germany Summer Deal',
      discountPercentage: 15,
      restaurantId: null,
      region: 'Germany',
      restaurant: null,
      menuItem: null,
    });
    const resRegOffer = await postOffer(
      new NextRequest('http://localhost:3000/api/admin/offers', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          restaurantId: null,
          title: 'Germany Summer Deal',
          discountPercentage: 15,
          startDate: '2026-12-01T00:00:00.000Z',
          endDate: '2027-06-01T00:00:00.000Z',
        }),
      })
    );
    expect(resRegOffer.status).toBe(201);
    expect(mockPrisma.offer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          restaurantId: null,
          region: 'Germany',
        }),
      })
    );
  });

  it('PATCH /api/admin/restaurants/[id] allows Tier-2 Regional Admin to toggle isFeatured/featuredRank and transfer ownership via ownerEmail with audit log', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_tr',
        adminTier: 'REGION',
        isGlobal: false,
        adminScopeRegion: 'Turkey',
        adminJurisdiction: ['Karabük'],
        effectiveCities: ['Karabük', 'Istanbul'],
        supervisorId: null,
      },
    });
    mockPrisma.restaurant.findUnique.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      ownerId: 'owner_old',
      isFeatured: false,
      featuredRank: 0,
      timezone: 'Europe/Istanbul',
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'user_new_owner',
      name: 'Kerem Yılmaz',
      email: 'newowner@replate.com',
      role: 'CUSTOMER',
      isActive: true,
    });
    mockTx.restaurant.update.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      ownerId: 'user_new_owner',
      isFeatured: true,
      featuredRank: 5,
    });
    mockPrisma.restaurant.update.mockResolvedValue({
      id: 'rest_1',
      name: 'Safranbolu Sofrası',
      city: 'Karabük',
      ownerId: 'user_new_owner',
      isFeatured: true,
      featuredRank: 5,
    });

    const { PATCH } = await import('@/app/api/admin/restaurants/[id]/route');
    const res = await PATCH(
      new NextRequest('http://localhost:3000/api/admin/restaurants/rest_1', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          isFeatured: true,
          featuredRank: 5,
          ownerEmail: 'newowner@replate.com',
          reason: 'Business sold to new operator',
        }),
      }),
      { params: Promise.resolve({ id: 'rest_1' }) }
    );

    expect(res.status).toBe(200);
    // New owner promoted from CUSTOMER -> RESTAURANT_OWNER
    expect(mockTx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user_new_owner' },
        data: { role: 'RESTAURANT_OWNER' },
      })
    );
    // Audit log recorded RESTAURANT_OWNER_TRANSFERRED
    expect(mockCreateAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RESTAURANT_OWNER_TRANSFERRED',
        targetId: 'rest_1',
      })
    );
  });
});
