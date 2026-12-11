import { CuisineType, DietaryTag, DayOfWeek } from '@prisma/client';
import { z } from 'zod';

const CUISINE_ALIASES: Record<string, CuisineType> = {
  KEBAB: CuisineType.TURKISH,
  DONER: CuisineType.TURKISH,
  SALADS: CuisineType.SALAD,
  BURGER: CuisineType.BURGERS,
  DESSERT: CuisineType.DESSERTS,
  SANDWICH: CuisineType.SANDWICHES,
  SMOOTHIE: CuisineType.SMOOTHIES,
};

const VALID_CUISINES = new Set<string>(Object.values(CuisineType));
const VALID_DIETARY = new Set<string>(Object.values(DietaryTag));

function normalizeEnumToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_')
    .replace(/([a-z])([A-Z])/g, '$1_$2');
}

export function normalizeCuisineType(raw: string | undefined): CuisineType | undefined {
  if (!raw) return undefined;
  const token = normalizeEnumToken(raw);
  if (VALID_CUISINES.has(token)) return token as CuisineType;
  return CUISINE_ALIASES[token];
}

export function normalizeDietaryTag(raw: string | undefined): DietaryTag | undefined {
  if (!raw) return undefined;
  const token = raw
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (VALID_DIETARY.has(token)) return token as DietaryTag;
  return undefined;
}

function emptyToUndefined(val: unknown): unknown {
  if (val === null || val === undefined) return undefined;
  if (typeof val === 'string' && val.trim() === '') return undefined;
  return val;
}

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(emptyToUndefined, z.coerce.number().pipe(schema).optional());

const searchQuerySchema = z.object({
  q: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  minPrice: optionalNumber(z.number().min(0)),
  maxPrice: optionalNumber(z.number().min(0)),
  priceLevel: optionalNumber(z.number().int().min(1).max(4)),
  minRating: optionalNumber(z.number().min(0).max(5)),
  maxDeliveryTime: optionalNumber(z.number().int().min(1).max(240)),
  freeDelivery: z.preprocess(
    (v) => (v === 'true' ? true : v === 'false' ? false : undefined),
    z.boolean().optional()
  ),
  cuisineType: z.preprocess(emptyToUndefined, z.string().max(64).optional()),
  dietary: z.preprocess(emptyToUndefined, z.string().max(64).optional()),
  city: z.preprocess(emptyToUndefined, z.string().trim().max(64).optional()),
  lat: optionalNumber(z.number().min(-90).max(90)),
  lng: optionalNumber(z.number().min(-180).max(180)),
  radiusKm: optionalNumber(z.number().min(0.5).max(100)),
  sortBy: z.preprocess(
    emptyToUndefined,
    z.enum(['rating', 'deliveryTime', 'deliveryFee', 'distance', 'price', 'recommended']).default('recommended')
  ),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .min(1)
      .transform((n) => Math.min(n, 50))
      .default(20)
  ),
});

export interface ParsedSearchQuery {
  q?: string;
  minPrice?: number;
  maxPrice?: number;
  priceLevel?: number;
  minRating?: number;
  maxDeliveryTime?: number;
  freeDelivery?: boolean;
  cuisineType?: CuisineType;
  rawCuisine?: string;
  dietary?: DietaryTag;
  city?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sortBy: 'rating' | 'deliveryTime' | 'deliveryFee' | 'distance' | 'price' | 'recommended';
  page: number;
  limit: number;
}

export function parseSearchQuery(
  searchParams: URLSearchParams
): { success: true; data: ParsedSearchQuery } | { success: false; error: z.ZodError } {
  const rawObj: Record<string, string | null> = {
    q: searchParams.get('q'),
    minPrice: searchParams.get('minPrice'),
    maxPrice: searchParams.get('maxPrice'),
    priceLevel: searchParams.get('priceLevel'),
    minRating: searchParams.get('minRating'),
    maxDeliveryTime: searchParams.get('maxDeliveryTime'),
    freeDelivery: searchParams.get('freeDelivery'),
    cuisineType: searchParams.get('cuisineType') ?? searchParams.get('category'),
    dietary: searchParams.get('dietary'),
    city: searchParams.get('city'),
    lat: searchParams.get('lat'),
    lng: searchParams.get('lng'),
    radiusKm: searchParams.get('radius') ?? searchParams.get('radiusKm'),
    sortBy: searchParams.get('sortBy') ?? searchParams.get('sort'),
    page: searchParams.get('page'),
    limit: searchParams.get('limit'),
  };

  const parsed = searchQuerySchema.safeParse(rawObj);
  if (!parsed.success) {
    return { success: false, error: parsed.error };
  }

  return {
    success: true,
    data: {
      ...parsed.data,
      cuisineType: normalizeCuisineType(parsed.data.cuisineType),
      rawCuisine: parsed.data.cuisineType,
      dietary: normalizeDietaryTag(parsed.data.dietary),
    },
  };
}

