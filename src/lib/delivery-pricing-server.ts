import 'server-only';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';
import { WORLD_CITY_REGIONS } from '@/lib/world-cities';
import {
  DEFAULT_TURKEY_PRICING_CONFIG,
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

  if (cleanCity) {
    for (const preset of WORLD_CITY_REGIONS) {
      if (preset.cities.some((c) => areCitiesMatching(c, cleanCity))) {
        return preset.label;
      }
    }
  }
  return cleanCountry || 'Turkey';
}

function hydrateDbRule(row: {
  id: string;
  region: string;
  city: string;
  currencyCode: string;
  currencySymbol: string;
  tiers: unknown;
  maxDistanceKm: number;
  outOfRangePolicy: string;
  overflowFee: number;
  isActive: boolean;
}): DeliveryPricingConfig {
  return {
    id: row.id,
    region: row.region,
    city: row.city,
    currencyCode: row.currencyCode || 'TRY',
    currencySymbol: row.currencySymbol || '₺',
    tiers: parseDeliveryPricingTiers(row.tiers),
    maxDistanceKm: row.maxDistanceKm > 0 ? row.maxDistanceKm : 20,
    outOfRangePolicy: (row.outOfRangePolicy === 'BLOCK' ? 'BLOCK' : 'SURCHARGE') as OutOfRangePolicy,
    overflowFee: Number.isFinite(row.overflowFee) && row.overflowFee >= 0 ? row.overflowFee : 80,
    isActive: row.isActive,
  };
}

/**
 * Resolve the effective distance pricing rule for a restaurant:
 * 1. Active City Override matching `city`
 * 2. Active Region Default matching inferred region or `country`
 * 3. Platform default (`DEFAULT_TURKEY_PRICING_CONFIG`)
 */
export async function getEffectivePricingRuleForRestaurant(params: {
  city?: string | null;
  country?: string | null;
}): Promise<DeliveryPricingConfig> {
  const inferredRegion = inferRegionForRestaurant(params.city, params.country);
  const countryKey = normalizeCityName(params.country);
  const regionKey = normalizeCityName(inferredRegion);

  // Gracefully support unit tests with partial Prisma mocks
  const model = (prisma as unknown as {
    deliveryPricingRule?: {
      findMany?: (args: { where: { isActive: boolean } }) => Promise<
        Array<{
          id: string;
          region: string;
          city: string;
          currencyCode: string;
          currencySymbol: string;
          tiers: unknown;
          maxDistanceKm: number;
          outOfRangePolicy: string;
          overflowFee: number;
          isActive: boolean;
        }>
      >;
    };
  }).deliveryPricingRule;

  if (!model || typeof model.findMany !== 'function') {
    return { ...DEFAULT_TURKEY_PRICING_CONFIG, region: inferredRegion };
  }

  const activeRules = await model.findMany({ where: { isActive: true } });
  if (!Array.isArray(activeRules) || activeRules.length === 0) {
    return { ...DEFAULT_TURKEY_PRICING_CONFIG, region: inferredRegion };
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

  // 2. Check region-level default rule
  const regionDefault = activeRules.find(
    (r) =>
      r.city.trim().length === 0 &&
      (normalizeCityName(r.region) === regionKey ||
        (countryKey.length > 0 && normalizeCityName(r.region) === countryKey))
  );
  if (regionDefault) {
    return hydrateDbRule(regionDefault);
  }

  // 3. Fallback default
  return { ...DEFAULT_TURKEY_PRICING_CONFIG, region: inferredRegion };
}
