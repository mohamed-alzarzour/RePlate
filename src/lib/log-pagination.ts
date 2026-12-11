// Shared Day-by-Day & 20-per-Page Log Pagination Utilities
// Used across Admin Audit Logs, Courier Activity Logs, and Restaurant Partner Logs.

export const DEFAULT_LOG_PAGE_SIZE = 20;
export const MAX_LOG_PAGE_SIZE = 100;

export type LogRangePreset = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'day' | 'custom';

export interface LogDayBucket {
  /** YYYY-MM-DD */
  date: string;
  count: number;
  pages: number;
}

export interface LogPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
  startItem: number;
  endItem: number;
}

export interface ParsedLogQuery {
  page: number;
  limit: number;
  date: string | null;
  range: LogRangePreset;
  from: string | null;
  to: string | null;
  q: string;
}

const ISO_DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDay(value: string | null | undefined): value is string {
  if (!value || !ISO_DAY_REGEX.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Formats a Date or ISO string to YYYY-MM-DD (UTC ISO date key for deterministic server/client buckets).
 */
export function toDayKey(dateLike: Date | string): string {
  const d = typeof dateLike === 'string' ? new Date(dateLike) : dateLike;
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/**
 * Shifts a YYYY-MM-DD day key by `deltaDays` (+1 next day, -1 previous day).
 */
export function shiftIsoDay(isoDay: string, deltaDays: number): string {
  const base = isValidIsoDay(isoDay)
    ? new Date(`${isoDay}T00:00:00.000Z`)
    : new Date();
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function parseLogQueryParams(
  searchParams: URLSearchParams,
  options?: { prefix?: string; defaultLimit?: number }
): ParsedLogQuery {
  const prefix = options?.prefix ?? '';
  const defaultLimit = options?.defaultLimit ?? DEFAULT_LOG_PAGE_SIZE;

  const get = (name: string): string | null => {
    if (prefix) {
      const prefixed = searchParams.get(`${prefix}${name[0].toUpperCase()}${name.slice(1)}`);
      if (prefixed !== null) return prefixed;
    }
    return searchParams.get(name);
  };

  const rawPage = Number.parseInt(get('page') || '1', 10);
  const rawLimit = Number.parseInt(get('limit') || String(defaultLimit), 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, MAX_LOG_PAGE_SIZE)
      : defaultLimit;

  const rawDate = get('date')?.trim() || null;
  const date = isValidIsoDay(rawDate) ? rawDate : null;

  const rawFrom = get('from')?.trim() || null;
  const rawTo = get('to')?.trim() || null;
  const from = isValidIsoDay(rawFrom) ? rawFrom : null;
  const to = isValidIsoDay(rawTo) ? rawTo : null;

  const rawRange = (get('range')?.trim().toLowerCase() || '') as LogRangePreset;
  const validRanges = new Set<LogRangePreset>([
    'all',
    'today',
    'yesterday',
    '7d',
    '30d',
    'day',
    'custom',
  ]);

  let range: LogRangePreset = 'all';
  if (date) {
    range = 'day';
  } else if (validRanges.has(rawRange)) {
    range = rawRange;
  } else if (from || to) {
    range = 'custom';
  }

  const q = get('q')?.trim() || '';

  return { page, limit, date, range, from, to, q };
}

export interface ResolvedDateWindow {
  gte?: Date;
  lte?: Date;
  activeDate: string | null;
  activeRange: LogRangePreset;
}

export function resolveLogDateWindow(
  params: Pick<ParsedLogQuery, 'date' | 'range' | 'from' | 'to'>,
  now: Date = new Date()
): ResolvedDateWindow {
  const todayKey = toDayKey(now);

  if (params.date && isValidIsoDay(params.date)) {
    return {
      gte: new Date(`${params.date}T00:00:00.000Z`),
      lte: new Date(`${params.date}T23:59:59.999Z`),
      activeDate: params.date,
      activeRange: 'day',
    };
  }

  if (params.range === 'today') {
    return {
      gte: new Date(`${todayKey}T00:00:00.000Z`),
      lte: new Date(`${todayKey}T23:59:59.999Z`),
      activeDate: todayKey,
      activeRange: 'today',
    };
  }

  if (params.range === 'yesterday') {
    const yKey = shiftIsoDay(todayKey, -1);
    return {
      gte: new Date(`${yKey}T00:00:00.000Z`),
      lte: new Date(`${yKey}T23:59:59.999Z`),
      activeDate: yKey,
      activeRange: 'yesterday',
    };
  }

  if (params.range === '7d') {
    const startKey = shiftIsoDay(todayKey, -6);
    return {
      gte: new Date(`${startKey}T00:00:00.000Z`),
      lte: new Date(`${todayKey}T23:59:59.999Z`),
      activeDate: null,
      activeRange: '7d',
    };
  }

  if (params.range === '30d') {
    const startKey = shiftIsoDay(todayKey, -29);
    return {
      gte: new Date(`${startKey}T00:00:00.000Z`),
      lte: new Date(`${todayKey}T23:59:59.999Z`),
      activeDate: null,
      activeRange: '30d',
    };
  }

  if (params.from || params.to) {
    const gte = params.from && isValidIsoDay(params.from)
      ? new Date(`${params.from}T00:00:00.000Z`)
      : undefined;
    const lte = params.to && isValidIsoDay(params.to)
      ? new Date(`${params.to}T23:59:59.999Z`)
      : undefined;
    return {
      gte,
      lte,
      activeDate: null,
      activeRange: 'custom',
    };
  }

  return {
    gte: undefined,
    lte: undefined,
    activeDate: null,
    activeRange: 'all',
  };
}

/**
 * Builds descending YYYY-MM-DD day buckets showing exact log count & 20-per-page page count per day.
 */
export function buildDayBuckets(
  timestamps: Array<Date | string>,
  limit: number = DEFAULT_LOG_PAGE_SIZE,
  maxDays = 60
): LogDayBucket[] {
  const safeLimit = Math.max(1, limit);
  const counts = new Map<string, number>();

  for (const ts of timestamps) {
    const key = toDayKey(ts);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .slice(0, maxDays)
    .map(([date, count]) => ({
      date,
      count,
      pages: Math.max(1, Math.ceil(count / safeLimit)),
    }));
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number
): LogPaginationMeta {
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const clampedPage = Math.min(Math.max(1, page), totalPages);
  const startItem = total === 0 ? 0 : (clampedPage - 1) * safeLimit + 1;
  const endItem = total === 0 ? 0 : Math.min(clampedPage * safeLimit, total);

  return {
    page: clampedPage,
    limit: safeLimit,
    total,
    totalPages,
    hasPrev: clampedPage > 1,
    hasNext: clampedPage < totalPages,
    startItem,
    endItem,
  };
}

export function paginateTimelineEntries<T>(
  entries: T[],
  options: {
    getTimestamp: (item: T) => Date | string;
    getSearchText?: (item: T) => string;
    query: ParsedLogQuery;
    now?: Date;
  }
): {
  items: T[];
  pagination: LogPaginationMeta;
  availableDays: LogDayBucket[];
  window: ResolvedDateWindow;
} {
  const qLower = options.query.q.trim().toLowerCase();

  // 1. Apply keyword filter first so availableDays reflects what matches the search
  const keywordMatched =
    qLower && options.getSearchText
      ? entries.filter((item) => options.getSearchText!(item).toLowerCase().includes(qLower))
      : entries;

  // 2. Build day buckets across all keyword-matched entries
  const availableDays = buildDayBuckets(
    keywordMatched.map((e) => options.getTimestamp(e)),
    options.query.limit
  );

  // 3. Apply date / range filter
  const window = resolveLogDateWindow(options.query, options.now);
  const dateMatched = keywordMatched.filter((item) => {
    const ts = options.getTimestamp(item);
    const d = typeof ts === 'string' ? new Date(ts) : ts;
    if (Number.isNaN(d.getTime())) return false;
    if (window.gte && d < window.gte) return false;
    if (window.lte && d > window.lte) return false;
    return true;
  });

  // 4. Paginate (default 20 per page)
  const pagination = buildPaginationMeta(
    options.query.page,
    options.query.limit,
    dateMatched.length
  );
  const offset = (pagination.page - 1) * pagination.limit;
  const items = dateMatched.slice(offset, offset + pagination.limit);

  return { items, pagination, availableDays, window };
}
