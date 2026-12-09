import 'server-only';
import type { Prisma } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { canAccessRegion, isGlobalAdmin } from '@/lib/admin-jurisdiction';
import { resolveAdminTier, type AdminTier } from '@/lib/admin-hierarchy';

export interface AdminContext {
  adminId: string;
  adminJurisdiction: string[];
  isGlobal: boolean;
  adminTier: AdminTier;
  adminScopeRegion: string | null;
  supervisorId: string | null;
  allCoveredRegions: string[];
}

export type AdminAuthResult =
  | { ok: true; ctx: AdminContext }
  | { ok: false; status: 401 | 403; error: string };

export async function requireAdmin(): Promise<AdminAuthResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      isActive: true,
      adminJurisdiction: true,
      adminTier: true,
      adminScopeRegion: true,
      supervisorId: true,
    },
  });

  if (!adminUser || !adminUser.isActive || adminUser.role !== 'ADMIN') {
    return { ok: false, status: 403, error: 'Forbidden' };
  }

  const adminJurisdiction = adminUser.adminJurisdiction || [];
  const isGlobal = isGlobalAdmin(adminJurisdiction);
  const adminTier = resolveAdminTier({
    adminTier: adminUser.adminTier,
    adminJurisdiction,
    isGlobal,
  });

  let allCoveredRegions: string[] = [];
  if (!isGlobal) {
    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: { adminJurisdiction: true },
    });
    allCoveredRegions = Array.from(new Set(allAdmins.flatMap((a) => a.adminJurisdiction)));
  }

  return {
    ok: true,
    ctx: {
      adminId: adminUser.id,
      adminJurisdiction,
      isGlobal,
      adminTier,
      adminScopeRegion: adminUser.adminScopeRegion ?? null,
      supervisorId: adminUser.supervisorId ?? null,
      allCoveredRegions,
    },
  };
}

export function canAdminAccessCity(ctx: AdminContext, city: string | null | undefined): boolean {
  if (ctx.isGlobal) return true;
  if (!city) return true; // Unassigned city falls back to regional admins
  if (canAccessRegion(ctx.adminJurisdiction, city)) return true;
  // Uncovered regions (no admin covers them) are accessible as fallback
  const normalized = city.trim().toLocaleLowerCase('tr-TR');
  const isCoveredByAnyone = ctx.allCoveredRegions.some(
    (r) => r.trim().toLocaleLowerCase('tr-TR') === normalized
  );
  return !isCoveredByAnyone;
}

export function buildScopedRestaurantWhere(ctx: AdminContext): Prisma.RestaurantWhereInput {
  if (ctx.isGlobal) return {};
  return {
    OR: [
      ...ctx.adminJurisdiction.map((city) => ({
        city: { equals: city, mode: 'insensitive' as const },
      })),
      ...(ctx.allCoveredRegions.length > 0
        ? [{ city: { notIn: ctx.allCoveredRegions } }]
        : []),
    ],
  };
}

export function buildScopedOrderWhere(ctx: AdminContext): Prisma.OrderWhereInput {
  if (ctx.isGlobal) return {};
  return {
    restaurant: buildScopedRestaurantWhere(ctx),
  };
}

export function buildScopedModRequestWhere(ctx: AdminContext): Prisma.ModificationRequestWhereInput {
  if (ctx.isGlobal) return {};
  return {
    OR: [
      ...ctx.adminJurisdiction.map((city) => ({
        targetCity: { equals: city, mode: 'insensitive' as const },
      })),
      ...(ctx.allCoveredRegions.length > 0
        ? [{ targetCity: { notIn: ctx.allCoveredRegions } }]
        : []),
    ],
  };
}

export function buildScopedTicketWhere(ctx: AdminContext): Prisma.SupportTicketWhereInput {
  if (ctx.isGlobal) return {};
  return {
    OR: [
      ...ctx.adminJurisdiction.map((city) => ({
        region: { equals: city, mode: 'insensitive' as const },
      })),
      ...(ctx.allCoveredRegions.length > 0
        ? [{ region: { notIn: ctx.allCoveredRegions } }]
        : []),
      { region: null },
    ],
  };
}
