import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockAuth = vi.fn();
const mockCreateAuditLog = vi.fn().mockResolvedValue(undefined);

const mockPrisma = {
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
};

vi.mock('@/lib/auth', () => ({ auth: () => mockAuth() }));
vi.mock('@/lib/auditLog', () => ({
  createAuditLog: (...args: unknown[]) => mockCreateAuditLog(...args),
  getClientIP: () => '127.0.0.1',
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
