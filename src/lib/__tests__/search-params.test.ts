import { describe, it, expect } from 'vitest';
import { parseSearchQuery, calculateDistanceKm, mapPriceRangeToLevel } from '@/lib/search-params';

describe('search-params parser', () => {
  it('handles missing/null query parameters without failing Zod validation (fixes 400 bug)', () => {
    const params = new URLSearchParams('q=kebap');
    const result = parseSearchQuery(params);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.q).toBe('kebap');
      expect(result.data.page).toBe(1);
      expect(result.data.limit).toBe(20);
      expect(result.data.minRating).toBeUndefined();
      expect(result.data.cuisineType).toBeUndefined();
    }
  });

  it('handles completely empty URLSearchParams cleanly', () => {
    const result = parseSearchQuery(new URLSearchParams());
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.page).toBe(1);
      expect(result.data.limit).toBe(20);
    }
  });

  it('normalizes cuisine and dietary slugs to valid Prisma enum strings', () => {
    const params = new URLSearchParams('cuisineType=salads&dietary=gluten-free&sortBy=distance');
    const result = parseSearchQuery(params);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.cuisineType).toBe('SALAD');
      expect(result.data.dietary).toBe('GLUTEN_FREE');
      expect(result.data.sortBy).toBe('distance');
    }
  });

  it('clamps limit to max 50 and rejects invalid latitude', () => {
    const ok = parseSearchQuery(new URLSearchParams('limit=999'));
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.limit).toBe(50);
    }

    const bad = parseSearchQuery(new URLSearchParams('lat=120'));
    expect(bad.success).toBe(false);
  });

  it('calculates accurate Haversine distance in kilometers', () => {
    // Karabük center to Safranbolu (~8 km)
    const km = calculateDistanceKm(41.2061, 32.6204, 41.2508, 32.6942);
    expect(km).toBeGreaterThan(6);
    expect(km).toBeLessThan(10);
  });

  it('maps priceRange strings to numeric levels 1-4', () => {
    expect(mapPriceRangeToLevel('₺')).toBe(1);
    expect(mapPriceRangeToLevel('₺₺')).toBe(2);
    expect(mapPriceRangeToLevel('$$$')).toBe(3);
    expect(mapPriceRangeToLevel('₺₺₺₺')).toBe(4);
    expect(mapPriceRangeToLevel(null)).toBe(2);
  });
});
