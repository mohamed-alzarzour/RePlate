import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockRequireAdmin = vi.fn();
const mockPrisma = {
  user: {
    findMany: vi.fn(),
  },
  auditLog: {
    findMany: vi.fn(),
    count: vi.fn(),
  },
};

vi.mock('@/lib/admin-auth', () => ({
  requireAdmin: () => mockRequireAdmin(),
  expandCityMatchers: (cities: string[]) => cities,
}));

vi.mock('@/infrastructure/database/prisma/client', () => ({
  prisma: mockPrisma,
  default: mockPrisma,
}));

const SEEDED_ADMINS = [
  {
    id: 'adm_super',
    name: 'Mohamed Alzarzour',
    email: 'admin@replate.com',
    employeeNumber: 'ADM-2026-001',
    adminTier: 'GLOBAL',
    adminScopeRegion: null,
    supervisorId: null,
    adminJurisdiction: [],
  },
  {
    id: 'adm_reg_tr',
    name: 'Kemal Demir',
    email: 'admin.karabuk@replate.com',
    employeeNumber: 'ADM-2026-002',
    adminTier: 'REGION',
    adminScopeRegion: 'Turkey',
    supervisorId: 'adm_super',
    adminJurisdiction: ['Karabük', 'Bolu'],
  },
  {
    id: 'adm_city_kbk',
    name: 'Elif Aydın',
    email: 'admin.elif@replate.com',
    employeeNumber: 'ADM-2026-003',
    adminTier: 'CITY',
    adminScopeRegion: 'Turkey',
    supervisorId: 'adm_reg_tr',
    adminJurisdiction: ['Karabük'],
  },
  {
    id: 'adm_city_ber',
    name: 'Lukas Meyer',
    email: 'admin.berlin@replate.com',
    employeeNumber: 'ADM-2026-005',
    adminTier: 'CITY',
    adminScopeRegion: 'Europe',
    supervisorId: null,
    adminJurisdiction: ['Berlin'],
  },
];

describe('GET /api/admin/logs — Pyramid Log Access Control', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockPrisma.user.findMany.mockResolvedValue(SEEDED_ADMINS);
    mockPrisma.auditLog.findMany.mockResolvedValue([]);
    mockPrisma.auditLog.count.mockResolvedValue(0);
  });

  it('restricts City-access Normal Admin strictly to their own logs and blocks inspecting others with 403', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_city_kbk',
        isGlobal: false,
        adminTier: 'CITY',
        adminScopeRegion: 'Turkey',
        supervisorId: 'adm_reg_tr',
        adminJurisdiction: ['Karabük'],
        effectiveCities: ['Karabük'],
      },
    });

    const { GET } = await import('@/app/api/admin/logs/route');

    // Default listing -> strictly own adminId
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/logs'));
    expect(res.status).toBe(200);
    expect(mockPrisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          adminId: { in: ['adm_city_kbk'] },
        }),
      })
    );
    const json = await res.json();
    expect(json.scope.tier).toBe('CITY');
    expect(json.visibleAdmins.map((a: { id: string }) => a.id)).toEqual(['adm_city_kbk']);

    // Attempting to inspect Super Admin logs -> 403 Forbidden
    mockPrisma.auditLog.findMany.mockClear();
    const forbiddenRes = await GET(
      new NextRequest('http://localhost:3000/api/admin/logs?adminId=adm_super')
    );
    expect(forbiddenRes.status).toBe(403);
    expect(mockPrisma.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('allows Region-access Normal Admin to view own + subordinate City Admin logs, and blocks Super Admin / other regions with 403', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_reg_tr',
        isGlobal: false,
        adminTier: 'REGION',
        adminScopeRegion: 'Turkey',
        supervisorId: 'adm_super',
        adminJurisdiction: ['Karabük', 'Bolu'],
        effectiveCities: ['Karabük', 'Bolu'],
      },
    });

    const { GET } = await import('@/app/api/admin/logs/route');

    // Default listing -> self + subordinate Turkey city admin (Elif) + historical Turkey region logs, NOT Super Admin or Berlin
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/logs'));
    expect(res.status).toBe(200);
    const wherePassed = mockPrisma.auditLog.findMany.mock.calls[0][0].where;
    const allowedIdsInWhere: string[] =
      wherePassed.adminId?.in ??
      wherePassed.OR?.find((c: { adminId?: { in?: string[] } }) => Array.isArray(c.adminId?.in))
        ?.adminId.in ??
      [];
    expect(allowedIdsInWhere).toEqual(expect.arrayContaining(['adm_reg_tr', 'adm_city_kbk']));
    expect(allowedIdsInWhere).not.toContain('adm_super');
    expect(allowedIdsInWhere).not.toContain('adm_city_ber');

    // Filtering explicitly for subordinate City Admin -> 200
    const subRes = await GET(
      new NextRequest('http://localhost:3000/api/admin/logs?adminId=adm_city_kbk')
    );
    expect(subRes.status).toBe(200);
    expect(mockPrisma.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ adminId: 'adm_city_kbk' }),
      })
    );

    // Filtering for Super Admin -> 403
    const superRes = await GET(
      new NextRequest('http://localhost:3000/api/admin/logs?adminId=adm_super')
    );
    expect(superRes.status).toBe(403);

    // Filtering for Berlin City Admin (outside Turkey region) -> 403
    const berlinRes = await GET(
      new NextRequest('http://localhost:3000/api/admin/logs?adminId=adm_city_ber')
    );
    expect(berlinRes.status).toBe(403);
  });

  it('allows Super Admin (GLOBAL) unrestricted access to all admins logs and filtering by any admin', async () => {
    mockRequireAdmin.mockResolvedValue({
      ok: true,
      ctx: {
        adminId: 'adm_super',
        isGlobal: true,
        adminTier: 'GLOBAL',
        adminScopeRegion: null,
        supervisorId: null,
        adminJurisdiction: [],
        effectiveCities: [],
      },
    });

    const { GET } = await import('@/app/api/admin/logs/route');

    // Default listing -> unrestricted (no adminId restriction)
    const res = await GET(new NextRequest('http://localhost:3000/api/admin/logs'));
    expect(res.status).toBe(200);
    const wherePassed = mockPrisma.auditLog.findMany.mock.calls[0][0].where;
    expect(wherePassed.adminId).toBeUndefined();
    const json = await res.json();
    expect(json.scope.tier).toBe('GLOBAL');
    expect(json.visibleAdmins).toHaveLength(4);

    // Filtering by any specific City Admin -> 200
    const cityRes = await GET(
      new NextRequest('http://localhost:3000/api/admin/logs?adminId=adm_city_ber')
    );
    expect(cityRes.status).toBe(200);
    expect(mockPrisma.auditLog.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ adminId: 'adm_city_ber' }),
      })
    );
  });
});
