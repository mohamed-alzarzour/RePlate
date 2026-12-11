import 'server-only';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';
import { WORLD_CITY_REGIONS } from '@/lib/world-cities';
import {
  findWorldCountry,
  getDefaultTimezoneForRegion,
  inferCountryForCity,
} from '@/lib/world-countries';
import {
  DEFAULT_REGIONAL_PRICING_CONFIG,
  parseDeliveryPricingTiers,
  type DeliveryPricingConfig,
  type OutOfRangePolicy,
} from '@/lib/delivery-pricing';

/**
 * Determine the region/country label for a restaurant city so it matches Regional Admin rules.
 */
export function inferRegionForRestaurant(
  city?: string | null,
  country?: string | null
): string {
  const cleanCountry = (country || '').trim();
  const cleanCity = (city || '').trim();

  if (cleanCountry) {
    const knownCountry = findWorldCountry(cleanCountry);
    if (knownCountry) return knownCountry.name;
    return cleanCountry;
  }

  if (cleanCity) {
    const inferredCountry = inferCountryForCity(cleanCity);
    if (inferredCountry) return inferredCountry;
    for (const preset of WORLD_CITY_REGIONS) {
      if (preset.cities.some((c) => areCitiesMatching(c, cleanCity))) {
        return preset.label;
      }
    }
  }
  return 'Global';
}

interface RawPricingRow {
  id: string;
  region: string;
  city: string;
  currencyCode: string;
  currencySymbol: string;
  timezone?: string | null;
  serviceFeeRate?: number | null;
  taxRate?: number | null;
  minOrderFloor?: number | null;
  tiers: unknown;
  maxDistanceKm: number;
  outOfRangePolicy: string;
  overflowFee: number;
  isActive: boolean;
}

function hydrateDbRule(row: RawPricingRow): DeliveryPricingConfig {
  const resolvedTz =
    row.timezone && row.timezone.trim().length > 0
      ? row.timezone.trim()
      : getDefaultTimezoneForRegion(row.region, row.city);
  return {
    id: row.id,
    region: row.region,
    city: row.city,
    currencyCode: row.currencyCode || 'TRY',
    currencySymbol: row.currencySymbol || '₺',
    timezone: resolvedTz,
    serviceFeeRate:
      typeof row.serviceFeeRate === 'number' &&
      Number.isFinite(row.serviceFeeRate) &&
      row.serviceFeeRate >= 0
        ? row.serviceFeeRate
        : 0.05,
    taxRate:
      typeof row.taxRate === 'number' && Number.isFinite(row.taxRate) && row.taxRate >= 0
        ? row.taxRate
        : 0.08,
    minOrderFloor:
      typeof row.minOrderFloor === 'number' &&
      Number.isFinite(row.minOrderFloor) &&
      row.minOrderFloor >= 0
        ? row.minOrderFloor
        : 0,
    tiers: parseDeliveryPricingTiers(row.tiers),
    maxDistanceKm: row.maxDistanceKm > 0 ? row.maxDistanceKm : 20,
    outOfRangePolicy: (row.outOfRangePolicy === 'BLOCK' ? 'BLOCK' : 'SURCHARGE') as OutOfRangePolicy,
    overflowFee: Number.isFinite(row.overflowFee) && row.overflowFee >= 0 ? row.overflowFee : 80,
    isActive: row.isActive,
  };
}

/**
 * Resolve the effective distance pricing & commercial rule for a restaurant:
 * 1. Active City Override matching `city`
 * 2. Active Region Default matching `country`, inferred country, or macro-region
 * 3. Platform default (`DEFAULT_REGIONAL_PRICING_CONFIG` with region-appropriate default timezone)
 */
export async function getEffectivePricingRuleForRestaurant(params: {
  city?: string | null;
  country?: string | null;
}): Promise<DeliveryPricingConfig> {
  const inferredRegion = inferRegionForRestaurant(params.city, params.country);
  const countryProfile =
    findWorldCountry(params.country) || findWorldCountry(inferredRegion);
  const countryKey = normalizeCityName(params.country);
  const regionKey = normalizeCityName(inferredRegion);
  const macroRegionKey = normalizeCityName(countryProfile?.regionLabel);
  const defaultTz = getDefaultTimezoneForRegion(inferredRegion, params.city);

  const fallbackConfig: DeliveryPricingConfig = {
    ...DEFAULT_REGIONAL_PRICING_CONFIG,
    region: inferredRegion,
    timezone: defaultTz,
  };

  // Gracefully support unit tests with partial Prisma mocks
  const model = (prisma as unknown as {
    deliveryPricingRule?: {
      findMany?: (args: { where: { isActive: boolean } }) => Promise<RawPricingRow[]>;
    };
  }).deliveryPricingRule;

  if (!model || typeof model.findMany !== 'function') {
    return fallbackConfig;
  }

  const activeRules = await model.findMany({ where: { isActive: true } });
  if (!Array.isArray(activeRules) || activeRules.length === 0) {
    return fallbackConfig;
  }

  // 1. Check city-specific override first
  if (params.city) {
    const cityOverride = activeRules.find(
      (r) => r.city.trim().length > 0 && areCitiesMatching(r.city, params.city!)
    );
    if (cityOverride) {
      return hydrateDbRule(cityOverride);
    }
  }

  // 2. Check exact country/region default rule first, then macro-region fallback
  const regionDefault =
    activeRules.find(
      (r) =>
        r.city.trim().length === 0 &&
        (normalizeCityName(r.region) === regionKey ||
          (countryKey.length > 0 && normalizeCityName(r.region) === countryKey))
    ) ??
    (macroRegionKey
      ? activeRules.find(
          (r) => r.city.trim().length === 0 && normalizeCityName(r.region) === macroRegionKey
        )
      : undefined);

  if (regionDefault) {
    return hydrateDbRule(regionDefault);
  }

  // 3. Fallback default
  return fallbackConfig;
}
