import { describe, it, expect } from 'vitest';
import { getIstanbulRescueWindow, computeRescueImpact, normalizePickupCode } from '../rescue-utils';

describe('rescue-utils', () => {
  it('evaluates 21:00–02:00 rescue window strictly in Europe/Istanbul (UTC+3) timezone', () => {
    // 18:30 UTC == 21:30 Europe/Istanbul -> ACTIVE
    const activeNight = getIstanbulRescueWindow(new Date('2026-09-10T18:30:00.000Z'));
    expect(activeNight.isActive).toBe(true);
    expect(activeNight.istanbulHour).toBe(21);

    // 22:30 UTC == 01:30 Europe/Istanbul -> ACTIVE (past midnight)
    const lateNight = getIstanbulRescueWindow(new Date('2026-09-10T22:30:00.000Z'));
    expect(lateNight.isActive).toBe(true);
    expect(lateNight.istanbulHour).toBe(1);

    // 12:00 UTC == 15:00 Europe/Istanbul -> INACTIVE
    const afternoon = getIstanbulRescueWindow(new Date('2026-09-10T12:00:00.000Z'));
    expect(afternoon.isActive).toBe(false);
    expect(afternoon.istanbulHour).toBe(15);

    // 01:15 UTC == 04:15 Europe/Istanbul -> Daily reset hour
    const resetHour = getIstanbulRescueWindow(new Date('2026-09-10T01:15:00.000Z'));
    expect(resetHour.isDailyResetHour).toBe(true);
  });

  it('aggregates sustainability impact (meals, food kg, CO2 kg, TRY saved) accurately', () => {
    const impact = computeRescueImpact([
      { quantity: 2, originalPrice: 200, rescuePrice: 90, estimatedWasteSaved: 0.6, estimatedCO2Saved: 1.5 },
      { quantity: 1, originalPrice: 120, rescuePrice: 60, estimatedWasteSaved: null, estimatedCO2Saved: null },
    ]);
    expect(impact.mealsRescued).toBe(3);
    expect(impact.kgFoodSaved).toBe(1.7); // 2*0.6 + 1*0.5
    expect(impact.kgCo2Saved).toBe(4.4);  // 2*1.5 + 1*1.4
    expect(impact.trySaved).toBe(280);    // 2*(200-90) + 1*(120-60) = 220 + 60
  });

  it('normalizes 6-digit pickup codes with or without RP- prefix', () => {
    expect(normalizePickupCode('482910')).toBe('RP-482910');
    expect(normalizePickupCode('rp-482910')).toBe('RP-482910');
    expect(normalizePickupCode(' RP-482910 ')).toBe('RP-482910');
    expect(normalizePickupCode('invalid')).toBeNull();
  });
});
