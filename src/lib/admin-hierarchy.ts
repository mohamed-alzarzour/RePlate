import { isGlobalAdmin } from '@/lib/admin-jurisdiction';
import { WORLD_CITY_REGIONS } from '@/lib/world-cities';
import { getCountryPresetCities } from '@/lib/world-countries';
import { normalizeCityName } from '@/lib/city-match';

export type AdminTier = 'GLOBAL' | 'REGION' | 'CITY';
export type AdminScopeMode = 'region' | 'direct';

export const MAX_CITY_ADMIN_CITIES = 3;

export interface AdminHierarchyNode {
  id: string;
  name: string;
  surname?: string | null;
  email: string;
  employeeNumber?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  adminTier?: string | null;
  adminScopeRegion?: string | null;
  supervisorId?: string | null;
  adminJurisdiction?: string[] | null;
  isActive?: boolean;
}

function norm(value: string | null | undefined): string {
  return normalizeCityName(value);
}

function dedupeCities(cities: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of cities) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const key = normalizeCityName(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

/**
 * Determine effective pyramid tier for an admin account:
 * - REGION: Normal Admin with Country / Region supervision access (even if 0 direct cities are assigned)
 * - CITY:   Normal Admin with City-only access (base of pyramid, 1-3 cities)
 * - GLOBAL: Super Admin (top of pyramid; explicit GLOBAL or legacy empty jurisdiction with no tier)
 */
export function resolveAdminTier(node: {
  adminTier?: string | null;
  adminJurisdiction?: string[] | null;
  adminScopeRegion?: string | null;
  isGlobal?: boolean;
}): AdminTier {
  if (node.adminTier === 'REGION') {
    return 'REGION';
  }
  if (node.adminTier === 'CITY') {
    return 'CITY';
  }
  if (node.isGlobal || node.adminTier === 'GLOBAL' || isGlobalAdmin(node.adminJurisdiction)) {
    return 'GLOBAL';
  }
  return 'CITY';
}

/**
 * Returns preset cities (canonical casing) belonging to a named country or world region
 * (e.g. "Turkey", "Germany", "Tunisia", "Europe").
 */
export function getPresetCitiesForRegion(regionName: string | null | undefined): string[] {
  const target = norm(regionName);
  if (!target) return [];
  const match = WORLD_CITY_REGIONS.find(
    (r) => norm(r.label) === target || norm(r.id) === target
  );
  if (match) return [...match.cities];
  return getCountryPresetCities(regionName);
}

function getCitiesSetForPresetRegion(regionName: string | null | undefined): Set<string> {
  return new Set(getPresetCitiesForRegion(regionName).map((c) => norm(c)));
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
  const presetRegionCities = getCitiesSetForPresetRegion(regionAdmin.adminScopeRegion);

  return subCities.every((city) => mgrCities.has(city) || presetRegionCities.has(city));
}

/**
 * Compute effective cities an admin is responsible for:
 * - GLOBAL: [] (global oversight across all platform cities; never tied to specific cities)
 * - CITY:   strictly their directly assigned cities (1-3)
 * - REGION:
 *   - scopeMode === 'direct': only their directly assigned cities (`adminJurisdiction`)
 *   - scopeMode === 'region' (default): union of direct cities, preset cities in `adminScopeRegion`,
 *     and all cities of subordinate CITY admins
 */
export function getEffectiveAdminCities(
  admin: AdminHierarchyNode,
  allAdmins: AdminHierarchyNode[],
  scopeMode: AdminScopeMode = 'region'
): string[] {
  const tier = resolveAdminTier(admin);
  if (tier === 'GLOBAL') {
    return [];
  }
  const directCities = dedupeCities(admin.adminJurisdiction || []);
  if (tier === 'CITY' || scopeMode === 'direct') {
    return directCities;
  }

  const presetCities = getPresetCitiesForRegion(admin.adminScopeRegion);
  const subordinateCities: string[] = [];
  for (const candidate of allAdmins) {
    if (isSubordinateCityAdmin(admin, candidate)) {
      subordinateCities.push(...(candidate.adminJurisdiction || []));
    }
  }

  return dedupeCities([...directCities, ...presetCities, ...subordinateCities]);
}

/**
 * Compute which admins an admin can explicitly address for direct ADMIN_INTERNAL tickets (bidirectional pyramid):
 * - GLOBAL Super Admin: any active Regional Admin, any active City Admin, or another active Super Admin
 * - REGION Admin:       active Super Admins (upward) AND subordinate active City Admins in their region (downward)
 * - CITY Admin:         supervising Regional Admins AND active Super Admins (upward)
 */
export function getEligibleSupportRecipients<T extends AdminHierarchyNode>(
  caller: AdminHierarchyNode,
  allAdmins: T[]
): {
  regionalAdmins: Array<T & { isDirectSupervisor: boolean }>;
  superAdmins: T[];
  cityAdmins: T[];
} {
  const callerTier = resolveAdminTier(caller);
  const activeOthers = allAdmins.filter(
    (a) => a.id !== caller.id && a.isActive !== false
  );

  const superAdmins = activeOthers
    .filter((a) => resolveAdminTier(a) === 'GLOBAL')
    .sort((a, b) => a.name.localeCompare(b.name));

  if (callerTier === 'GLOBAL') {
    const regionalAdmins = activeOthers
      .filter((a) => resolveAdminTier(a) === 'REGION')
      .map((reg) => ({ ...reg, isDirectSupervisor: false }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const cityAdmins = activeOthers
      .filter((a) => resolveAdminTier(a) === 'CITY')
      .sort((a, b) => a.name.localeCompare(b.name));
    return { regionalAdmins, superAdmins, cityAdmins };
  }

  if (callerTier === 'REGION') {
    const cityAdmins = activeOthers
      .filter((a) => isSubordinateCityAdmin(caller, a))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { regionalAdmins: [], superAdmins, cityAdmins };
  }

  // CITY caller: find Regional Admins overseeing this city admin + Super Admins
  const allRegionAdmins = activeOthers.filter((a) => resolveAdminTier(a) === 'REGION');
  const matchingRegionAdmins = allRegionAdmins.filter(
    (reg) => caller.supervisorId === reg.id || isSubordinateCityAdmin(reg, caller)
  );

  // If no Regional Admin matches geographically yet, fall back to all active Regional Admins
  const pool = matchingRegionAdmins.length > 0 ? matchingRegionAdmins : allRegionAdmins;

  const regionalAdmins = pool
    .map((reg) => ({
      ...reg,
      isDirectSupervisor: caller.supervisorId === reg.id,
    }))
    .sort((a, b) => {
      if (a.isDirectSupervisor && !b.isDirectSupervisor) return -1;
      if (!a.isDirectSupervisor && b.isDirectSupervisor) return 1;
      return a.name.localeCompare(b.name);
    });

  return { regionalAdmins, superAdmins, cityAdmins: [] };
}

/**
 * Returns true iff `caller` is permitted to open a direct ADMIN_INTERNAL ticket addressed to `target`.
 */
export function canAdminTargetRecipient(
  caller: AdminHierarchyNode,
  target: AdminHierarchyNode,
  allAdmins: AdminHierarchyNode[]
): boolean {
  if (!target || target.id === caller.id || target.isActive === false) return false;
  const { regionalAdmins, superAdmins, cityAdmins } = getEligibleSupportRecipients(caller, allAdmins);
  return (
    regionalAdmins.some((r) => r.id === target.id) ||
    superAdmins.some((s) => s.id === target.id) ||
    cityAdmins.some((c) => c.id === target.id)
  );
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
