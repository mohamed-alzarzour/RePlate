import { describe, it, expect } from 'vitest';
import {
  calculateRestaurantOrderTotals,
  validateMinimumOrder,
  allocateCouponDiscountAcrossOrders,
} from '@/lib/checkout-calculator';

describe('checkout-calculator', () => {
  it('computes subtotal (with option add-ons), delivery fee, 5% service fee, 8% tax, tip, and discount accurately', () => {
    const totals = calculateRestaurantOrderTotals({
      items: [
        { unitPrice: 180, optionsPriceAdd: 45, quantity: 2 }, // 450
        { unitPrice: 35, optionsPriceAdd: 0, quantity: 1 },   // 35 -> subtotal = 485
      ],
      deliveryFee: 15,
      deliveryType: 'DELIVERY',
      tip: 20,
      discount: 50,
    });

    expect(totals.subtotal).toBe(485);
    expect(totals.deliveryFee).toBe(15);
    expect(totals.serviceFee).toBe(24.25); // 485 * 0.05
    expect(totals.tax).toBe(38.8);         // 485 * 0.08
    expect(totals.tip).toBe(20);
    expect(totals.discount).toBe(50);
    expect(totals.total).toBe(533.05);     // 485 + 15 + 24.25 + 38.80 + 20 - 50
  });

  it('waives delivery fee automatically for PICKUP orders', () => {
    const totals = calculateRestaurantOrderTotals({
      items: [{ unitPrice: 100, optionsPriceAdd: 0, quantity: 1 }],
      deliveryFee: 25,
      deliveryType: 'PICKUP',
      tip: 0,
      discount: 0,
    });

    expect(totals.deliveryFee).toBe(0);
    expect(totals.serviceFee).toBe(5);
    expect(totals.tax).toBe(8);
    expect(totals.total).toBe(113);
  });

  it('caps discount at subtotal and never produces negative totals', () => {
    const totals = calculateRestaurantOrderTotals({
      items: [{ unitPrice: 40, optionsPriceAdd: 0, quantity: 1 }],
      deliveryFee: 0,
      deliveryType: 'PICKUP',
      tip: 0,
      discount: 999,
    });

    expect(totals.discount).toBe(40);
    expect(totals.total).toBeGreaterThanOrEqual(0);
  });

  it('enforces minimum order amount for regular DELIVERY orders but skips it for PICKUP or rescue-only orders', () => {
    expect(
      validateMinimumOrder({
        subtotal: 70,
        minimumOrderAmount: 100,
        deliveryType: 'DELIVERY',
        isRescueOnly: false,
      })
    ).toEqual({ valid: false, shortfall: 30 });

    expect(
      validateMinimumOrder({
        subtotal: 70,
        minimumOrderAmount: 100,
        deliveryType: 'PICKUP',
        isRescueOnly: false,
      })
    ).toEqual({ valid: true, shortfall: 0 });

    expect(
      validateMinimumOrder({
        subtotal: 70,
        minimumOrderAmount: 100,
        deliveryType: 'DELIVERY',
        isRescueOnly: true,
      })
    ).toEqual({ valid: true, shortfall: 0 });
  });

  it('splits a cart-wide coupon discount proportionally across multi-restaurant orders without losing cents', () => {
    const shares = allocateCouponDiscountAcrossOrders([100, 200], 30);
    expect(shares).toEqual([10, 20]);

    const oddShares = allocateCouponDiscountAcrossOrders([100, 100, 100], 10);
    const sum = Math.round(oddShares.reduce((a, b) => a + b, 0) * 100) / 100;
    expect(sum).toBe(10);
  });
});