/**
 * Calculate great-circle Haversine distance in kilometers.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Map Restaurant.priceRange ("₺", "₺₺", "$$$", etc.) to numeric level 1..4.
 */
export function mapPriceRangeToLevel(priceRange: string | null | undefined): number {
  if (!priceRange) return 2;
  const symbols = (priceRange.match(/[₺$€£]/g) || []).length;
  if (symbols >= 1 && symbols <= 4) return symbols;
  return 2;
}

/**
 * Check whether a restaurant is currently closed early via owner override.
 */
export function isRestaurantClosedEarly(
  closedEarlyUntil: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!closedEarlyUntil) return false;
  const until =
    closedEarlyUntil instanceof Date ? closedEarlyUntil : new Date(closedEarlyUntil);
  if (Number.isNaN(until.getTime())) return false;
  return until.getTime() > now.getTime();
}

const DAYS_OF_WEEK_ORDER: DayOfWeek[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

function resolveSafeTimezone(timezone?: string | null): string {
  const candidate = (timezone || '').trim() || 'Europe/Istanbul';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Europe/Istanbul';
  }
}

export function getZonedDateParts(
  date: Date,
  timezone: string = 'Europe/Istanbul'
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: DayOfWeek;
  dayIndex: number;
} {
  const safeTz = resolveSafeTimezone(timezone);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;

  const year = Number(get('year') ?? date.getUTCFullYear());
  const month = Number(get('month') ?? date.getUTCMonth() + 1);
  const day = Number(get('day') ?? date.getUTCDate());
  const rawHour = Number(get('hour') ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get('minute') ?? '0');
  const weekday = ((get('weekday') ?? 'MONDAY').toUpperCase() as DayOfWeek);
  const dayIndex = Math.max(0, DAYS_OF_WEEK_ORDER.indexOf(weekday));

  return { year, month, day, hour, minute, weekday, dayIndex };
}

/**
 * Convert a wall-clock local date/time in any IANA timezone (DST-aware) to a UTC Date.
 */
export function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string = 'Europe/Istanbul'
): Date {
  const safeTz = resolveSafeTimezone(timezone);
  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = targetAsUtc;

  for (let i = 0; i < 2; i += 1) {
    const z = getZonedDateParts(new Date(guess), safeTz);
    const renderedAsUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, 0, 0);
    const diff = renderedAsUtc - targetAsUtc;
    if (diff === 0) break;
    guess -= diff;
  }

  return new Date(guess);
}

/**
 * Compute the next scheduled opening timestamp (UTC Date) in the restaurant's IANA timezone
 * so a restaurant that closes early automatically reopens at its next shift.
 *
 * Overnight shift handling: if `now` falls inside yesterday's post-midnight overnight spillover
 * (e.g., 00:30 during a 18:00–02:00 shift), checks TODAY's upcoming opening (18:00 today) first!
 * Falls back to tomorrow 09:00 local time if no operating hours are configured.
 */
