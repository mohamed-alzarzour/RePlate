export type FulfillmentType = 'DELIVERY' | 'PICKUP';

export interface PricedLineItem {
  unitPrice: number;
  optionsPriceAdd?: number;
  quantity: number;
}

export interface OrderPricingInput {
  items: PricedLineItem[];
  deliveryFee: number;
  deliveryType: FulfillmentType;
  tip?: number;
  discount?: number;
  serviceFeeRate?: number;
  taxRate?: number;
}

export interface OrderPricingBreakdown {
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  tax: number;
  tip: number;
  discount: number;
  total: number;
}

export const DEFAULT_SERVICE_FEE_RATE = 0.05;
export const DEFAULT_TAX_RATE = 0.08;

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateRestaurantOrderTotals(input: OrderPricingInput): OrderPricingBreakdown {
  const serviceFeeRate = input.serviceFeeRate ?? DEFAULT_SERVICE_FEE_RATE;
  const taxRate = input.taxRate ?? DEFAULT_TAX_RATE;

  const rawSubtotal = input.items.reduce((sum, item) => {
    const lineUnit = Math.max(0, item.unitPrice) + Math.max(0, item.optionsPriceAdd ?? 0);
    return sum + lineUnit * Math.max(0, item.quantity);
  }, 0);

  const subtotal = roundCurrency(rawSubtotal);
  const deliveryFee =
    input.deliveryType === 'PICKUP' ? 0 : roundCurrency(Math.max(0, input.deliveryFee));
  const serviceFee = roundCurrency(subtotal * serviceFeeRate);
  const tax = roundCurrency(subtotal * taxRate);
  const tip = roundCurrency(Math.max(0, input.tip ?? 0));
  const discount = roundCurrency(Math.min(subtotal, Math.max(0, input.discount ?? 0)));
  const total = roundCurrency(
    Math.max(0, subtotal + deliveryFee + serviceFee + tax + tip - discount)
  );

  return {
    subtotal,
    deliveryFee,
    serviceFee,
    tax,
    tip,
    discount,
    total,
  };
}

export function validateMinimumOrder(params: {
  subtotal: number;
  minimumOrderAmount: number;
  deliveryType: FulfillmentType;
  isRescueOnly?: boolean;
}): { valid: boolean; shortfall: number } {
  if (params.deliveryType === 'PICKUP' || params.isRescueOnly) {
    return { valid: true, shortfall: 0 };
  }
  const minAmt = Math.max(0, params.minimumOrderAmount);
  if (params.subtotal >= minAmt) {
    return { valid: true, shortfall: 0 };
  }
  return {
    valid: false,
    shortfall: roundCurrency(minAmt - params.subtotal),
  };
}

/**
 * Proportionally distribute a cart-wide coupon discount across multiple restaurant orders
 * so the sum of shares equals totalDiscount exactly down to the last kuruş.
 */
export function allocateCouponDiscountAcrossOrders(
  subtotals: number[],
  totalDiscount: number
): number[] {
  if (subtotals.length === 0) return [];
  const grandSubtotal = subtotals.reduce((sum, s) => sum + Math.max(0, s), 0);
  const clampedTotal = roundCurrency(Math.min(grandSubtotal, Math.max(0, totalDiscount)));
  if (grandSubtotal <= 0 || clampedTotal <= 0) {
    return subtotals.map(() => 0);
  }

  let remaining = clampedTotal;
  return subtotals.map((sub, idx) => {
    if (idx === subtotals.length - 1) {
      return roundCurrency(Math.min(sub, Math.max(0, remaining)));
    }
    const share = roundCurrency(Math.min(sub, (Math.max(0, sub) / grandSubtotal) * clampedTotal));
    remaining = roundCurrency(remaining - share);
    return share;
  });
}
