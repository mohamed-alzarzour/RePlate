/**
 * Distributed-ready Rate Limiter:
 * - Uses Upstash Redis REST API when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN are set.
 * - Falls back to a bounded in-memory fixed-window Map (max 10,000 entries, lazy eviction, no leaking timers).
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitInput {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

const MAX_LOCAL_KEYS = 10_000;
const localStore = new Map<string, RateLimitEntry>();

function evictExpiredIfNeeded(now: number) {
  if (localStore.size < MAX_LOCAL_KEYS) return;
  for (const [k, v] of localStore.entries()) {
    if (now > v.resetAt) {
      localStore.delete(k);
    }
  }
  // If still full, delete oldest inserted entry
  if (localStore.size >= MAX_LOCAL_KEYS) {
    const oldestKey = localStore.keys().next().value;
    if (oldestKey) localStore.delete(oldestKey);
  }
}

async function checkUpstashRateLimit({
  key,
  limit,
  windowMs,
}: RateLimitInput): Promise<RateLimitResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const redisKey = `rl:${key}`;
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const response = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, windowSec, 'NX'],
        ['PTTL', redisKey],
      ]),
      cache: 'no-store',
    });

    if (!response.ok) return null;

    const results = (await response.json()) as Array<{ result?: number }>;
    const count = Number(results?.[0]?.result ?? 1);
    const pttl = Number(results?.[2]?.result ?? windowMs);
    const resetAt = Date.now() + (pttl > 0 ? pttl : windowMs);

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      resetAt,
    };
  } catch {
    return null;
  }
}

export async function checkRateLimit(input: RateLimitInput): Promise<RateLimitResult> {
  const distributed = await checkUpstashRateLimit(input);
  if (distributed) return distributed;

  const now = Date.now();
  evictExpiredIfNeeded(now);

  const existing = localStore.get(input.key);
  if (!existing || now > existing.resetAt) {
    const resetAt = now + input.windowMs;
    localStore.set(input.key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, input.limit - 1),
      resetAt,
    };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= input.limit,
    remaining: Math.max(0, input.limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Extract a client identifier for rate limiting from standard proxy headers.
 */
export function getClientIdentifier(request: Request, fallback: string = 'anonymous'): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.trim();
  const realIp = request.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim() || fallback;
  return fallback;
}

/**
 * Test helper to clear local rate-limit buckets.
 */
export function resetRateLimitStore(): void {
  localStore.clear();
}

/**
 * Backwards-compatible synchronous check for legacy callers.
 */
export function rateLimit(ip: string, limit: number = 20, windowMs: number = 60_000): boolean {
  const now = Date.now();
  evictExpiredIfNeeded(now);
  const record = localStore.get(ip);
  if (!record || now > record.resetAt) {
    localStore.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (record.count >= limit) return false;
  record.count += 1;
  return true;
}
