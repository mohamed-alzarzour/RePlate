// Shared atomic inventory & rescue claim restoration helper
import 'server-only';
import type { Prisma } from '@prisma/client';

export interface InventoryReleasableItem {
  menuItemId: string | null;
  nightlyRescueItemId: string | null;
  quantity: number;
}

/**
 * Restores daily MenuItem stock, NightlyRescueItem claimed count (re-opening SOLD_OUT
 * items whose window is still active), and marks pending/confirmed rescue claims CANCELLED.
 */
export async function releaseOrderInventory(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: InventoryReleasableItem[],
  reason: string,
  now: Date = new Date()
): Promise<void> {
  for (const item of items) {
    if (item.menuItemId && !item.nightlyRescueItemId) {
      await tx.menuItem.updateMany({
        where: { id: item.menuItemId, soldCount: { gte: item.quantity } },
        data: { soldCount: { decrement: item.quantity } },
      });
    }

    if (item.nightlyRescueItemId) {
      await tx.nightlyRescueItem.updateMany({
        where: { id: item.nightlyRescueItemId, quantityClaimed: { gte: item.quantity } },
        data: { quantityClaimed: { decrement: item.quantity } },
      });

      await tx.nightlyRescueItem.updateMany({
        where: {
          id: item.nightlyRescueItemId,
          status: 'SOLD_OUT',
          listingEndTime: { gt: now },
        },
        data: { status: 'ACTIVE' },
      });
    }
  }

  await tx.nightlyRescueClaim.updateMany({
    where: { orderId, status: { in: ['PENDING', 'CONFIRMED'] } },
    data: {
      status: 'CANCELLED',
      cancelledAt: now,
      cancellationReason: reason,
    },
  });
}
