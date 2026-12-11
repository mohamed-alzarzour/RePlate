import 'server-only';
import type { Prisma } from '@prisma/client';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
  type AdminScopeMode,
  type AdminTier,
} from '@/lib/admin-hierarchy';

export interface AdminContext {
  adminId: string;
  adminJurisdiction: string[]; // Directly assigned cities (always [] for GLOBAL)
  effectiveCities: string[]; // Direct cities (CITY) or region + direct + subordinate cities (REGION)
  isGlobal: boolean;
  adminTier: AdminTier;
  adminScopeRegion: string | null;
  supervisorId: string | null;
}

export type AdminAuthResult =
  | { ok: true; ctx: AdminContext }
  | { ok: false; status: 401 | 403; error: string };

export const GLOBAL_READ_ONLY_ERROR =
  'Global Super Admins have read-only oversight on operational resources; city and regional admins handle local operations.';

export const REGIONAL_ONLY_RESTAURANT_ERROR =
  'Only Tier-2 Regional Admins can directly create or edit restaurants without partner modification requests.';

export function parseAdminScopeMode(raw: string | null | undefined): AdminScopeMode {
  return raw === 'direct' ? 'direct' : 'region';
}

export function requireOperationalAdmin(
  ctx: AdminContext
): { ok: true } | { ok: false; status: 403; error: string } {
  if (ctx.isGlobal) {
    return { ok: false, status: 403, error: GLOBAL_READ_ONLY_ERROR };
  }
  return { ok: true };
}

export function requireRegionalAdmin(
  ctx: AdminContext
): { ok: true } | { ok: false; status: 403; error: string } {
  if (ctx.adminTier !== 'REGION') {
    return { ok: false, status: 403, error: REGIONAL_ONLY_RESTAURANT_ERROR };
  }
  return { ok: true };
}

/**
 * Expand a list of city names with ASCII/Turkish spelling variants so PostgreSQL
 * case-insensitive equals() matches both "Istanbul"/"İstanbul" and "Karabuk"/"Karabük".
 */
export function expandCityMatchers(cities: string[]): string[] {
  const out = new Set<string>();
  for (const raw of cities) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    out.add(trimmed);
    const ascii = normalizeCityName(trimmed);
    if (ascii) {
      out.add(ascii);
      // Title-cased ASCII variant
      out.add(ascii.replace(/\b\w/g, (m) => m.toUpperCase()));
    }
    // Turkish dotted-İ variants for common Turkish cities
    if (ascii === 'istanbul') out.add('İstanbul');
    if (ascii === 'izmir') out.add('İzmir');
    if (ascii === 'karabuk') out.add('Karabük');
    if (ascii === 'eskisehir') out.add('Eskişehir');
    if (ascii === 'diyarbakir') out.add('Diyarbakır');
    if (ascii === 'sanliurfa') out.add('Şanlıurfa');
    if (ascii === 'mugla') out.add('Muğla');
  }
  return Array.from(out);
}

export async function requireAdmin(): Promise<AdminAuthResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  const adminUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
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
  const adminTier = resolveAdminTier({
    adminTier: adminUser.adminTier,
    adminJurisdiction,
    adminScopeRegion: adminUser.adminScopeRegion,
  });
  const isGlobal = adminTier === 'GLOBAL';

  let effectiveCities: string[] = [];
  if (adminTier === 'CITY') {
    effectiveCities = [...adminJurisdiction];
  } else if (adminTier === 'REGION') {
    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        adminTier: true,
        adminScopeRegion: true,
        supervisorId: true,
        adminJurisdiction: true,
      },
    });
    const callerNode: AdminHierarchyNode = {
      id: adminUser.id,
      name: adminUser.name,
      email: adminUser.email,
      adminTier,
      adminScopeRegion: adminUser.adminScopeRegion ?? null,
      supervisorId: adminUser.supervisorId ?? null,
      adminJurisdiction,
    };
    effectiveCities = getEffectiveAdminCities(callerNode, allAdmins, 'region');
  }

  return {
    ok: true,
    ctx: {
      adminId: adminUser.id,
      adminJurisdiction: isGlobal ? [] : adminJurisdiction,
      effectiveCities,
      isGlobal,
      adminTier,
      adminScopeRegion: isGlobal ? null : (adminUser.adminScopeRegion ?? null),
      supervisorId: isGlobal ? null : (adminUser.supervisorId ?? null),
    },
  };
}

export function resolveCitiesForScope(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): string[] {
  if (ctx.isGlobal) return [];
  if (ctx.adminTier === 'REGION') {
    if (scopeMode === 'direct') {
      return ctx.adminJurisdiction || [];
    }
    return ctx.effectiveCities && ctx.effectiveCities.length > 0
      ? ctx.effectiveCities
      : ctx.adminJurisdiction || [];
  }
  return ctx.adminJurisdiction || [];
}

/**
 * Strict area-independent city access check:
 * - GLOBAL Super Admin: true (read oversight across all cities)
 * - REGION / CITY Admin: true ONLY if `city` matches an allowed city in their scope
 *   (no uncovered-region fallback — each area is completely independent).
 */
