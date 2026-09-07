type RateLimitContext = {
  timestamp: number;
  count: number;
};

const rateLimits = new Map<string, RateLimitContext>();

/**
 * Basic in-memory rate limiter using a sliding window counter.
 * Note: In serverless environments (like Vercel), this map might be reset frequently if the lambda cold starts.
 * For production, use Vercel KV or Redis.
 *
 * @param ip - The IP address or identifier to rate limit
 * @param limit - Max number of requests allowed in the window
 * @param windowMs - Time window in milliseconds
 * @returns {boolean} - true if allowed, false if limited
 */
export function rateLimit(ip: string, limit: number = 10, windowMs: number = 60000): boolean {
  const now = Date.now();
  const record = rateLimits.get(ip);

  // Clean up old records periodically or on access
  // For simplicity, we just check the specific record here
  
  if (!record) {
    rateLimits.set(ip, { timestamp: now, count: 1 });
    return true;
  }

  // Check if window has passed
  if (now - record.timestamp > windowMs) {
    // Reset window
    rateLimits.set(ip, { timestamp: now, count: 1 });
    return true;
  }

  // Check limit
  if (record.count >= limit) {
    return false;
  }

  // Increment
  record.count++;
  return true;
}

// Optional: cleanup interval to prevent memory leaks if the server instance stays alive long
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [ip, record] of rateLimits.entries()) {
      if (now - record.timestamp > 60000) { // 1 minute default cleanup
        rateLimits.delete(ip);
      }
    }
  }, 60000);
}
