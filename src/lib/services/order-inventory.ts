// Shared atomic inventory, rescue claim, and coupon usage restoration helper
import 'server-only';
import type { Prisma } from '@prisma/client';

export interface InventoryReleasableItem {
  menuItemId: string | null;
  nightlyRescueItemId: string | null;
  quantity: number;
}

export interface ReleaseOrderInventoryOptions {
  couponId?: string | null;
}

/**
 * Restores daily MenuItem stock, NightlyRescueItem claimed count (re-opening SOLD_OUT
 * items whose window is still active), marks pending/confirmed rescue claims CANCELLED,
 * and atomically releases any CouponUsage rows attached to the cancelled order.
 */
export async function releaseOrderInventory(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: InventoryReleasableItem[],
  reason: string,
  now: Date = new Date(),
  options?: ReleaseOrderInventoryOptions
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

  if (tx.nightlyRescueClaim?.updateMany) {
    await tx.nightlyRescueClaim.updateMany({
      where: { orderId, status: { in: ['PENDING', 'CONFIRMED'] } },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancellationReason: reason,
      },
    });
  }

  // Release any CouponUsage rows tied to this orderId and decrement Coupon.usedCount safely
  const couponUsageDelegate = tx.couponUsage as
    | {
        findMany?: typeof tx.couponUsage.findMany;
        deleteMany?: typeof tx.couponUsage.deleteMany;
      }
    | undefined;
  const couponDelegate = tx.coupon as
    | {
        updateMany?: typeof tx.coupon.updateMany;
      }
    | undefined;

  if (couponUsageDelegate?.findMany && couponUsageDelegate?.deleteMany) {
    const usages = await couponUsageDelegate.findMany({
      where: { orderId },
      select: { id: true, couponId: true },
    });
    if (usages.length > 0) {
      await couponUsageDelegate.deleteMany({
        where: { id: { in: usages.map((u) => u.id) } },
      });
      const countsByCoupon = new Map<string, number>();
      for (const usage of usages) {
        countsByCoupon.set(usage.couponId, (countsByCoupon.get(usage.couponId) ?? 0) + 1);
      }
      if (couponDelegate?.updateMany) {
        for (const [couponId, qty] of countsByCoupon.entries()) {
          await couponDelegate.updateMany({
            where: { id: couponId, usedCount: { gte: qty } },
            data: { usedCount: { decrement: qty } },
          });
        }
      }
    }
  } else if (options?.couponId && couponUsageDelegate?.deleteMany) {
    const deleted = await couponUsageDelegate.deleteMany({
      where: { orderId, couponId: options.couponId },
    });
    if ((deleted?.count ?? 0) > 0 && couponDelegate?.updateMany) {
      await couponDelegate.updateMany({
        where: { id: options.couponId, usedCount: { gte: deleted.count } },
        data: { usedCount: { decrement: deleted.count } },
      });
    }
  }
}
