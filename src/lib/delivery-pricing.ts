// Pure Distance-Based Regional Delivery Pricing Engine (Client & Server Safe)

export interface DeliveryPricingTier {
  maxKm: number;
  fee: number;
  label: string;
}

export type OutOfRangePolicy = 'SURCHARGE' | 'BLOCK';

export interface DeliveryPricingConfig {
  id?: string;
  region: string;
  city: string; // "" = region default, non-empty = city-level override
  currencyCode: string;
  currencySymbol: string;
  timezone?: string;
  serviceFeeRate?: number;
  taxRate?: number;
  minOrderFloor?: number;
  tiers: DeliveryPricingTier[];
  maxDistanceKm: number;
  outOfRangePolicy: OutOfRangePolicy;
  overflowFee: number;
  isActive: boolean;
}

export interface CurrencyPreset {
  code: string;
  symbol: string;
  name: string;
}

export const CURRENCY_PRESETS: CurrencyPreset[] = [
  { code: 'TRY', symbol: '₺', name: 'Turkish Lira (TRY)' },
  { code: 'EUR', symbol: '€', name: 'Euro (EUR)' },
  { code: 'USD', symbol: '$', name: 'US Dollar (USD)' },
  { code: 'GBP', symbol: '£', name: 'British Pound (GBP)' },
  { code: 'TND', symbol: 'TND', name: 'Tunisian Dinar (TND)' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham (AED)' },
  { code: 'SAR', symbol: 'SAR', name: 'Saudi Riyal (SAR)' },
];

export const DEFAULT_REGIONAL_PRICING_CONFIG: DeliveryPricingConfig = {
  region: 'Default Region',
  city: '',
  currencyCode: 'TRY',
  currencySymbol: '₺',
  timezone: 'UTC',
  serviceFeeRate: 0.05,
  taxRate: 0.08,
  minOrderFloor: 0,
  tiers: [
    { maxKm: 3, fee: 20, label: 'Zone 1 (Nearest)' },
    { maxKm: 7, fee: 40, label: 'Zone 2 (Mid-Range)' },
    { maxKm: 15, fee: 60, label: 'Zone 3 (Extended)' },
  ],
  maxDistanceKm: 20,
  outOfRangePolicy: 'SURCHARGE',
  overflowFee: 80,
  isActive: true,
};

/** Backwards-compatible alias for legacy imports/tests. */
export const DEFAULT_TURKEY_PRICING_CONFIG: DeliveryPricingConfig = {
  ...DEFAULT_REGIONAL_PRICING_CONFIG,
  region: 'Turkey',
  timezone: 'Europe/Istanbul',
};

/**
 * Great-circle Haversine distance between two WGS-84 GPS coordinates in kilometers (2 decimal places).
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const EARTH_RADIUS_KM = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function hasValidGpsCoords(
  lat: number | null | undefined,
  lng: number | null | undefined
): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function parseDeliveryPricingTiers(raw: unknown): DeliveryPricingTier[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_TURKEY_PRICING_CONFIG.tiers];
  }
  const cleaned: DeliveryPricingTier[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const maxKm = Number(obj.maxKm);
    const fee = Number(obj.fee);
    const label = typeof obj.label === 'string' ? obj.label.trim() : '';
    if (Number.isFinite(maxKm) && maxKm > 0 && Number.isFinite(fee) && fee >= 0) {
      cleaned.push({
        maxKm: Math.round(maxKm * 100) / 100,
        fee: Math.round(fee * 100) / 100,
        label: label || `Up to ${maxKm} km`,
      });
    }
  }
  if (cleaned.length === 0) {
    return [...DEFAULT_TURKEY_PRICING_CONFIG.tiers];
  }
  return cleaned.sort((a, b) => a.maxKm - b.maxKm);
}

export function validateDeliveryPricingTiers(
  tiers: DeliveryPricingTier[]
): { ok: true; tiers: DeliveryPricingTier[] } | { ok: false; error: string } {
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return { ok: false, error: 'At least one distance tier is required.' };
  }
  if (tiers.length > 6) {
    return { ok: false, error: 'At most 6 distance tiers are supported.' };
  }

  let prevMaxKm = 0;
  const normalized: DeliveryPricingTier[] = [];

  for (let i = 0; i < tiers.length; i += 1) {
    const t = tiers[i];
    if (!Number.isFinite(t.maxKm) || t.maxKm <= 0) {
      return { ok: false, error: `Tier ${i + 1}: max distance (km) must be greater than 0.` };
    }
    if (t.maxKm <= prevMaxKm) {
      return {
        ok: false,
        error: `Tier ${i + 1}: max distance (${t.maxKm} km) must be strictly greater than previous tier (${prevMaxKm} km).`,
      };
    }
    if (!Number.isFinite(t.fee) || t.fee < 0) {
      return { ok: false, error: `Tier ${i + 1}: fee must be 0 or greater.` };
    }
    const label = (t.label || '').trim() || `Up to ${t.maxKm} km`;
    normalized.push({
      maxKm: Math.round(t.maxKm * 100) / 100,
      fee: Math.round(t.fee * 100) / 100,
      label,
    });
    prevMaxKm = t.maxKm;
  }

  return { ok: true, tiers: normalized };
}

export function formatCurrencyAmount(amount: number, currencySymbol: string = '₺'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sym = (currencySymbol || '₺').trim();
  if (sym.length <= 1) {
    return `${sym}${safe.toFixed(2)}`;
  }
  return `${safe.toFixed(2)} ${sym}`;
}

export interface DeliveryFeeResolution {
  fee: number;
  distanceKm: number | null;
  tierLabel: string;
  currencyCode: string;
  currencySymbol: string;
  outOfRange: boolean;
  source: 'pickup' | 'distance_tier' | 'overflow_surcharge' | 'out_of_range_blocked' | 'fallback';
}

export function resolveDeliveryFeeForDistance(params: {
  distanceKm: number | null | undefined;
  rule: DeliveryPricingConfig;
  deliveryType: 'DELIVERY' | 'PICKUP';
  fallbackFee?: number;
}): DeliveryFeeResolution {
  const { distanceKm, rule, deliveryType, fallbackFee } = params;

  if (deliveryType === 'PICKUP') {
    return {
      fee: 0,
      distanceKm: null,
      tierLabel: 'Self Pickup',
      currencyCode: rule.currencyCode,
      currencySymbol: rule.currencySymbol,
      outOfRange: false,
      source: 'pickup',
    };
  }

  const sortedTiers = parseDeliveryPricingTiers(rule.tiers);

  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm) || distanceKm < 0) {
    const baseFee =
      typeof fallbackFee === 'number' && Number.isFinite(fallbackFee) && fallbackFee >= 0
        ? fallbackFee
        : sortedTiers[0]?.fee ?? 20;
    return {
      fee: Math.round(baseFee * 100) / 100,
      distanceKm: null,
      tierLabel: 'Standard Delivery',
      currencyCode: rule.currencyCode,
      currencySymbol: rule.currencySymbol,
      outOfRange: false,
      source: 'fallback',
    };
  }

  const roundedDist = Math.round(distanceKm * 100) / 100;

  if (rule.outOfRangePolicy === 'BLOCK' && roundedDist > rule.maxDistanceKm) {
    return {
      fee: Math.round(rule.overflowFee * 100) / 100,
      distanceKm: roundedDist,
      tierLabel: `Outside delivery range (max ${rule.maxDistanceKm} km)`,
      currencyCode: rule.currencyCode,
      currencySymbol: rule.currencySymbol,
      outOfRange: true,
      source: 'out_of_range_blocked',
    };
  }

  for (const tier of sortedTiers) {
    if (roundedDist <= tier.maxKm) {
      return {
        fee: Math.round(tier.fee * 100) / 100,
        distanceKm: roundedDist,
        tierLabel: tier.label,
        currencyCode: rule.currencyCode,
        currencySymbol: rule.currencySymbol,
        outOfRange: false,
        source: 'distance_tier',
      };
    }
  }

  const lastTier = sortedTiers[sortedTiers.length - 1];
  if (rule.outOfRangePolicy === 'BLOCK') {
    return {
      fee: Math.round(rule.overflowFee * 100) / 100,
      distanceKm: roundedDist,
      tierLabel: `Outside delivery range (max ${rule.maxDistanceKm} km)`,
      currencyCode: rule.currencyCode,
      currencySymbol: rule.currencySymbol,
      outOfRange: true,
      source: 'out_of_range_blocked',
    };
  }

  return {
    fee: Math.round(rule.overflowFee * 100) / 100,
    distanceKm: roundedDist,
    tierLabel: `Extended Distance (>${lastTier?.maxKm ?? rule.maxDistanceKm} km)`,
    currencyCode: rule.currencyCode,
    currencySymbol: rule.currencySymbol,
    outOfRange: false,
    source: 'overflow_surcharge',
  };
}
