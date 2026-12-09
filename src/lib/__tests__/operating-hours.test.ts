import { describe, it, expect } from 'vitest';
import { isRestaurantOpenNow, mapPriceRangeToLevel } from '@/lib/search-params';

describe('Europe/Istanbul Operating Hours & Price Level Helpers', () => {
  const sampleSchedule = [
    { dayOfWeek: 'FRIDAY', openTime: '18:00', closeTime: '02:00', isClosed: false },
    { dayOfWeek: 'SATURDAY', openTime: '10:00', closeTime: '22:00', isClosed: false },
    { dayOfWeek: 'SUNDAY', openTime: '09:00', closeTime: '22:00', isClosed: true },
  ];

  it('recognizes daytime open hours in Europe/Istanbul (UTC+3)', () => {
    // Saturday 2026-09-05 14:30 TRT = 11:30 UTC
    const satAfternoon = new Date('2026-09-05T11:30:00Z');
    expect(isRestaurantOpenNow(sampleSchedule, satAfternoon)).toBe(true);
  });

  it('handles overnight shift spillover after midnight from previous day', () => {
    // Saturday 2026-09-05 01:15 TRT = Friday 2026-09-04 22:15 UTC (still open from Friday 18:00–02:00)
    const earlySaturday = new Date('2026-09-04T22:15:00Z');
    expect(isRestaurantOpenNow(sampleSchedule, earlySaturday)).toBe(true);

    // Saturday 2026-09-05 03:00 TRT = Saturday 2026-09-05 00:00 UTC (after 02:00 close, before 10:00 open)
    const closedEarlyMorning = new Date('2026-09-05T00:00:00Z');
    expect(isRestaurantOpenNow(sampleSchedule, closedEarlyMorning)).toBe(false);
  });

  it('respects explicitly closed days', () => {
    // Sunday 2026-09-06 15:00 TRT = 12:00 UTC
    const sundayAfternoon = new Date('2026-09-06T12:00:00Z');
    expect(isRestaurantOpenNow(sampleSchedule, sundayAfternoon)).toBe(false);
  });

  it('returns true when no operating hours are configured', () => {
    expect(isRestaurantOpenNow([], new Date())).toBe(true);
  });

  it('maps TRY and USD priceRange symbols accurately', () => {
    expect(mapPriceRangeToLevel('₺')).toBe(1);
    expect(mapPriceRangeToLevel('₺₺₺')).toBe(3);
    expect(mapPriceRangeToLevel('$$$$')).toBe(4);
    expect(mapPriceRangeToLevel(null)).toBe(2);
  });
});
