import { describe, it, expect } from 'vitest';
import { hashToken, strongPasswordSchema, sanitizeErrorMessage } from '@/lib/security';

describe('security helpers', () => {
  it('hashes tokens deterministically with SHA-256 and never returns the raw token', () => {
    const raw = 'a1b2c3d4e5f6';
    const hashed = hashToken(raw);
    expect(hashed).toHaveLength(64);
    expect(hashed).not.toBe(raw);
    expect(hashToken(raw)).toBe(hashed);
  });

  it('enforces strong password rules consistently', () => {
    expect(strongPasswordSchema.safeParse('short1A').success).toBe(false);
    expect(strongPasswordSchema.safeParse('alllowercase1').success).toBe(false);
    expect(strongPasswordSchema.safeParse('ALLUPPERCASE1').success).toBe(false);
    expect(strongPasswordSchema.safeParse('NoNumbersHere').success).toBe(false);
    expect(strongPasswordSchema.safeParse('SecurePass1').success).toBe(true);
  });

  it('never leaks raw Prisma or internal error messages to clients', () => {
    const err = new Error('Unique constraint failed on the fields: (`email`)');
    expect(sanitizeErrorMessage(err, 'Unable to complete request')).toBe(
      'Unable to complete request'
    );
  });
});
