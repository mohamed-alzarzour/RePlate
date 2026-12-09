import { describe, it, expect } from 'vitest';
import {
  isGlobalAdmin,
  canAccessRegion,
  buildRestaurantJurisdictionWhere,
  buildOrderJurisdictionWhere,
  buildModRequestJurisdictionWhere,
  andWhere,
} from '@/lib/admin-jurisdiction';

describe('admin-jurisdiction helpers', () => {
  it('identifies global admins by empty jurisdiction array', () => {
    expect(isGlobalAdmin([])).toBe(true);
    expect(isGlobalAdmin(['Karabük'])).toBe(false);
  });

  it('checks regional access case-insensitively and grants all access to global admins', () => {
    expect(canAccessRegion([], 'Istanbul')).toBe(true);
    expect(canAccessRegion(['Karabük', 'Bolu'], 'karabük')).toBe(true);
    expect(canAccessRegion(['Karabük', 'Bolu'], 'Kastamonu')).toBe(false);
    expect(canAccessRegion(['Karabük'], null)).toBe(false);
  });

  it('builds case-insensitive Prisma where clauses for restaurants, orders, and mod requests', () => {
    expect(buildRestaurantJurisdictionWhere([])).toEqual({});
    expect(buildRestaurantJurisdictionWhere(['Karabük', 'Bolu'])).toEqual({
      OR: [
        { city: { equals: 'Karabük', mode: 'insensitive' } },
        { city: { equals: 'Bolu', mode: 'insensitive' } },
      ],
    });

    expect(buildOrderJurisdictionWhere(['Karabük'])).toEqual({
      restaurant: {
        OR: [{ city: { equals: 'Karabük', mode: 'insensitive' } }],
      },
    });

    expect(buildModRequestJurisdictionWhere(['Kastamonu'])).toEqual({
      OR: [{ targetCity: { equals: 'Kastamonu', mode: 'insensitive' } }],
    });
  });

  it('combines multiple OR filters safely via AND without overwriting keys', () => {
    const region = buildModRequestJurisdictionWhere(['Karabük']);
    const assignment = { OR: [{ assignedAdminId: null }, { assignedAdminId: 'admin_1' }] };
    const combined = andWhere({ status: { in: ['PENDING'] } }, region, assignment);

    expect(combined).toEqual({
      AND: [
        { status: { in: ['PENDING'] } },
        region,
        assignment,
      ],
    });
  });
});
