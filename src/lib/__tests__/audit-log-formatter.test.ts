import { describe, it, expect } from 'vitest';
import {
  computeFieldChanges,
  buildRichAuditDetails,
  formatAuditLogEntry,
} from '@/lib/audit-log-formatter';

describe('Rich Multi-Tier Audit Log Formatter & Diff Engine', () => {
  it('computes only changed fields with readable labels and skips identical values', () => {
    const changes = computeFieldChanges(
      {
        name: 'Safranbolu Sofrası',
        deliveryFee: 15,
        isActive: true,
        cities: ['Karabük'],
      },
      {
        name: 'Safranbolu Sofrası',
        deliveryFee: 20,
        isActive: false,
        cities: ['Karabük', 'Safranbolu'],
      },
      {
        name: 'Restaurant Name',
        deliveryFee: 'Delivery Fee (₺)',
        isActive: 'Active Status',
        cities: 'Assigned Cities',
      }
    );

    expect(changes).toEqual([
      { field: 'deliveryFee', label: 'Delivery Fee (₺)', from: 15, to: 20 },
      { field: 'isActive', label: 'Active Status', from: true, to: false },
      { field: 'cities', label: 'Assigned Cities', from: ['Karabük'], to: ['Karabük', 'Safranbolu'] },
    ]);
  });

  it('builds structured rich audit details and normalizes them into readable display fields', () => {
    const details = buildRichAuditDetails({
      summary: 'Directly edited restaurant "Safranbolu Sofrası" (2 fields changed)',
      entityName: 'Safranbolu Sofrası',
      city: 'Karabük',
      reason: 'Partner requested urgent phone and delivery fee update',
      changes: [
        { field: 'deliveryFee', label: 'Delivery Fee (₺)', from: 15, to: 22 },
      ],
      metadata: { ownerEmail: 'partner1@replate.com' },
    });

    const formatted = formatAuditLogEntry({
      action: 'RESTAURANT_EDITED_BY_ADMIN',
      targetType: 'RESTAURANT',
      targetId: 'rest_1',
      details,
    });

    expect(formatted.headline).toBe('Restaurant Directly Edited by Regional Admin');
    expect(formatted.summary).toBe(
      'Directly edited restaurant "Safranbolu Sofrası" (2 fields changed)'
    );
    expect(formatted.entityName).toBe('Safranbolu Sofrası');
    expect(formatted.city).toBe('Karabük');
    expect(formatted.reason).toBe('Partner requested urgent phone and delivery fee update');
    expect(formatted.changes).toHaveLength(1);
    expect(formatted.changes[0].fromText).toBe('15');
    expect(formatted.changes[0].toText).toBe('22');
  });

  it('synthesizes clear human-readable summaries and diffs even for legacy audit rows', () => {
    const legacyRoleChange = formatAuditLogEntry({
      action: 'USER_ROLE_CHANGED',
      targetType: 'USER',
      targetId: 'usr_1',
      details: { email: 'ali@customer.com', from: 'CUSTOMER', to: 'RESTAURANT_OWNER' },
    });
    expect(legacyRoleChange.summary).toContain('ali@customer.com');
    expect(legacyRoleChange.summary).toContain('CUSTOMER');
    expect(legacyRoleChange.summary).toContain('RESTAURANT_OWNER');
    expect(legacyRoleChange.changes).toEqual([
      { field: 'role', label: 'Account Role', fromText: 'CUSTOMER', toText: 'RESTAURANT_OWNER' },
    ]);

    const legacyRefund = formatAuditLogEntry({
      action: 'ORDER_REFUNDED',
      targetType: 'ORDER',
      targetId: 'ord_1',
      details: {
        orderNumber: 'RP-1042',
        total: 185.5,
        restaurantName: 'Karabük Kebap Evi',
        customerName: 'Ali Yılmaz',
      },
    });
    expect(legacyRefund.summary).toContain('RP-1042');
    expect(legacyRefund.summary).toContain('185.50');
    expect(legacyRefund.entityName).toBe('RP-1042');
  });

  it('formats Stage 1 governance, intervention, and review moderation audit headlines', () => {
    expect(
      formatAuditLogEntry({
        action: 'ORDER_COURIER_REASSIGNED',
        targetType: 'ORDER',
        targetId: 'ord_2',
        details: { summary: 'Reassigned order RP-200 to courier Burak' },
      }).headline
    ).toBe('Order Courier Unassigned / Reassigned');

    expect(
      formatAuditLogEntry({
        action: 'REVIEW_HIDDEN',
        targetType: 'REVIEW',
        targetId: 'rev_1',
        details: { summary: 'Hidden abusive review on Safranbolu Sofrası' },
      }).headline
    ).toBe('Restaurant Review Hidden by Admin');

    expect(
      formatAuditLogEntry({
        action: 'RESTAURANT_OWNER_TRANSFERRED',
        targetType: 'RESTAURANT',
        targetId: 'rest_2',
        details: { summary: 'Transferred ownership of store' },
      }).headline
    ).toBe('Restaurant Ownership Transferred');

    expect(
      formatAuditLogEntry({
        action: 'SYSTEM_BROADCAST_SENT',
        targetType: 'SYSTEM',
        targetId: 'broadcast_1',
        details: { summary: 'Sent broadcast to all partners' },
      }).headline
    ).toBe('Platform System Broadcast Sent');
  });
});
