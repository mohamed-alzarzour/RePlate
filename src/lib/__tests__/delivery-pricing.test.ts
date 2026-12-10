import { describe, it, expect } from 'vitest';
import {
  DEFAULT_TURKEY_PRICING_CONFIG,
  formatCurrencyAmount,
  haversineDistanceKm,
  resolveDeliveryFeeForDistance,
  validateDeliveryPricingTiers,
  type DeliveryPricingConfig,
} from '@/lib/delivery-pricing';
import {
  computeNextOpeningDate,
  isRestaurantClosedEarly,
  isRestaurantOpenNow,
} from '@/lib/search-params';

describe('Distance-Based Regional Delivery Pricing Engine', () => {
  it('computes accurate Haversine distances in km', () => {
    expect(haversineDistanceKm(41.2061, 32.6204, 41.2061, 32.6204)).toBe(0);
    // ~1.8 km within Karabük center
    const shortDist = haversineDistanceKm(41.2061, 32.6204, 41.22, 32.63);
    expect(shortDist).toBeGreaterThan(1.4);
    expect(shortDist).toBeLessThan(2.2);
    // Karabük to Safranbolu (~8-9 km)
    const medDist = haversineDistanceKm(41.2061, 32.6204, 41.2508, 32.6942);
    expect(medDist).toBeGreaterThan(7);
    expect(medDist).toBeLessThan(10);
  });

  it('resolves Turkey default brackets, overflow surcharge, pickup zero, and BLOCK policy', () => {
    const t1 = resolveDeliveryFeeForDistance({
      distanceKm: 2.1,
      rule: DEFAULT_TURKEY_PRICING_CONFIG,
      deliveryType: 'DELIVERY',
    });
    expect(t1.fee).toBe(20);
    expect(t1.outOfRange).toBe(false);
    expect(t1.currencyCode).toBe('TRY');

    const t2 = resolveDeliveryFeeForDistance({
      distanceKm: 5.5,
      rule: DEFAULT_TURKEY_PRICING_CONFIG,
      deliveryType: 'DELIVERY',
    });
    expect(t2.fee).toBe(40);

    const t3 = resolveDeliveryFeeForDistance({
      distanceKm: 11.2,
      rule: DEFAULT_TURKEY_PRICING_CONFIG,
      deliveryType: 'DELIVERY',
    });
    expect(t3.fee).toBe(60);

    const overflow = resolveDeliveryFeeForDistance({
      distanceKm: 18,
      rule: DEFAULT_TURKEY_PRICING_CONFIG,
      deliveryType: 'DELIVERY',
    });
    expect(overflow.fee).toBe(80);
    expect(overflow.outOfRange).toBe(false);
    expect(overflow.source).toBe('overflow_surcharge');

    const pickup = resolveDeliveryFeeForDistance({
      distanceKm: 12,
      rule: DEFAULT_TURKEY_PRICING_CONFIG,
      deliveryType: 'PICKUP',
    });
    expect(pickup.fee).toBe(0);
    expect(pickup.source).toBe('pickup');

    const blockedRule: DeliveryPricingConfig = {
      region: 'Tunisia',
      city: '',
      currencyCode: 'TND',
      currencySymbol: 'TND',
      tiers: [
        { maxKm: 10, fee: 20, label: '0–10 km' },
        { maxKm: 20, fee: 40, label: '10–20 km' },
      ],
      maxDistanceKm: 20,
      outOfRangePolicy: 'BLOCK',
      overflowFee: 60,
      isActive: true,
    };
    const tunisiaT1 = resolveDeliveryFeeForDistance({
      distanceKm: 8,
      rule: blockedRule,
      deliveryType: 'DELIVERY',
    });
    expect(tunisiaT1.fee).toBe(20);
    expect(formatCurrencyAmount(tunisiaT1.fee, tunisiaT1.currencySymbol)).toBe('20.00 TND');

    const blocked = resolveDeliveryFeeForDistance({
      distanceKm: 24,
      rule: blockedRule,
      deliveryType: 'DELIVERY',
    });
    expect(blocked.outOfRange).toBe(true);
    expect(blocked.source).toBe('out_of_range_blocked');
  });

  it('validates strictly ascending tier boundaries and rejects malformed tiers', () => {
    expect(
      validateDeliveryPricingTiers([
        { maxKm: 5, fee: 20, label: 'Zone 1' },
        { maxKm: 3, fee: 40, label: 'Zone 2' },
      ]).ok
    ).toBe(false);

    expect(validateDeliveryPricingTiers([]).ok).toBe(false);

    const ok = validateDeliveryPricingTiers([
      { maxKm: 3, fee: 20, label: 'Near' },
      { maxKm: 7, fee: 40, label: 'Mid' },
    ]);
    expect(ok.ok).toBe(true);
  });
});

describe('Restaurant Early Close & Auto-Reopen Logic', () => {
  it('marks restaurant closed early while closedEarlyUntil is in the future and reopens once expired', () => {
    const now = new Date('2026-09-10T15:00:00Z'); // Thursday 18:00 Istanbul
    const futureReopen = new Date('2026-09-11T06:00:00Z'); // Friday 09:00 Istanbul
    const pastReopen = new Date('2026-09-10T06:00:00Z');

    expect(isRestaurantClosedEarly(futureReopen, now)).toBe(true);
    expect(isRestaurantClosedEarly(pastReopen, now)).toBe(false);
    expect(isRestaurantClosedEarly(null, now)).toBe(false);

    const hours = [
      { dayOfWeek: 'THURSDAY', openTime: '09:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 'FRIDAY', openTime: '10:30', closeTime: '23:00', isClosed: false },
    ];
    expect(isRestaurantOpenNow(hours, now)).toBe(true);
    expect(isRestaurantOpenNow(hours, now, futureReopen)).toBe(false);
    expect(isRestaurantOpenNow(hours, now, pastReopen)).toBe(true);

    const nextOpen = computeNextOpeningDate(hours, now);
    // Friday 10:30 Europe/Istanbul = Friday 07:30 UTC
    expect(nextOpen.toISOString()).toBe('2026-09-11T07:30:00.000Z');
  });

  it('skips closed days when computing next scheduled opening timestamp', () => {
    const now = new Date('2026-09-10T15:00:00Z'); // Thursday Istanbul
    const hours = [
      { dayOfWeek: 'THURSDAY', openTime: '09:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 'FRIDAY', openTime: '09:00', closeTime: '22:00', isClosed: true },
      { dayOfWeek: 'SATURDAY', openTime: '11:00', closeTime: '22:00', isClosed: false },
    ];
    const nextOpen = computeNextOpeningDate(hours, now);
    // Saturday 11:00 Istanbul = Saturday 08:00 UTC
    expect(nextOpen.toISOString()).toBe('2026-09-12T08:00:00.000Z');
  });
});
