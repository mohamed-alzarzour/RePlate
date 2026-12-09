import { isGlobalAdmin } from '@/lib/admin-jurisdiction';
import { WORLD_CITY_REGIONS } from '@/lib/world-cities';

export type AdminTier = 'GLOBAL' | 'REGION' | 'CITY';

export interface AdminHierarchyNode {
  id: string;
  name: string;
  email: string;
  employeeNumber?: string | null;
  adminTier?: string | null;
  adminScopeRegion?: string | null;
  supervisorId?: string | null;
  adminJurisdiction?: string[] | null;
}

function norm(value: string | null | undefined): string {
  return (value || '').trim().toLocaleLowerCase('tr-TR');
}

/**
 * Determine effective pyramid tier for an admin account:
 * - GLOBAL: Super Admin (top of pyramid; empty jurisdiction OR adminTier === 'GLOBAL')
 * - REGION: Normal Admin with Country / Region supervision access
 * - CITY:   Normal Admin with City-only access (base of pyramid)
 */
export function resolveAdminTier(node: {
  adminTier?: string | null;
  adminJurisdiction?: string[] | null;
  isGlobal?: boolean;
}): AdminTier {
  if (node.isGlobal || node.adminTier === 'GLOBAL' || isGlobalAdmin(node.adminJurisdiction)) {
    return 'GLOBAL';
  }
  if (node.adminTier === 'REGION') {
    return 'REGION';
  }
  return 'CITY';
}

/**
 * Returns preset cities belonging to a named world region (e.g. "Turkey", "Europe").
 */
function getCitiesForPresetRegion(regionName: string | null | undefined): Set<string> {
  const target = norm(regionName);
  if (!target) return new Set();
  const match = WORLD_CITY_REGIONS.find(
    (r) => norm(r.label) === target || norm(r.id) === target
  );
  if (!match) return new Set();
  return new Set(match.cities.map((c) => norm(c)));
}

/**
 * Checks whether a city-level Normal Admin sits underneath a Region/Country-level Normal Admin
 * in the management pyramid via explicit supervisor link, matching scope region, or city containment.
 */
export function isSubordinateCityAdmin(
  regionAdmin: AdminHierarchyNode,
  candidate: AdminHierarchyNode
): boolean {
  if (candidate.id === regionAdmin.id) return false;
  if (resolveAdminTier(candidate) !== 'CITY') return false;

  // 1. Explicit pyramid supervisor assignment
  if (candidate.supervisorId && candidate.supervisorId === regionAdmin.id) {
    return true;
  }

  // 2. Explicit matching country/region tag (e.g. both tagged "Turkey" or "Germany")
  const mgrRegion = norm(regionAdmin.adminScopeRegion);
  const subRegion = norm(candidate.adminScopeRegion);
  if (mgrRegion && subRegion && mgrRegion === subRegion) {
    return true;
  }

  // 3. Geographic city containment (candidate's cities are all within regionAdmin's cities or preset region)
  const subCities = (candidate.adminJurisdiction || []).map((c) => norm(c)).filter(Boolean);
  if (subCities.length === 0) return false;

  const mgrCities = new Set(
    (regionAdmin.adminJurisdiction || []).map((c) => norm(c)).filter(Boolean)
  );
  const presetRegionCities = getCitiesForPresetRegion(regionAdmin.adminScopeRegion);

  return subCities.every((city) => mgrCities.has(city) || presetRegionCities.has(city));
}

/**
 * Compute which admin IDs' audit logs the caller is authorized to view:
 * - Super Admin (GLOBAL): `null` (unrestricted — can see ALL admins' logs)
 * - Normal Admin with Region/Country Access (REGION): `[caller.id, ...subordinateCityAdminIds]`
 * - Normal Admin with City Access (CITY): `[caller.id]` ONLY
 */
export function getVisibleLogAdminIds(
  caller: AdminHierarchyNode,
  allAdmins: AdminHierarchyNode[]
): string[] | null {
  const tier = resolveAdminTier(caller);
  if (tier === 'GLOBAL') {
    return null; // Unrestricted global visibility
  }
  if (tier === 'REGION') {
    const ids = new Set<string>([caller.id]);
    for (const candidate of allAdmins) {
      if (isSubordinateCityAdmin(caller, candidate)) {
        ids.add(candidate.id);
      }
    }
    return Array.from(ids);
  }
  // Base of pyramid: City-level Normal Admin sees ONLY their own logs
  return [caller.id];
}

/**
 * Check if `caller` is permitted to view audit logs authored by `targetAdminId`.
 */
export function canViewAdminLogs(
  caller: AdminHierarchyNode,
  targetAdminId: string,
  allAdmins: AdminHierarchyNode[]
): boolean {
  const allowedIds = getVisibleLogAdminIds(caller, allAdmins);
  if (allowedIds === null) return true;
  return allowedIds.includes(targetAdminId);
}

/**
 * Return the list of admin profiles visible to `caller` in the Audit Log filter dropdown.
 */
export function getVisibleAdminsForFilter(
  caller: AdminHierarchyNode,
  allAdmins: AdminHierarchyNode[]
): Array<AdminHierarchyNode & { effectiveTier: AdminTier }> {
  const allowedIds = getVisibleLogAdminIds(caller, allAdmins);
  const filtered =
    allowedIds === null
      ? allAdmins
      : allAdmins.filter((a) => allowedIds.includes(a.id));

  const tierRank: Record<AdminTier, number> = { GLOBAL: 0, REGION: 1, CITY: 2 };

  return filtered
    .map((a) => ({ ...a, effectiveTier: resolveAdminTier(a) }))
    .sort((a, b) => {
      if (a.id === caller.id && b.id !== caller.id) return -1;
      if (b.id === caller.id && a.id !== caller.id) return 1;
      const rankDiff = tierRank[a.effectiveTier] - tierRank[b.effectiveTier];
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Human-readable access label keeping roles consistently named "Super Admin" vs "Normal Admin".
 */
export function getAdminAccessLabel(node: {
  adminTier?: string | null;
  adminJurisdiction?: string[] | null;
  adminScopeRegion?: string | null;
}): string {
  const tier = resolveAdminTier(node);
  if (tier === 'GLOBAL') return 'Super Admin (Global)';
  if (tier === 'REGION') {
    return node.adminScopeRegion
      ? `Normal Admin · Region Access (${node.adminScopeRegion})`
      : 'Normal Admin · Region Access';
  }
  return 'Normal Admin · City Access';
}
