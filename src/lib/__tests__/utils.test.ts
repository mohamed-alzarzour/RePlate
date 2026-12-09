import { describe, it, expect } from 'vitest';
import { formatCurrency, toIsoString, truncate } from '@/lib/utils';

describe('utils', () => {
  it('defaults formatCurrency to Turkish Lira (TRY / ₺)', () => {
    const formatted = formatCurrency(125.5);
    expect(formatted).toContain('₺');
    expect(formatted).not.toContain('$');
  });

  it('supports explicit currency override in formatCurrency', () => {
    expect(formatCurrency(10, 'USD')).toContain('$');
  });

  it('handles truncate safely even when maxLength < 3', () => {
    expect(truncate('Hello World', 8)).toBe('Hello...');
    expect(truncate('Hello', 2)).toBe('He');
    expect(truncate('Hi', 5)).toBe('Hi');
  });

  it('serializes both Date instances and unstable_cache ISO strings safely via toIsoString', () => {
    const iso = '2026-12-31T23:59:59.000Z';
    expect(toIsoString(new Date(iso))).toBe(iso);
    expect(toIsoString(iso)).toBe(iso);
    expect(() => toIsoString(null)).not.toThrow();
    expect(() => toIsoString(undefined)).not.toThrow();
    expect(toIsoString('not-a-valid-date', iso)).toBe(iso);
  });
});