export function canAdminAccessCity(
  ctx: AdminContext,
  city: string | null | undefined,
  scopeMode: AdminScopeMode = 'region'
): boolean {
  if (ctx.isGlobal) return true;
  if (!city || !city.trim()) return false;
  const allowedCities = resolveCitiesForScope(ctx, scopeMode);
  if (allowedCities.length === 0) return false;
  return allowedCities.some((allowed) => areCitiesMatching(allowed, city));
}

export function buildScopedRestaurantWhere(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): Prisma.RestaurantWhereInput {
  if (ctx.isGlobal) return {};
  const cities = expandCityMatchers(resolveCitiesForScope(ctx, scopeMode));
  if (cities.length === 0) {
    return { id: '__no_assigned_cities__' };
  }
  return {
    OR: cities.map((city) => ({
      city: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

export function buildScopedOrderWhere(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): Prisma.OrderWhereInput {
  if (ctx.isGlobal) return {};
  return {
    restaurant: buildScopedRestaurantWhere(ctx, scopeMode),
  };
}

export function buildScopedModRequestWhere(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): Prisma.ModificationRequestWhereInput {
  if (ctx.isGlobal) return {};
  const cities = expandCityMatchers(resolveCitiesForScope(ctx, scopeMode));
  if (cities.length === 0) {
    return { id: '__no_assigned_cities__' };
  }
  return {
    OR: cities.map((city) => ({
      targetCity: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

export function buildScopedCustomerTicketWhere(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): Prisma.SupportTicketWhereInput {
  if (ctx.isGlobal) {
    return { channel: 'CUSTOMER_SUPPORT' };
  }
  const cities = expandCityMatchers(resolveCitiesForScope(ctx, scopeMode));
  if (cities.length === 0) {
    return { id: '__no_assigned_cities__', channel: 'CUSTOMER_SUPPORT' };
  }
  return {
    channel: 'CUSTOMER_SUPPORT',
    OR: cities.map((city) => ({
      region: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

/** Backwards-compatible alias for buildScopedCustomerTicketWhere */
export const buildScopedTicketWhere = buildScopedCustomerTicketWhere;

/**
 * Strict area-independent User scoping for Regional/City admins:
 * - GLOBAL Super Admin: all platform users (view-only oversight)
 * - REGION / CITY Admin: strictly non-ADMIN users linked to an allowed city via
 *   active address, owned restaurant, courier operating city, customer order, or courier delivery.
 */
export function buildScopedUserWhere(
  ctx: AdminContext,
  scopeMode: AdminScopeMode = 'region'
): Prisma.UserWhereInput {
  if (ctx.isGlobal) return {};
  const cities = expandCityMatchers(resolveCitiesForScope(ctx, scopeMode));
  if (cities.length === 0) {
    return { id: '__no_assigned_cities__' };
  }
  const cityOr = cities.map((city) => ({
    city: { equals: city, mode: 'insensitive' as const },
  }));
  return {
    role: { not: 'ADMIN' },
    OR: [
      { addresses: { some: { isActive: true, OR: cityOr } } },
      { ownedRestaurants: { some: { OR: cityOr } } },
      { courierProfile: { is: { OR: cityOr } } },
      { orders: { some: { restaurant: { OR: cityOr } } } },
      { courierDeliveries: { some: { restaurant: { OR: cityOr } } } },
    ],
  };
}

/**
 * Checks whether a target non-admin user belongs to the calling admin's geographic scope.
 */
export async function isUserInAdminScope(
  ctx: AdminContext,
  userId: string,
  scopeMode: AdminScopeMode = 'region'
): Promise<boolean> {
  if (ctx.isGlobal) return true;
  const scoped = buildScopedUserWhere(ctx, scopeMode);
  const found = await prisma.user.findFirst({
    where: {
      AND: [{ id: userId }, scoped],
    },
    select: { id: true },
  });
  return Boolean(found);
}

/**
 * Strict cross-tier guard for non-admin partner, courier, and customer routes
 * whenever an ADMIN caller attempts to mutate a resource:
 * - Verifies active DB ADMIN role via requireAdmin()
 * - Strictly blocks GLOBAL Super Admins (403) via requireOperationalAdmin()
 * - Strictly enforces city/regional jurisdiction via canAdminAccessCity()
 */
export async function requireScopedOperationalAdminForCity(
  city: string | null | undefined,
  actionLabel = 'perform this operational action'
): Promise<AdminAuthResult> {
  const authRes = await requireAdmin();
  if (!authRes.ok) {
    return authRes;
  }
  const opGuard = requireOperationalAdmin(authRes.ctx);
  if (!opGuard.ok) {
    return opGuard;
  }
  if (!canAdminAccessCity(authRes.ctx, city)) {
    return {
      ok: false,
      status: 403,
      error: `Forbidden — ${city || 'this location'} is outside your administrative jurisdiction to ${actionLabel}.`,
    };
  }
  return authRes;
}
