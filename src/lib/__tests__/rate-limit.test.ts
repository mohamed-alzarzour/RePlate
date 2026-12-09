import { describe, it, expect, beforeEach } from 'vitest';
import { checkRateLimit, resetRateLimitStore } from '@/lib/rate-limit';

describe('rate-limit', () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it('allows requests up to the limit and blocks subsequent requests in the same window', async () => {
    const r1 = await checkRateLimit({ key: 'auth:1.2.3.4', limit: 2, windowMs: 60_000 });
    const r2 = await checkRateLimit({ key: 'auth:1.2.3.4', limit: 2, windowMs: 60_000 });
    const r3 = await checkRateLimit({ key: 'auth:1.2.3.4', limit: 2, windowMs: 60_000 });

    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });

  it('isolates rate limit buckets by key', async () => {
    await checkRateLimit({ key: 'coupon:user1', limit: 1, windowMs: 60_000 });
    const blocked = await checkRateLimit({ key: 'coupon:user1', limit: 1, windowMs: 60_000 });
    const otherUser = await checkRateLimit({ key: 'coupon:user2', limit: 1, windowMs: 60_000 });

    expect(blocked.allowed).toBe(false);
    expect(otherUser.allowed).toBe(true);
  });
});
