// Pure Nightly Food Rescue time-window (Europe/Istanbul), pickup PIN & sustainability helpers

export interface IstanbulRescueWindow {
  isActive: boolean;
  istanbulHour: number;
  isDailyResetHour: boolean;
  windowStart: Date;
  windowEnd: Date;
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
const ISTANBUL_OFFSET_MS = 3 * 60 * 60 * 1000; // Turkey observes UTC+3 year-round since 2016

function getIstanbulDateParts(now: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
} {
  const shifted = new Date(now.getTime() + ISTANBUL_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  };
}

function makeIstanbulTimestamp(year: number, month: number, day: number, hour: number, minute = 0): Date {
  const utcMs = Date.UTC(year, month, day, hour, minute, 0, 0) - ISTANBUL_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Evaluates the nightly 21:00–02:00 rescue window strictly in Europe/Istanbul (UTC+3).
 */
export function getIstanbulRescueWindow(now: Date = new Date()): IstanbulRescueWindow {
  const { year, month, day, hour } = getIstanbulDateParts(now);
  const isActive = hour >= 21 || hour < 2;
  const isDailyResetHour = hour === 4;

  let windowStart: Date;
  let windowEnd: Date;

  if (hour >= 21) {
    // 21:00 today -> 02:00 tomorrow (Istanbul)
    windowStart = makeIstanbulTimestamp(year, month, day, 21, 0);
    windowEnd = makeIstanbulTimestamp(year, month, day + 1, 2, 0);
  } else if (hour < 2) {
    // 21:00 yesterday -> 02:00 today (Istanbul)
    windowStart = makeIstanbulTimestamp(year, month, day - 1, 21, 0);
    windowEnd = makeIstanbulTimestamp(year, month, day, 2, 0);
  } else {
    // Next nightly window: 21:00 today -> 02:00 tomorrow (Istanbul)
    windowStart = makeIstanbulTimestamp(year, month, day, 21, 0);
    windowEnd = makeIstanbulTimestamp(year, month, day + 1, 2, 0);
  }

  return {
    isActive,
    istanbulHour: hour,
    isDailyResetHour,
    windowStart,
    windowEnd,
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
