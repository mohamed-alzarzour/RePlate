// Server-Verified Multi-Restaurant Transactional Checkout API (Cash + Real Stripe PaymentIntents)
// Computes ALL prices, options, offers, coupons, fees, and stock exclusively from PostgreSQL.
import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { DeliveryType, PaymentMethod, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendOrderConfirmationEmail } from '@/lib/email';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import {
  allocateCouponDiscountAcrossOrders,
  calculateRestaurantOrderTotals,
  validateMinimumOrder,
} from '@/lib/checkout-calculator';
import { paymentService, PaymentConfigurationError } from '@/lib/payment';
import { releaseOrderInventory } from '@/lib/services/order-inventory';
import { emitOrderEvent } from '@/lib/services/order-status';
import { isDeliveryInRestaurantCity, normalizeCityName } from '@/lib/city-match';
import { getPresetCitiesForRegion } from '@/lib/admin-hierarchy';
import {
  isRestaurantClosedEarly,
  isRestaurantOpenNow,
  isRestaurantWaitingForManualOpen,
} from '@/lib/search-params';
import {
  hasValidGpsCoords,
  haversineDistanceKm,
  resolveDeliveryFeeForDistance,
} from '@/lib/delivery-pricing';
import { getEffectivePricingRuleForRestaurant } from '@/lib/delivery-pricing-server';
import { formatMoney, isStripeCardCurrencySupported, normalizeCurrencyCode } from '@/lib/currency';
import { getPlatformSettings } from '@/lib/system-settings';

const checkoutItemSchema = z.object({
  menuItemId: z.string().min(1, 'Menu item ID is required'),
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  nightlyRescueItemId: z.string().min(1).optional().nullable(),
  quantity: z.number().int('Quantity must be a whole number').min(1).max(50),
  selectedChoiceIds: z.array(z.string().min(1)).max(20).optional(),
  specialInstructions: z.string().trim().max(300).optional().nullable(),
});

const checkoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, 'Cart cannot be empty').max(50),
  deliveryType: z.nativeEnum(DeliveryType).default('DELIVERY'),
  deliveryAddress: z.string().trim().max(300).optional().nullable(),
  deliveryApartment: z.string().trim().max(100).optional().nullable(),
  deliveryCity: z.string().trim().max(80).optional().nullable(),
  deliveryLatitude: z.number().min(-90).max(90).optional().nullable(),
  deliveryLongitude: z.number().min(-180).max(180).optional().nullable(),
  deliveryInstructions: z.string().trim().max(500).optional().nullable(),
  paymentMethod: z.nativeEnum(PaymentMethod).default('CASH'),
  couponCode: z.string().trim().max(32).optional().nullable(),
  tip: z.number().min(0).max(1000).default(0),
});

class CheckoutBusinessError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = 'CheckoutBusinessError';
  }
}

