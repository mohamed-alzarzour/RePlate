import type { Prisma } from '@prisma/client';

/**
 * Global admins have an empty jurisdiction list (access to all cities/regions).
 */
export function isGlobalAdmin(jurisdictions: string[] | null | undefined): boolean {
  return !jurisdictions || jurisdictions.length === 0;
}

/**
 * Check whether an admin with the given jurisdictions can operate on a specific city/region.
 */
export function canAccessRegion(
  jurisdictions: string[] | null | undefined,
  city: string | null | undefined
): boolean {
  if (isGlobalAdmin(jurisdictions)) return true;
  if (!city) return false;
  const normalized = city.trim().toLocaleLowerCase('tr-TR');
  return jurisdictions!.some((j) => j.trim().toLocaleLowerCase('tr-TR') === normalized);
}

/**
 * Prisma `where` clause restricting Restaurant rows to an admin's jurisdiction.
 */
export function buildRestaurantJurisdictionWhere(
  jurisdictions: string[] | null | undefined
): Prisma.RestaurantWhereInput {
  if (isGlobalAdmin(jurisdictions)) return {};
  return {
    OR: jurisdictions!.map((city) => ({
      city: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

/**
 * Prisma `where` clause restricting Order rows to restaurants in an admin's jurisdiction.
 */
export function buildOrderJurisdictionWhere(
  jurisdictions: string[] | null | undefined
): Prisma.OrderWhereInput {
  if (isGlobalAdmin(jurisdictions)) return {};
  return {
    restaurant: buildRestaurantJurisdictionWhere(jurisdictions),
  };
}

/**
 * Prisma `where` clause restricting ModificationRequest rows to an admin's jurisdiction.
 */
export function buildModRequestJurisdictionWhere(
  jurisdictions: string[] | null | undefined
): Prisma.ModificationRequestWhereInput {
  if (isGlobalAdmin(jurisdictions)) return {};
  return {
    OR: jurisdictions!.map((city) => ({
      targetCity: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

/**
 * Prisma `where` clause restricting SupportTicket rows to an admin's jurisdiction.
 */
export function buildSupportTicketJurisdictionWhere(
  jurisdictions: string[] | null | undefined
): Prisma.SupportTicketWhereInput {
  if (isGlobalAdmin(jurisdictions)) return {};
  return {
    OR: jurisdictions!.map((city) => ({
      region: { equals: city, mode: 'insensitive' as const },
    })),
  };
}

/**
 * Safely combine multiple Prisma `where` clauses via `AND` so nested `OR` keys
 * are never overwritten by object spreading.
 */
export function andWhere<T extends Record<string, unknown>>(
  ...clauses: Array<T | null | undefined>
): { AND: T[] } | Record<string, never> {
  const nonEmpty = clauses.filter(
    (c): c is T => Boolean(c) && Object.keys(c as object).length > 0
  );
  if (nonEmpty.length === 0) return {};
  return { AND: nonEmpty };
}
