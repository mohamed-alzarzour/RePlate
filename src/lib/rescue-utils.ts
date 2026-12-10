// Pure Nightly Food Rescue time-window (per-IANA timezone), pickup PIN & sustainability helpers
import { getZonedDateParts, zonedWallTimeToUtc } from '@/lib/search-params';

export interface RescueWindowResult {
  isActive: boolean;
  localHour: number;
  timezone: string;
  isDailyResetHour: boolean;
  windowStart: Date;
  windowEnd: Date;
}

export interface IstanbulRescueWindow extends RescueWindowResult {
  istanbulHour: number;
}

export interface RescueImpactClaimInput {
  quantity: number;
  originalPrice: number;
  rescuePrice: number;
  estimatedWasteSaved?: number | null;
  estimatedCO2Saved?: number | null;
}

export interface RescueImpactStats {
  mealsRescued: number;
  kgFoodSaved: number;
  kgCo2Saved: number;
  trySaved: number;
}

const DEFAULT_FOOD_KG_PER_PORTION = 0.5;
const DEFAULT_CO2_KG_PER_PORTION = 1.4;

/**
 * Evaluates the nightly 21:00–02:00 rescue window in any IANA timezone (DST-aware).
 */
export function getRescueWindowForTimezone(
  now: Date = new Date(),
  timezone: string = 'Europe/Istanbul'
): RescueWindowResult {
  const { year, month, day, hour } = getZonedDateParts(now, timezone);
  const isActive = hour >= 21 || hour < 2;
  const isDailyResetHour = hour === 4;

  let windowStart: Date;
  let windowEnd: Date;

  if (hour >= 21) {
    // 21:00 today -> 02:00 tomorrow (local time)
    windowStart = zonedWallTimeToUtc(year, month, day, 21, 0, timezone);
    windowEnd = zonedWallTimeToUtc(year, month, day + 1, 2, 0, timezone);
  } else if (hour < 2) {
    // 21:00 yesterday -> 02:00 today (local time)
    windowStart = zonedWallTimeToUtc(year, month, day - 1, 21, 0, timezone);
    windowEnd = zonedWallTimeToUtc(year, month, day, 2, 0, timezone);
  } else {
    // Next nightly window: 21:00 today -> 02:00 tomorrow (local time)
    windowStart = zonedWallTimeToUtc(year, month, day, 21, 0, timezone);
    windowEnd = zonedWallTimeToUtc(year, month, day + 1, 2, 0, timezone);
  }

  return {
    isActive,
    localHour: hour,
    timezone,
    isDailyResetHour,
    windowStart,
    windowEnd,
  };
}

/**
 * Evaluates the nightly 21:00–02:00 rescue window in Europe/Istanbul (backward-compatible helper).
 */
export function getIstanbulRescueWindow(now: Date = new Date()): IstanbulRescueWindow {
  const res = getRescueWindowForTimezone(now, 'Europe/Istanbul');
  return {
    ...res,
    istanbulHour: res.localHour,
  };
}

/**
 * Computes aggregated environmental & financial savings from Nightly Rescue claims.
 */
export function computeRescueImpact(claims: RescueImpactClaimInput[]): RescueImpactStats {
  let mealsRescued = 0;
  let kgFoodSaved = 0;
  let kgCo2Saved = 0;
  let trySaved = 0;

  for (const claim of claims) {
    const qty = Math.max(0, claim.quantity || 0);
    mealsRescued += qty;
    kgFoodSaved += qty * (claim.estimatedWasteSaved ?? DEFAULT_FOOD_KG_PER_PORTION);
    kgCo2Saved += qty * (claim.estimatedCO2Saved ?? DEFAULT_CO2_KG_PER_PORTION);
    trySaved += qty * Math.max(0, (claim.originalPrice || 0) - (claim.rescuePrice || 0));
  }

  return {
    mealsRescued,
    kgFoodSaved: Math.round(kgFoodSaved * 10) / 10,
    kgCo2Saved: Math.round(kgCo2Saved * 10) / 10,
    trySaved: Math.round(trySaved * 100) / 100,
  };
}

/**
 * Normalizes a customer pickup PIN (`482910` or `RP-482910`) to canonical `RP-XXXXXX`.
 * Returns null if the code does not contain exactly 6 digits.
 */
export function normalizePickupCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/^RP-?/, '');
  if (!/^\d{6}$/.test(cleaned)) {
    return null;
  }
  return `RP-${cleaned}`;
}