export function computeNextOpeningDate(
  operatingHours: Array<{
    dayOfWeek: DayOfWeek | string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }> = [],
  now: Date = new Date(),
  timezone: string = 'Europe/Istanbul'
): Date {
  const safeTz = resolveSafeTimezone(timezone);
  const local = getZonedDateParts(now, safeTz);
  const currentMins = local.hour * 60 + local.minute;

  const parseHHMM = (raw: string | undefined): { h: number; m: number; total: number } => {
    const [hStr, mStr] = (raw || '09:00').split(':');
    const h = Math.min(23, Math.max(0, Number.parseInt(hStr || '9', 10) || 0));
    const m = Math.min(59, Math.max(0, Number.parseInt(mStr || '0', 10) || 0));
    return { h, m, total: h * 60 + m };
  };

  // Detect whether we are currently inside yesterday's post-midnight overnight spillover
  const prevDayKey = DAYS_OF_WEEK_ORDER[(local.dayIndex + 6) % 7];
  const yesterdayEntry = operatingHours.find((h) => h.dayOfWeek === prevDayKey);
  let inYesterdayOvernightSpillover = false;
  if (yesterdayEntry && !yesterdayEntry.isClosed) {
    const yOpen = parseHHMM(yesterdayEntry.openTime).total;
    const yClose = parseHHMM(yesterdayEntry.closeTime).total;
    if (yClose < yOpen && currentMins <= yClose) {
      inYesterdayOvernightSpillover = true;
    }
  }

  // When closing early during yesterday's overnight shift (e.g. 00:30), today's upcoming shift
  // (e.g. 18:00 today) IS the next scheduled opening!
  const startOffset = inYesterdayOvernightSpillover ? 0 : 1;

  for (let offset = startOffset; offset <= 7; offset += 1) {
    const dayKey = DAYS_OF_WEEK_ORDER[(local.dayIndex + offset) % 7];
    const entry = operatingHours.find((h) => h.dayOfWeek === dayKey);
    if (entry && !entry.isClosed) {
      const parsedOpen = parseHHMM(entry.openTime);
      if (offset === 0 && parsedOpen.total <= currentMins) {
        continue;
      }
      return zonedWallTimeToUtc(
        local.year,
        local.month,
        local.day + offset,
        parsedOpen.h,
        parsedOpen.m,
        safeTz
      );
    }
  }

  // Fallback: tomorrow at 09:00 local time
  return zonedWallTimeToUtc(local.year, local.month, local.day + 1, 9, 0, safeTz);
}

export function getLocalDateKey(
  date: Date = new Date(),
  timezone: string = 'Europe/Istanbul'
): string {
  const z = getZonedDateParts(date, timezone);
  return `${z.year}-${String(z.month).padStart(2, '0')}-${String(z.day).padStart(2, '0')}`;
}

export interface RestaurantOpeningModeOptions {
  autoOpenEnabled?: boolean | null;
  manualOpenDate?: string | null;
}

/**
 * Returns true when a restaurant is configured for Manual Daily Opening (`autoOpenEnabled === false`)
 * and the owner has NOT yet pressed "Reopen Store Now" for today's local date.
 */
export function isRestaurantWaitingForManualOpen(
  openingMode: RestaurantOpeningModeOptions | null | undefined,
  now: Date = new Date(),
  timezone: string = 'Europe/Istanbul'
): boolean {
  if (!openingMode || openingMode.autoOpenEnabled !== false) return false;
  const todayKey = getLocalDateKey(now, timezone);
  return openingMode.manualOpenDate !== todayKey;
}

/**
 * Evaluate whether a restaurant is currently open in its IANA timezone,
 * respecting Manual Daily Opening mode, any active owner early-close override,
 * and overnight shifts (e.g. 18:00 - 02:00).
 */
export function isRestaurantOpenNow(
  operatingHours: Array<{
    dayOfWeek: DayOfWeek | string;
    openTime: string;
    closeTime: string;
    isClosed: boolean;
  }>,
  now: Date = new Date(),
  closedEarlyUntil?: Date | string | null,
  timezone: string = 'Europe/Istanbul',
  openingMode?: RestaurantOpeningModeOptions | null
): boolean {
  if (isRestaurantClosedEarly(closedEarlyUntil, now)) return false;

  if (openingMode && openingMode.autoOpenEnabled === false) {
    const todayKey = getLocalDateKey(now, timezone);
    return openingMode.manualOpenDate === todayKey;
  }

  if (!operatingHours || operatingHours.length === 0) return true;

  const local = getZonedDateParts(now, timezone);
  const currentMins = local.hour * 60 + local.minute;
  const weekday = local.weekday;
  const prevDay = DAYS_OF_WEEK_ORDER[(local.dayIndex + 6) % 7];

  const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  // Check today's shift
  const todayHours = operatingHours.find((h) => h.dayOfWeek === weekday);
  if (todayHours && !todayHours.isClosed) {
    const open = toMinutes(todayHours.openTime);
    const close = toMinutes(todayHours.closeTime);
    if (close > open) {
      if (currentMins >= open && currentMins <= close) return true;
    } else if (close < open) {
      // Overnight shift starting today (e.g. 18:00 -> 02:00)
      if (currentMins >= open) return true;
    }
  }

  // Check yesterday's overnight spillover into early morning
  const yesterdayHours = operatingHours.find((h) => h.dayOfWeek === prevDay);
  if (yesterdayHours && !yesterdayHours.isClosed) {
    const open = toMinutes(yesterdayHours.openTime);
    const close = toMinutes(yesterdayHours.closeTime);
    if (close < open && currentMins <= close) {
      return true;
    }
  }

  return false;
}