function generateOrderNumber(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RP-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function generatePickupCode(): string {
  const num = crypto.randomInt(100000, 999999);
  return `RP-${num}`;
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(request, session.user.id);
    const rl = await checkRateLimit({
      key: `checkout:${session.user.id}:${ip}`,
      limit: 10,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many checkout attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    const platformSettings = await getPlatformSettings();
    if (platformSettings.maintenanceMode || !platformSettings.checkoutEnabled) {
      return NextResponse.json(
        {
          error: platformSettings.maintenanceMode
            ? platformSettings.maintenanceMessage
            : 'Checkout is temporarily paused by platform administrators. Please try again shortly.',
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid checkout payload' },
        { status: 400 }
      );
    }

    const payload = parsed.data;
    const SUPPORTED_PAYMENT_METHODS = new Set<PaymentMethod>(['CASH', 'CREDIT_CARD', 'DEBIT_CARD']);
    if (!SUPPORTED_PAYMENT_METHODS.has(payload.paymentMethod)) {
      return NextResponse.json(
        {
          error: `${payload.paymentMethod.replace(/_/g, ' ')} is not enabled yet. Please choose Cash or Card.`,
        },
        { status: 400 }
      );
    }

    const rawIdempotencyKey =
      request.headers.get('idempotency-key')?.trim() ||
      request.headers.get('x-idempotency-key')?.trim() ||
      null;
    const idempotencyKey =
      rawIdempotencyKey && rawIdempotencyKey.length >= 6 && rawIdempotencyKey.length <= 128
        ? rawIdempotencyKey
        : null;

    if (idempotencyKey) {
      const orderGroupDelegate = prisma.orderGroup as
        | { findFirst?: typeof prisma.orderGroup.findFirst }
        | undefined;
      if (orderGroupDelegate?.findFirst) {
        const existingGroup = await orderGroupDelegate.findFirst({
          where: { idempotencyKey, customerId: session.user.id },
          include: {
            orders: {
              select: {
                id: true,
                orderNumber: true,
                paymentIntentId: true,
                paymentStatus: true,
                total: true,
              },
            },
          },
        });
        if (existingGroup && existingGroup.status !== 'CANCELLED' && existingGroup.orders.length > 0) {
          return NextResponse.json({
            success: true,
            deduplicated: true,
            requiresPaymentAction: false,
            message: 'Checkout already processed for this request.',
            orderGroupId: existingGroup.id,
            total: existingGroup.totalAmount,
            orderCount: existingGroup.orders.length,
            orderNumbers: existingGroup.orders.map((o) => o.orderNumber),
            orderIds: existingGroup.orders.map((o) => o.id),
            pickupCodes: [],
          });
        }
      }
    }

    const isCardPayment =
      payload.paymentMethod === 'CREDIT_CARD' || payload.paymentMethod === 'DEBIT_CARD';

    // Fail fast BEFORE reserving inventory if card payment is chosen without Stripe configured
    if (isCardPayment && !paymentService.isConfigured()) {
      return NextResponse.json(
        {
          error:
            'Online card payments are currently unavailable. Please choose Cash on Delivery or configure Stripe API keys.',
        },
        { status: 503 }
      );
    }

    if (
      payload.deliveryType === 'DELIVERY' &&
      (!payload.deliveryAddress || payload.deliveryAddress.length < 4)
    ) {
      return NextResponse.json(
        { error: 'A valid delivery address is required for delivery orders' },
        { status: 400 }
      );
    }

    // Require a verified phone number before allowing order placement
    const customerRecord = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { phone: true, phoneVerified: true, isActive: true },
    });
    if (!customerRecord || !customerRecord.isActive) {
      return NextResponse.json({ error: 'Account not found or inactive.' }, { status: 403 });
    }
    if (!customerRecord.phone || !customerRecord.phoneVerified) {
      return NextResponse.json(
        {
          error: 'Please verify your phone number before placing an order.',
          code: 'PHONE_VERIFICATION_REQUIRED',
        },
        { status: 403 }
      );
    }

    // Group requested cart items by restaurant
    const groupedByRestaurant = new Map<string, typeof payload.items>();
    for (const item of payload.items) {
      const existing = groupedByRestaurant.get(item.restaurantId) ?? [];
      existing.push(item);
      groupedByRestaurant.set(item.restaurantId, existing);
    }

    const restaurantIds = Array.from(groupedByRestaurant.keys());
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      interface VerifiedLine {
        menuItemId: string;
        nightlyRescueItemId: string | null;
        name: string;
        quantity: number;
        unitPrice: number;
        optionsPriceAdd: number;
        totalPrice: number;
        selectedOptions: Array<{
          optionId: string;
          optionName: string;
          choiceId: string;
          choiceName: string;
          priceAdd: number;
        }>;
        specialInstructions: string | null;
      }

      interface PreparedRestaurantOrder {
        restaurantId: string;
        restaurantName: string;
        restaurantOwnerId: string;
        restaurantCity: string;
        restaurantCountry: string;
        deliveryFee: number;
        currency: string;
        serviceFeeRate: number;
        taxRate: number;
        minimumOrderAmount: number;
        lines: VerifiedLine[];
        subtotal: number;
        isRescueOrder: boolean;
        isRescueOnly: boolean;
      }

      const preparedOrders: PreparedRestaurantOrder[] = [];

      // 1. Verify every restaurant, menu item, option choice, rescue item, and reserve stock atomically
      for (const restaurantId of restaurantIds) {
        const restaurant = await tx.restaurant.findUnique({
          where: { id: restaurantId },
          select: {
            id: true,
            name: true,
            ownerId: true,
            city: true,
            country: true,
            timezone: true,
            latitude: true,
            longitude: true,
            isActive: true,
            isApproved: true,
            closedEarlyUntil: true,
            closedEarlyReason: true,
            autoOpenEnabled: true,
            manualOpenDate: true,
            deliveryFee: true,
            minimumOrderAmount: true,
            paymentMethods: true,
            operatingHours: {
              select: {
                dayOfWeek: true,
                openTime: true,
                closeTime: true,
                isClosed: true,
              },
            },
          },
        });

        if (!restaurant || !restaurant.isActive || !restaurant.isApproved) {
          throw new CheckoutBusinessError(
            'One or more selected restaurants are not currently available.'
          );
        }

        // Resolve regional pricing, currency, tax/service fee rates, and timezone for ALL fulfillment types
        const pricingRule = await getEffectivePricingRuleForRestaurant({
          city: restaurant.city,
          country: restaurant.country,
        });
        const effectiveTimezone = restaurant.timezone || pricingRule.timezone || 'Europe/Istanbul';

        if (isRestaurantClosedEarly(restaurant.closedEarlyUntil, now)) {
          throw new CheckoutBusinessError(
            `${restaurant.name} has closed early for today and is not accepting orders right now.`,
            400
          );
        }

        const openingMode = {
          autoOpenEnabled: restaurant.autoOpenEnabled,
          manualOpenDate: restaurant.manualOpenDate,
        };

        if (isRestaurantWaitingForManualOpen(openingMode, now, effectiveTimezone)) {
          throw new CheckoutBusinessError(
            `${restaurant.name} has not opened for today yet. Please check back once the store opens.`,
            400
          );
        }

        if (
          Array.isArray(restaurant.operatingHours) &&
          restaurant.operatingHours.length > 0 &&
          !isRestaurantOpenNow(
            restaurant.operatingHours,
            now,
            restaurant.closedEarlyUntil,
            effectiveTimezone,
            openingMode
          )
        ) {
          throw new CheckoutBusinessError(
            `${restaurant.name} is currently closed according to its operating hours.`,
            400
          );
        }

        if (
          Array.isArray(restaurant.paymentMethods) &&
          restaurant.paymentMethods.length > 0 &&
          !restaurant.paymentMethods.includes(payload.paymentMethod)
        ) {
          throw new CheckoutBusinessError(
            `${restaurant.name} does not accept ${payload.paymentMethod.replace(/_/g, ' ').toLowerCase()} payments.`,
            400
          );
        }

        if (restaurant.ownerId === session.user.id) {
          throw new CheckoutBusinessError(
            `You cannot place an order from your own restaurant (${restaurant.name}).`,
            403
          );
        }

        // Enforce same-city delivery: customer can only order delivery from restaurants in their city
        if (payload.deliveryType === 'DELIVERY') {
          const inSameCity = isDeliveryInRestaurantCity({
            deliveryCity: payload.deliveryCity,
            deliveryAddress: payload.deliveryAddress,
            restaurantCity: restaurant.city,
          });
          if (!inSameCity) {
            const customerCityLabel = payload.deliveryCity?.trim() || 'your selected address';
            throw new CheckoutBusinessError(
              `You can only order delivery from restaurants in the same city. ${restaurant.name} is located in ${restaurant.city}, while your delivery address is in ${customerCityLabel}.`,
              400
            );
          }
        }

        const activeOffers = await tx.offer.findMany({
          where: {
            OR: [
              { restaurantId },
              {
                restaurantId: null,
                region: { equals: pricingRule.region, mode: 'insensitive' },
              },
            ],
            isActive: true,
            startDate: { lte: now },
            endDate: { gte: now },
          },
          select: { menuItemId: true, discountPercentage: true },
        });

        const restaurantItems = groupedByRestaurant.get(restaurantId)!;
        const verifiedLines: VerifiedLine[] = [];
        let hasRescueItem = false;
        let hasRegularItem = false;

        for (const item of restaurantItems) {
          const menuItem = await tx.menuItem.findFirst({
            where: {
              id: item.menuItemId,
              restaurantId,
              isVisible: true,
              approvalStatus: 'APPROVED',
            },
            select: {
              id: true,
              name: true,
              price: true,
              isAvailable: true,
              maxDailyQuantity: true,
              soldCount: true,
            },
          });

          if (!menuItem) {
            throw new CheckoutBusinessError('One of the selected menu items is no longer available.');
          }
          if (!menuItem.isAvailable) {
            throw new CheckoutBusinessError(`${menuItem.name} is currently unavailable.`);
          }

          let unitPrice = menuItem.price;
          let resolvedRescueId: string | null = null;
          let optionsPriceAdd = 0;
          let selectedOptionsSnapshot: VerifiedLine['selectedOptions'] = [];

          if (item.nightlyRescueItemId) {
            const rescueItem = await tx.nightlyRescueItem.findFirst({
              where: {
                id: item.nightlyRescueItemId,
                restaurantId,
                menuItemId: menuItem.id,
                status: 'ACTIVE',
                listingEndTime: { gt: now },
              },
              select: {
                id: true,
                rescuePrice: true,
                quantityAvailable: true,
                quantityClaimed: true,
              },
            });

            if (!rescueItem) {
              throw new CheckoutBusinessError(
                `Rescue deal for ${menuItem.name} has expired or is no longer active.`
              );
            }

            const remainingRescue = rescueItem.quantityAvailable - rescueItem.quantityClaimed;
            if (remainingRescue < item.quantity) {
              throw new CheckoutBusinessError(
                `Only ${Math.max(0, remainingRescue)} rescue portion(s) of ${menuItem.name} left.`
              );
            }

            const updatedRescue = await tx.nightlyRescueItem.updateMany({
              where: {
                id: rescueItem.id,
                status: 'ACTIVE',
                quantityClaimed: { lte: rescueItem.quantityAvailable - item.quantity },
              },
              data: { quantityClaimed: { increment: item.quantity } },
            });

            if (updatedRescue.count === 0) {
              throw new CheckoutBusinessError(
                `Rescue deal for ${menuItem.name} just sold out. Please refresh your cart.`
              );
            }

            if (rescueItem.quantityClaimed + item.quantity >= rescueItem.quantityAvailable) {
              await tx.nightlyRescueItem.update({
                where: { id: rescueItem.id },
                data: { status: 'SOLD_OUT' },
              });
            }

            unitPrice = rescueItem.rescuePrice;
            resolvedRescueId = rescueItem.id;
            hasRescueItem = true;
          } else {
            hasRegularItem = true;

            if (menuItem.maxDailyQuantity !== null) {
              const stockUpdate = await tx.menuItem.updateMany({
                where: {
                  id: menuItem.id,
                  soldCount: { lte: menuItem.maxDailyQuantity - item.quantity },
                },
                data: { soldCount: { increment: item.quantity } },
              });

              if (stockUpdate.count === 0) {
                const remaining = Math.max(0, menuItem.maxDailyQuantity - menuItem.soldCount);
                throw new CheckoutBusinessError(
                  `${menuItem.name} is out of stock. Only ${remaining} remaining today.`
                );
              }
            }

            const matchingOffer = activeOffers
              .filter((o) => o.menuItemId === null || o.menuItemId === menuItem.id)
              .sort((a, b) => b.discountPercentage - a.discountPercentage)[0];
            if (matchingOffer && matchingOffer.discountPercentage > 0) {
              unitPrice =
                Math.round(menuItem.price * (1 - matchingOffer.discountPercentage / 100) * 100) /
                100;
            }

            if (item.selectedChoiceIds && item.selectedChoiceIds.length > 0) {
              const uniqueIds = Array.from(new Set(item.selectedChoiceIds));
              const choices = await tx.menuItemOptionChoice.findMany({
                where: {
                  id: { in: uniqueIds },
                  option: { menuItemId: menuItem.id },
                },
                include: {
                  option: { select: { id: true, name: true } },
                },
              });

              selectedOptionsSnapshot = choices.map((c) => ({
                optionId: c.option.id,
                optionName: c.option.name,
                choiceId: c.id,
                choiceName: c.name,
                priceAdd: c.priceAdd,
              }));
              optionsPriceAdd = choices.reduce((sum, c) => sum + c.priceAdd, 0);
            }

            // Enforce required MenuItemOption groups (isRequired / minSelect / maxSelect)
            const menuItemOptionDelegate = tx.menuItemOption as
              | { findMany?: typeof tx.menuItemOption.findMany }
              | undefined;
            if (menuItemOptionDelegate?.findMany) {
              const itemOptions = await menuItemOptionDelegate.findMany({
                where: { menuItemId: menuItem.id },
                select: {
                  id: true,
                  name: true,
                  isRequired: true,
                  minSelect: true,
                  maxSelect: true,
                },
              });
              if (Array.isArray(itemOptions) && itemOptions.length > 0) {
                for (const opt of itemOptions) {
                  const selectedCount = selectedOptionsSnapshot.filter(
                    (c) => c.optionId === opt.id
                  ).length;
                  const minRequired = opt.isRequired
                    ? Math.max(1, opt.minSelect ?? 1)
                    : (opt.minSelect ?? 0);
                  if (selectedCount < minRequired) {
                    throw new CheckoutBusinessError(
                      `Please select at least ${minRequired} option(s) for "${opt.name}" on ${menuItem.name}.`,
                      400
                    );
                  }
                  if (
                    opt.maxSelect !== null &&
                    opt.maxSelect !== undefined &&
                    selectedCount > opt.maxSelect
                  ) {
                    throw new CheckoutBusinessError(
                      `You can select at most ${opt.maxSelect} option(s) for "${opt.name}" on ${menuItem.name}.`,
                      400
                    );
                  }
                }
              }
            }
          }

          const lineTotal =
            Math.round((unitPrice + optionsPriceAdd) * item.quantity * 100) / 100;

          verifiedLines.push({
            menuItemId: menuItem.id,
            nightlyRescueItemId: resolvedRescueId,
            name: menuItem.name,
            quantity: item.quantity,
            unitPrice: Math.round((unitPrice + optionsPriceAdd) * 100) / 100,
            optionsPriceAdd,
            totalPrice: lineTotal,
            selectedOptions: selectedOptionsSnapshot,
            specialInstructions: item.specialInstructions || null,
          });
        }

        const subtotal =
          Math.round(verifiedLines.reduce((sum, l) => sum + l.totalPrice, 0) * 100) / 100;
        const isRescueOnly = hasRescueItem && !hasRegularItem;
        const resolvedCurrency = normalizeCurrencyCode(pricingRule.currencyCode || 'TRY');
        const effectiveMinOrderAmount = Math.max(
          restaurant.minimumOrderAmount,
          pricingRule.minOrderFloor ?? 0
        );

        const minCheck = validateMinimumOrder({
          subtotal,
          minimumOrderAmount: effectiveMinOrderAmount,
          deliveryType: payload.deliveryType,
          isRescueOnly,
        });
        if (!minCheck.valid) {
          throw new CheckoutBusinessError(
            `${restaurant.name} requires a minimum order of ${formatMoney(effectiveMinOrderAmount, resolvedCurrency)} (add ${formatMoney(minCheck.shortfall, resolvedCurrency)} more).`
          );
        }

        // Resolve authoritative delivery fee using regional distance tiers when both GPS coordinates exist
        let resolvedDeliveryFee = restaurant.deliveryFee;
        if (
          payload.deliveryType === 'DELIVERY' &&
          hasValidGpsCoords(restaurant.latitude, restaurant.longitude) &&
          hasValidGpsCoords(payload.deliveryLatitude, payload.deliveryLongitude)
        ) {
          const distanceKm = haversineDistanceKm(
            restaurant.latitude,
            restaurant.longitude,
            payload.deliveryLatitude!,
            payload.deliveryLongitude!
          );
          const feeResolution = resolveDeliveryFeeForDistance({
            distanceKm,
            rule: pricingRule,
            deliveryType: payload.deliveryType,
            fallbackFee: restaurant.deliveryFee,
          });
          if (feeResolution.outOfRange) {
            throw new CheckoutBusinessError(
              `${restaurant.name} is ${distanceKm.toFixed(1)} km away, which exceeds the maximum delivery distance (${pricingRule.maxDistanceKm} km) for ${restaurant.city}. Switch to Pickup or choose a closer address.`,
              400
            );
          }
          resolvedDeliveryFee = feeResolution.fee;
        }

        preparedOrders.push({
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          restaurantOwnerId: restaurant.ownerId,
          restaurantCity: restaurant.city,
          restaurantCountry: restaurant.country || 'Turkey',
          deliveryFee: resolvedDeliveryFee,
          currency: resolvedCurrency,
          serviceFeeRate: pricingRule.serviceFeeRate ?? 0.05,
          taxRate: pricingRule.taxRate ?? 0.08,
          minimumOrderAmount: effectiveMinOrderAmount,
          lines: verifiedLines,
          subtotal,
          isRescueOrder: hasRescueItem,
          isRescueOnly,
        });
      }

      // Enforce single currency per checkout basket and Stripe card currency compatibility
      const uniqueCurrencies = Array.from(new Set(preparedOrders.map((p) => p.currency)));
      if (uniqueCurrencies.length > 1) {
        throw new CheckoutBusinessError(
          `Your cart contains restaurants using mixed currencies (${uniqueCurrencies.join(', ')}). Please place separate orders for restaurants in the same currency.`,
          400
        );
      }
      const basketCurrency = uniqueCurrencies[0] || 'TRY';
      if (isCardPayment && !isStripeCardCurrencySupported(basketCurrency)) {
        throw new CheckoutBusinessError(
          `Online card payments are not supported for ${basketCurrency}. Please switch to Cash on Delivery or Pickup.`,
          400
        );
      }

      // 2. Validate & apply optional Coupon atomically
      const grandSubtotal =
        Math.round(preparedOrders.reduce((s, o) => s + o.subtotal, 0) * 100) / 100;
      let appliedCoupon: { id: string; code: string; usageLimit: number | null } | null = null;
      let totalCouponDiscount = 0;

      if (payload.couponCode && payload.couponCode.trim().length > 0) {
        const normalizedCode = payload.couponCode.trim().toUpperCase();
        const coupon = await tx.coupon.findUnique({ where: { code: normalizedCode } });
        if (!coupon || !coupon.isActive) {
          throw new CheckoutBusinessError('Invalid or inactive coupon code.');
        }
        if (now > coupon.expirationDate) {
          throw new CheckoutBusinessError('This coupon has expired.');
        }
        if (coupon.region) {
          const scopeNorm = normalizeCityName(coupon.region);
          const presetCities = getPresetCitiesForRegion(coupon.region).map((c) =>
            normalizeCityName(c)
          );
          const anyOutsideRegion = preparedOrders.some((prep) => {
            const cityNorm = normalizeCityName(prep.restaurantCity);
            const countryNorm = normalizeCityName(prep.restaurantCountry);
            return (
              cityNorm !== scopeNorm &&
              countryNorm !== scopeNorm &&
              !presetCities.includes(cityNorm)
            );
          });
          if (anyOutsideRegion) {
            throw new CheckoutBusinessError(
              `Coupon ${coupon.code} is only valid in the ${coupon.region} region.`
            );
          }
        }
        if (coupon.currency) {
          const requiredCurrency = coupon.currency.trim().toUpperCase();
          const anyWrongCurrency = preparedOrders.some(
            (prep) => (prep.currency || 'TRY').toUpperCase() !== requiredCurrency
          );
          if (anyWrongCurrency) {
            throw new CheckoutBusinessError(
              `Coupon ${coupon.code} is only valid for ${requiredCurrency} orders.`
            );
          }
        }
        if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
          throw new CheckoutBusinessError('This coupon has reached its redemption limit.');
        }
        const userUses = await tx.couponUsage.count({
          where: { couponId: coupon.id, userId: session.user.id },
        });
        if (userUses >= coupon.maxUsesPerUser) {
          throw new CheckoutBusinessError('You have already used this coupon.');
        }
        if (coupon.minOrderAmount !== null && grandSubtotal < coupon.minOrderAmount) {
          throw new CheckoutBusinessError(
            `Coupon ${coupon.code} requires a minimum subtotal of ₺${coupon.minOrderAmount.toFixed(2)}.`
          );
        }

        totalCouponDiscount =
          coupon.discountType === 'PERCENT'
            ? Math.round(grandSubtotal * (coupon.value / 100) * 100) / 100
            : Math.min(coupon.value, grandSubtotal);
        appliedCoupon = { id: coupon.id, code: coupon.code, usageLimit: coupon.usageLimit };
      }

      const discountShares = allocateCouponDiscountAcrossOrders(
        preparedOrders.map((o) => o.subtotal),
        totalCouponDiscount
      );
      const tipPerOrder =
        preparedOrders.length > 0
          ? Math.round((payload.tip / preparedOrders.length) * 100) / 100
          : 0;

      const pricedOrders = preparedOrders.map((prep, idx) => {
        const breakdown = calculateRestaurantOrderTotals({
          items: prep.lines.map((l) => ({
            unitPrice: l.unitPrice,
            optionsPriceAdd: 0,
            quantity: l.quantity,
          })),
          deliveryFee: prep.deliveryFee,
          deliveryType: payload.deliveryType,
          tip: idx === 0 ? payload.tip - tipPerOrder * (preparedOrders.length - 1) : tipPerOrder,
          discount: discountShares[idx] ?? 0,
          serviceFeeRate: prep.serviceFeeRate,
          taxRate: prep.taxRate,
        });
        return { prep, breakdown };
      });

      const grandTotal =
        Math.round(pricedOrders.reduce((s, o) => s + o.breakdown.total, 0) * 100) / 100;

      // 3. Create OrderGroup linking multi-restaurant orders
      const orderGroup = await tx.orderGroup.create({
        data: {
          customerId: session.user.id,
          totalAmount: grandTotal,
          status: 'PENDING',
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      });

      const orderNumbers: string[] = [];
      const orderIds: string[] = [];
      const pickupCodes: string[] = [];
      const createdOrderSummaries: Array<{
        orderId: string;
        orderNumber: string;
        restaurantId: string;
        total: number;
        items: Array<{ menuItemId: string; nightlyRescueItemId: string | null; quantity: number }>;
      }> = [];
      const emailPayloads: Array<{
        customerName: string;
        orderNumber: string;
        orderId: string;
        restaurantName: string;
        items: { name: string; quantity: number; price: number }[];
        subtotal: number;
        deliveryFee: number;
        serviceFee: number;
        tax: number;
        tip: number;
        discount: number;
        total: number;
        currency?: string;
        handoffPin?: string | null;
        deliveryAddress: string;
      }> = [];

      const displayAddress =
        payload.deliveryType === 'PICKUP'
          ? 'Self Pickup at Restaurant'
          : [payload.deliveryAddress, payload.deliveryApartment, payload.deliveryCity]
              .filter(Boolean)
              .join(', ');

      // 4. Persist each restaurant Order, OrderItems, RescueClaims, and CASH Notifications
      for (const { prep, breakdown } of pricedOrders) {
        const orderNumber = generateOrderNumber();
        // Single 6-digit handoff PIN per rescue order shared by all claims in that order
        const orderHandoffPin = prep.isRescueOrder ? generatePickupCode() : null;

        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: session.user.id,
            orderGroupId: orderGroup.id,
            restaurantId: prep.restaurantId,
            status: 'PENDING',
            subtotal: breakdown.subtotal,
            deliveryFee: breakdown.deliveryFee,
            serviceFee: breakdown.serviceFee,
            tax: breakdown.tax,
            tip: breakdown.tip,
            discount: breakdown.discount,
            couponId: appliedCoupon?.id ?? null,
            couponCode: appliedCoupon?.code ?? null,
            total: breakdown.total,
            currency: prep.currency || 'TRY',
            deliveryType: payload.deliveryType,
            deliveryAddress:
              payload.deliveryType === 'PICKUP' ? 'Self Pickup' : payload.deliveryAddress,
            deliveryApartment: payload.deliveryApartment || null,
            deliveryCity: payload.deliveryCity || prep.restaurantCity,
            deliveryLatitude: payload.deliveryLatitude ?? null,
            deliveryLongitude: payload.deliveryLongitude ?? null,
            deliveryInstructions: payload.deliveryInstructions || null,
            paymentMethod: payload.paymentMethod,
            paymentStatus: isCardPayment ? 'PROCESSING' : 'PENDING',
            isRescueOrder: prep.isRescueOrder,
            handoffPin: orderHandoffPin,
            items: {
              create: prep.lines.map((line) => ({
                menuItemId: line.menuItemId,
                nightlyRescueItemId: line.nightlyRescueItemId,
                name: line.name,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                totalPrice: line.totalPrice,
                selectedOptions:
                  line.selectedOptions.length > 0
                    ? (line.selectedOptions as Prisma.InputJsonValue)
                    : undefined,
                specialInstructions: line.specialInstructions,
              })),
            },
            statusHistory: {
              create: {
                status: 'PENDING',
                note: isCardPayment
                  ? `Order created — awaiting online card payment (${payload.deliveryType.toLowerCase()})`
                  : `Order placed (${payload.deliveryType.toLowerCase()}, cash)`,
                changedBy: session.user.id,
              },
            },
          },
        });

        for (const line of prep.lines) {
          if (line.nightlyRescueItemId) {
            await tx.nightlyRescueClaim.create({
              data: {
                rescueItemId: line.nightlyRescueItemId,
                userId: session.user.id,
                orderId: order.id,
                pickupCode: orderHandoffPin,
                quantity: line.quantity,
                totalPrice: line.totalPrice,
                status: isCardPayment ? 'PENDING' : 'CONFIRMED',
              },
            });
          }
        }
        // Only reveal pickup/handoff PIN immediately for CASH orders; card orders withhold until Stripe confirms payment
        if (orderHandoffPin && !isCardPayment) {
          pickupCodes.push(orderHandoffPin);
        }

        // Only notify kitchen immediately for CASH orders; card orders notify upon Stripe webhook confirmation
        if (!isCardPayment) {
            await tx.notification.create({
            data: {
              userId: prep.restaurantOwnerId,
              type: 'ORDER_UPDATE',
              title: `New Order ${orderNumber}`,
              message: `${session.user.name || 'A customer'} placed a ${formatMoney(breakdown.total, prep.currency)} ${payload.deliveryType.toLowerCase()} order.`,
              region: prep.restaurantCity,
              data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
            },
          });
        }

        orderNumbers.push(orderNumber);
        orderIds.push(order.id);
        createdOrderSummaries.push({
          orderId: order.id,
          orderNumber,
          restaurantId: prep.restaurantId,
          total: breakdown.total,
          items: prep.lines.map((l) => ({
            menuItemId: l.menuItemId,
            nightlyRescueItemId: l.nightlyRescueItemId,
            quantity: l.quantity,
          })),
        });
        emailPayloads.push({
          customerName: session.user.name || 'Customer',
          orderNumber,
          orderId: order.id,
          restaurantName: prep.restaurantName,
          items: prep.lines.map((l) => ({
            name:
              l.selectedOptions.length > 0
                ? `${l.name} (${l.selectedOptions.map((o) => o.choiceName).join(', ')})`
                : l.name,
            quantity: l.quantity,
            price: l.totalPrice,
          })),
          subtotal: breakdown.subtotal,
          deliveryFee: breakdown.deliveryFee,
          serviceFee: breakdown.serviceFee,
          tax: breakdown.tax,
          tip: breakdown.tip,
          discount: breakdown.discount,
          total: breakdown.total,
          currency: prep.currency,
          handoffPin: !isCardPayment ? orderHandoffPin : null,
          deliveryAddress: displayAddress,
        });
      }

      // 5. Record coupon redemption atomically
      if (appliedCoupon) {
        if (appliedCoupon.usageLimit !== null) {
          const updatedCoupon = await tx.coupon.updateMany({
            where: {
              id: appliedCoupon.id,
              isActive: true,
              usedCount: { lt: appliedCoupon.usageLimit },
            },
            data: { usedCount: { increment: 1 } },
          });
          if (updatedCoupon.count === 0) {
            throw new CheckoutBusinessError('This coupon has reached its redemption limit.');
          }
        } else {
          await tx.coupon.update({
            where: { id: appliedCoupon.id },
            data: { usedCount: { increment: 1 } },
          });
        }
        await tx.couponUsage.create({
          data: {
            couponId: appliedCoupon.id,
            userId: session.user.id,
            orderId: orderIds[0] ?? null,
          },
        });
      }

      return {
        orderGroupId: orderGroup.id,
        appliedCouponId: appliedCoupon?.id ?? null,
        currency: basketCurrency,
        grandTotal,
        orderNumbers,
        orderIds,
        pickupCodes,
        createdOrderSummaries,
        emailPayloads,
      };
    });

    // 6. Card orders: create real Stripe PaymentIntent & bind paymentIntentId to all orders in group
    if (isCardPayment) {
      try {
        const intent = await paymentService.createPaymentIntent({
          amountTry: result.grandTotal,
          currency: result.currency.toLowerCase(),
          customerEmail: session.user.email,
          metadata: {
            orderGroupId: result.orderGroupId,
            orderIds: result.orderIds.join(','),
            customerId: session.user.id,
          },
          idempotencyKey: `checkout-${result.orderGroupId}`,
        });

        await prisma.$transaction(async (tx) => {
          await tx.order.updateMany({
            where: { id: { in: result.orderIds } },
            data: { paymentIntentId: intent.paymentIntentId },
          });

          for (const summary of result.createdOrderSummaries) {
            await tx.payment.create({
              data: {
                orderId: summary.orderId,
                provider: 'STRIPE',
                externalId: intent.paymentIntentId,
                amount: summary.total,
                currency: result.currency,
                status: 'PROCESSING',
                metadata: { orderGroupId: result.orderGroupId },
              },
            });
          }
        });

        return NextResponse.json({
          success: true,
          requiresPaymentAction: true,
          clientSecret: intent.clientSecret,
          paymentIntentId: intent.paymentIntentId,
          orderGroupId: result.orderGroupId,
          currency: result.currency,
          total: result.grandTotal,
          orderCount: restaurantIds.length,
          orderNumbers: result.orderNumbers,
          orderIds: result.orderIds,
          // Never expose handoff PIN while card payment is still PROCESSING
          pickupCodes: [],
        });
      } catch (stripeErr) {
        // Roll back created unpaid orders & restore reserved inventory and coupon usage cleanly
        await prisma
          .$transaction(async (tx) => {
            for (const summary of result.createdOrderSummaries) {
              await releaseOrderInventory(
                tx,
                summary.orderId,
                summary.items,
                'Stripe PaymentIntent creation failed',
                now,
                { couponId: result.appliedCouponId }
              );
            }
            await tx.order.updateMany({
              where: { id: { in: result.orderIds } },
              data: {
                status: 'CANCELLED',
                paymentStatus: 'FAILED',
                cancelledAt: now,
                cancellationReason: 'Payment initialization failed',
              },
            });
            const orderGroupDelegate = tx.orderGroup as
              | { update?: typeof tx.orderGroup.update }
              | undefined;
            if (orderGroupDelegate?.update) {
              await orderGroupDelegate.update({
                where: { id: result.orderGroupId },
                data: { status: 'CANCELLED' },
              });
            }
          })
          .catch((rollbackErr) => {
            console.error('[Checkout Rollback] Failed:', rollbackErr);
          });

        if (stripeErr instanceof PaymentConfigurationError) {
          return NextResponse.json({ error: stripeErr.message }, { status: 503 });
        }
        console.error(
          '[Checkout Stripe] PaymentIntent error:',
          stripeErr instanceof Error ? stripeErr.message : 'Unknown'
        );
        return NextResponse.json(
          { error: 'Unable to initialize card payment. Please try again or pay with cash.' },
          { status: 502 }
        );
      }
    }

    // 7. Cash orders: emit live SSE incoming-order event & send confirmation email
    const eventTs = new Date().toISOString();
    for (const summary of result.createdOrderSummaries) {
      emitOrderEvent({
        type: 'new_order',
        orderId: summary.orderId,
        orderNumber: summary.orderNumber,
        restaurantId: summary.restaurantId,
        total: summary.total,
        timestamp: eventTs,
      });
    }

    if (session.user.email) {
      for (const emailData of result.emailPayloads) {
        sendOrderConfirmationEmail(session.user.email, emailData).catch((err) => {
          console.error('[Checkout] Email failed:', err instanceof Error ? err.message : 'Unknown');
        });
      }
    }

    return NextResponse.json({
      success: true,
      requiresPaymentAction: false,
      message:
        restaurantIds.length > 1
          ? `Created ${restaurantIds.length} orders successfully`
          : 'Order created successfully',
      orderGroupId: result.orderGroupId,
      currency: result.currency,
      total: result.grandTotal,
      orderCount: restaurantIds.length,
      orderNumbers: result.orderNumbers,
      orderIds: result.orderIds,
      pickupCodes: result.pickupCodes,
    });
  } catch (error) {
    if (error instanceof CheckoutBusinessError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    // Handle concurrent double-click race on OrderGroup.idempotencyKey cleanly
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      const retryKey =
        request.headers.get('idempotency-key')?.trim() ||
        request.headers.get('x-idempotency-key')?.trim() ||
        null;
      if (retryKey) {
        const orderGroupDelegate = prisma.orderGroup as
          | { findFirst?: typeof prisma.orderGroup.findFirst }
          | undefined;
        const session = await auth().catch(() => null);
        if (session?.user?.id && orderGroupDelegate?.findFirst) {
          const existingGroup = await orderGroupDelegate.findFirst({
            where: { idempotencyKey: retryKey, customerId: session.user.id },
            include: {
              orders: { select: { id: true, orderNumber: true, total: true } },
            },
          });
          if (existingGroup && existingGroup.orders.length > 0) {
            return NextResponse.json({
              success: true,
              deduplicated: true,
              requiresPaymentAction: false,
              message: 'Checkout already processed for this request.',
              orderGroupId: existingGroup.id,
              total: existingGroup.totalAmount,
              orderCount: existingGroup.orders.length,
              orderNumbers: existingGroup.orders.map((o) => o.orderNumber),
              orderIds: existingGroup.orders.map((o) => o.id),
              pickupCodes: [],
            });
          }
        }
      }
    }
    console.error('[Checkout POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json(
      { error: 'Checkout failed. Please try again.' },
      { status: 500 }
    );
  }
}
