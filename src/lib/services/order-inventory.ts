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

export class InventoryReactivationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InventoryReactivationError';
  }
}

/**
 * Re-reserves daily MenuItem stock, NightlyRescueItem portions, and restores
 * cancelled NightlyRescueClaim rows back to CONFIRMED when reactivating an order.
 * Throws InventoryReactivationError (rolling back the transaction) if any item is sold out or expired.
 */
export async function reserveOrderInventoryForReactivation(
  tx: Prisma.TransactionClient,
  orderId: string,
  items: InventoryReleasableItem[],
  now: Date = new Date()
): Promise<void> {
  const menuItemDelegate = tx.menuItem as
    | {
        findUnique?: typeof tx.menuItem.findUnique;
        updateMany?: typeof tx.menuItem.updateMany;
      }
    | undefined;
  const rescueItemDelegate = tx.nightlyRescueItem as
    | {
        findUnique?: typeof tx.nightlyRescueItem.findUnique;
        updateMany?: typeof tx.nightlyRescueItem.updateMany;
        update?: typeof tx.nightlyRescueItem.update;
      }
    | undefined;

  for (const item of items) {
    if (item.nightlyRescueItemId) {
      if (rescueItemDelegate?.findUnique && rescueItemDelegate?.updateMany) {
        const rescueItem = await rescueItemDelegate.findUnique({
          where: { id: item.nightlyRescueItemId },
          select: {
            id: true,
            status: true,
            quantityAvailable: true,
            quantityClaimed: true,
            listingEndTime: true,
          },
        });
        if (
          !rescueItem ||
          rescueItem.listingEndTime <= now ||
          (rescueItem.status !== 'ACTIVE' && rescueItem.status !== 'SOLD_OUT')
        ) {
          throw new InventoryReactivationError(
            'Cannot reactivate order: one or more rescue deals have expired or are no longer active.'
          );
        }
        const updatedRescue = await rescueItemDelegate.updateMany({
          where: {
            id: rescueItem.id,
            status: { in: ['ACTIVE', 'SOLD_OUT'] },
            listingEndTime: { gt: now },
            quantityClaimed: { lte: rescueItem.quantityAvailable - item.quantity },
          },
          data: { quantityClaimed: { increment: item.quantity } },
        });
        if (updatedRescue.count === 0) {
          throw new InventoryReactivationError(
            'Cannot reactivate order: insufficient rescue portions remaining.'
          );
        }
        if (
          rescueItem.quantityClaimed + item.quantity >= rescueItem.quantityAvailable &&
          rescueItemDelegate.update
        ) {
          await rescueItemDelegate.update({
            where: { id: rescueItem.id },
            data: { status: 'SOLD_OUT' },
          });
        }
      }
    } else if (item.menuItemId) {
      if (menuItemDelegate?.findUnique && menuItemDelegate?.updateMany) {
        const menuItem = await menuItemDelegate.findUnique({
          where: { id: item.menuItemId },
          select: {
            id: true,
            name: true,
            isAvailable: true,
            maxDailyQuantity: true,
            soldCount: true,
          },
        });
        if (menuItem && menuItem.maxDailyQuantity !== null) {
          const updatedStock = await menuItemDelegate.updateMany({
            where: {
              id: menuItem.id,
              soldCount: { lte: menuItem.maxDailyQuantity - item.quantity },
            },
            data: { soldCount: { increment: item.quantity } },
          });
          if (updatedStock.count === 0) {
            throw new InventoryReactivationError(
              `Cannot reactivate order: ${menuItem.name} no longer has enough daily stock available.`
            );
          }
        }
      }
    }
  }

  if (tx.nightlyRescueClaim?.updateMany) {
    await tx.nightlyRescueClaim.updateMany({
      where: { orderId, status: 'CANCELLED' },
      data: {
        status: 'CONFIRMED',
        cancelledAt: null,
        cancellationReason: null,
      },
    });
  }
}
