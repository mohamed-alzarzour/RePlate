// Shopping Cart & Server-Verified Checkout Page
'use client';

import { Suspense, useState, useMemo, useEffect, useRef } from 'react';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ChevronLeft,
  Store,
  CreditCard,
  Truck,
  Clock,
  AlertCircle,
  Loader2,
  Check,
  MapPin,
  Leaf,
  Tag,
  Banknote,
  X,
  HeartHandshake,
  PackageCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCartStore, getCartItemUnitPrice } from '@/presentation/stores/cartStore';
import { useAddressStore } from '@/presentation/stores/addressStore';
import { AddressSelectionModal } from '@/presentation/components/features/address/AddressSelectionModal';
import { StripePaymentModal } from '@/presentation/components/features/checkout/StripePaymentModal';
import { PhoneVerificationCard } from '@/presentation/components/features/auth/PhoneVerificationCard';
import {
  allocateCouponDiscountAcrossOrders,
  calculateRestaurantOrderTotals,
  validateMinimumOrder,
} from '@/lib/checkout-calculator';
import { areCitiesMatching } from '@/lib/city-match';
import { formatCurrencyAmount } from '@/lib/delivery-pricing';
import { formatMoney } from '@/lib/currency';

interface DeliveryFeeQuote {
  restaurantId: string;
  fee: number;
  distanceKm: number | null;
  tierLabel: string;
  currencyCode: string;
  currencySymbol: string;
  cardSupported?: boolean;
  serviceFeeRate?: number;
  taxRate?: number;
  effectiveMinimumOrderAmount?: number;
  outOfRange: boolean;
  maxDistanceKm: number;
  isClosedEarly: boolean;
  closedEarlyReason: string | null;
}

interface AppliedCoupon {
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  value: number;
  discountAmount: number;
  minOrderAmount: number | null;
}

interface PendingStripeSession {
  clientSecret: string;
  orderIds: string[];
  orderNumbers: string[];
  pickupCodes: string[];
  total: number;
  currency?: string;
}

const TIP_PRESETS = [0, 10, 20, 30];

function CartPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectSucceeded =
    searchParams.get('payment_complete') === 'true' &&
    searchParams.get('redirect_status') === 'succeeded';

  const { items, updateQuantity, removeItem, clearCart, getRestaurantGroups, _hasHydrated } =
    useCartStore();
  const { selectedAddress, fetchDefaultAddress } = useAddressStore();

  const [deliveryType, setDeliveryType] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CREDIT_CARD'>('CASH');
  const [stripeConfig, setStripeConfig] = useState<{
    stripeEnabled: boolean;
    publishableKey: string | null;
  }>({ stripeEnabled: false, publishableKey: null });
  const [pendingStripe, setPendingStripe] = useState<PendingStripeSession | null>(null);
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [tip, setTip] = useState<number>(0);
  const [customTipInput, setCustomTipInput] = useState('');
  const [isCustomTip, setIsCustomTip] = useState(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);

  // Checkout state
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(redirectSucceeded);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [orderNumbers, setOrderNumbers] = useState<string[]>([]);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [pickupCodes, setPickupCodes] = useState<string[]>([]);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [deliveryQuotes, setDeliveryQuotes] = useState<Record<string, DeliveryFeeQuote>>({});
  const [phoneVerification, setPhoneVerification] = useState<{
    checked: boolean;
    phone: string | null;
    verified: boolean;
  }>({ checked: false, phone: null, verified: true });
  const checkoutIdempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  useEffect(() => {
    if (redirectSucceeded) {
      clearCart();
    }
  }, [redirectSucceeded, clearCart]);

  useEffect(() => {
    fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setStripeConfig({
            stripeEnabled: Boolean(data.stripeEnabled && data.publishableKey),
            publishableKey: data.publishableKey || null,
          });
        }
      })
      .catch(() => {
        // Cash fallback remains active
      });
  }, []);

  useEffect(() => {
    fetch('/api/user/profile', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          setPhoneVerification({
            checked: true,
            phone: data.user.phone || null,
            verified: Boolean(data.user.phoneVerified),
          });
        }
      })
      .catch(() => {
        // Guest or offline; checkout API will still enforce verification
      });
  }, []);

  useEffect(() => {
    if (!selectedAddress) {
      fetchDefaultAddress();
    }
  }, [selectedAddress, fetchDefaultAddress]);

  const restaurantGroups = useMemo(() => {
    if (!_hasHydrated) return [];
    return getRestaurantGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, _hasHydrated, getRestaurantGroups]);

  const restaurantIdSignature = useMemo(
    () => restaurantGroups.map((g) => g.restaurantId).join(','),
    [restaurantGroups]
  );

  // Fetch live distance-based delivery fees & early-close status from /api/delivery-fee
  useEffect(() => {
    if (!restaurantIdSignature) return;
    const ids = restaurantIdSignature.split(',').filter(Boolean);
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        ids.map(async (restId) => {
          try {
            const params = new URLSearchParams({
              restaurantId: restId,
              deliveryType,
            });
            if (
              deliveryType === 'DELIVERY' &&
              selectedAddress?.latitude != null &&
              selectedAddress?.longitude != null
            ) {
              params.set('lat', String(selectedAddress.latitude));
              params.set('lng', String(selectedAddress.longitude));
            }
            const res = await fetch(`/api/delivery-fee?${params.toString()}`, {
              cache: 'no-store',
            });
            if (!res.ok) return null;
            const data = (await res.json()) as DeliveryFeeQuote;
            return [restId, data] as const;
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      const next: Record<string, DeliveryFeeQuote> = {};
      for (const pair of entries) {
        if (pair) next[pair[0]] = pair[1];
      }
      setDeliveryQuotes(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantIdSignature, deliveryType, selectedAddress?.latitude, selectedAddress?.longitude]);

  const grandSubtotal = useMemo(
    () =>
      Math.round(restaurantGroups.reduce((sum, g) => sum + g.subtotal, 0) * 100) / 100,
    [restaurantGroups]
  );

  // Recompute coupon discount cleanly if cart subtotal changes
  const activeDiscountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (appliedCoupon.minOrderAmount !== null && grandSubtotal < appliedCoupon.minOrderAmount) {
      return 0;
    }
    if (appliedCoupon.discountType === 'PERCENT') {
      return Math.round(grandSubtotal * (appliedCoupon.value / 100) * 100) / 100;
    }
    return Math.min(appliedCoupon.value, grandSubtotal);
  }, [appliedCoupon, grandSubtotal]);

  const effectiveTip = deliveryType === 'PICKUP' ? 0 : Math.max(0, tip);

  // Compute exact cent-for-cent breakdown using the same calculator as POST /api/checkout
  const pricingSummary = useMemo(() => {
    const discountShares = allocateCouponDiscountAcrossOrders(
      restaurantGroups.map((g) => g.subtotal),
      activeDiscountAmount
    );
    const tipPerOrder =
      restaurantGroups.length > 0
        ? Math.round((effectiveTip / restaurantGroups.length) * 100) / 100
        : 0;

    const perRestaurant = restaurantGroups.map((group, idx) => {
      const orderTip =
        idx === 0
          ? effectiveTip - tipPerOrder * (restaurantGroups.length - 1)
          : tipPerOrder;
      const quote = deliveryQuotes[group.restaurantId];
      const effectiveDeliveryFee = quote ? quote.fee : group.deliveryFee;
      const effectiveMinOrder = Math.max(
        group.minimumOrder,
        quote?.effectiveMinimumOrderAmount ?? 0
      );
      const breakdown = calculateRestaurantOrderTotals({
        items: group.items.map((i) => ({
          unitPrice: i.price,
          optionsPriceAdd: (i.selectedOptions ?? []).reduce((s, o) => s + o.priceAdd, 0),
          quantity: i.quantity,
        })),
        deliveryFee: effectiveDeliveryFee,
        deliveryType,
        tip: orderTip,
        discount: discountShares[idx] ?? 0,
        serviceFeeRate: quote?.serviceFeeRate,
        taxRate: quote?.taxRate,
      });

      const minOrderCheck = validateMinimumOrder({
        subtotal: group.subtotal,
        minimumOrderAmount: effectiveMinOrder,
        deliveryType,
        isRescueOnly: group.isRescueOnly,
      });

      return { group, quote, breakdown, minOrderCheck, effectiveMinOrder };
    });

    const totals = perRestaurant.reduce(
      (acc, entry) => ({
        subtotal: Math.round((acc.subtotal + entry.breakdown.subtotal) * 100) / 100,
        deliveryFee: Math.round((acc.deliveryFee + entry.breakdown.deliveryFee) * 100) / 100,
        serviceFee: Math.round((acc.serviceFee + entry.breakdown.serviceFee) * 100) / 100,
        tax: Math.round((acc.tax + entry.breakdown.tax) * 100) / 100,
        tip: Math.round((acc.tip + entry.breakdown.tip) * 100) / 100,
        discount: Math.round((acc.discount + entry.breakdown.discount) * 100) / 100,
        total: Math.round((acc.total + entry.breakdown.total) * 100) / 100,
      }),
      { subtotal: 0, deliveryFee: 0, serviceFee: 0, tax: 0, tip: 0, discount: 0, total: 0 }
    );

    const hasMinOrderFailure = perRestaurant.some((e) => !e.minOrderCheck.valid);

    const cityMismatchGroups =
      deliveryType === 'DELIVERY' && selectedAddress?.city
        ? perRestaurant
            .map((e) => e.group)
            .filter(
              (g) => Boolean(g.restaurantCity) && !areCitiesMatching(selectedAddress.city, g.restaurantCity)
            )
        : [];

    const hasOutOfRange =
      deliveryType === 'DELIVERY' && perRestaurant.some((e) => Boolean(e.quote?.outOfRange));
    const closedEarlyGroups = perRestaurant
      .filter((e) => Boolean(e.quote?.isClosedEarly))
      .map((e) => e.group);
    const hasClosedEarly = closedEarlyGroups.length > 0;
    const primaryCurrencySymbol =
      perRestaurant.find((e) => e.quote?.currencySymbol)?.quote?.currencySymbol || '₺';
    const primaryCurrencyCode =
      perRestaurant.find((e) => e.quote?.currencyCode)?.quote?.currencyCode || 'TRY';
    const uniqueCurrencies = Array.from(
      new Set(
        perRestaurant
          .map((e) => e.quote?.currencyCode)
          .filter((c): c is string => Boolean(c))
      )
    );
    const hasMixedCurrencies = uniqueCurrencies.length > 1;
    const isCardSupportedForRegion = perRestaurant.every(
      (e) => e.quote?.cardSupported !== false
    );
    const effectiveServiceFeePct = Math.round(
      ((perRestaurant[0]?.quote?.serviceFeeRate ?? 0.05) * 100) * 10
    ) / 10;
    const effectiveTaxPct = Math.round(
      ((perRestaurant[0]?.quote?.taxRate ?? 0.08) * 100) * 10
    ) / 10;
    const primaryRegion =
      selectedAddress?.city || restaurantGroups[0]?.restaurantCity || undefined;

    return {
      perRestaurant,
      totals,
      hasMinOrderFailure,
      cityMismatchGroups,
      hasCityMismatch: cityMismatchGroups.length > 0,
      hasOutOfRange,
      closedEarlyGroups,
      hasClosedEarly,
      hasMixedCurrencies,
      isCardSupportedForRegion,
      effectiveServiceFeePct,
      effectiveTaxPct,
      primaryCurrencySymbol,
      primaryCurrencyCode,
      primaryRegion,
    };
  }, [
    restaurantGroups,
    activeDiscountAmount,
    effectiveTip,
    deliveryType,
    selectedAddress,
    deliveryQuotes,
  ]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) return;

    setCouponError(null);
    setIsValidatingCoupon(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: grandSubtotal,
          region: pricingSummary.primaryRegion,
          currency: pricingSummary.primaryCurrencyCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedCoupon(null);
        setCouponError(data.error || 'Invalid coupon code');
        return;
      }
      setAppliedCoupon({
        code: data.coupon.code,
        discountType: data.coupon.discountType,
        value: data.coupon.value,
        discountAmount: data.discount ?? data.coupon.discountAmount ?? 0,
        minOrderAmount: data.coupon.minOrderAmount ?? null,
      });
      setCouponInput('');
    } catch {
      setCouponError('Could not validate coupon right now.');
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleCheckout = async () => {
    if (items.length === 0) return;

    if (deliveryType === 'DELIVERY' && !selectedAddress?.street) {
      setCheckoutError('Please select a delivery address before placing your order.');
      setShowAddressModal(true);
      return;
    }

    if (pricingSummary.hasMinOrderFailure) {
      setCheckoutError('One or more restaurants are below their minimum order amount.');
      return;
    }

    if (pricingSummary.hasCityMismatch) {
      const bad = pricingSummary.cityMismatchGroups[0];
      setCheckoutError(
        `You can only order delivery from restaurants in the same city. ${bad.restaurantName} is in ${bad.restaurantCity}, while your delivery address is in ${selectedAddress?.city}.`
      );
      return;
    }

    setIsCheckingOut(true);
    setCheckoutError(null);

    try {
      const requestPayload = {
        items: items.map((item) => ({
          menuItemId: item.menuItemId,
          restaurantId: item.restaurantId,
          nightlyRescueItemId: item.nightlyRescueItemId || null,
          quantity: item.quantity,
          selectedChoiceIds: (item.selectedOptions ?? []).map((o) => o.choiceId),
          specialInstructions: item.specialInstructions || null,
        })),
        deliveryType,
        deliveryAddress: deliveryType === 'DELIVERY' ? selectedAddress?.street : null,
        deliveryApartment: deliveryType === 'DELIVERY' ? selectedAddress?.apartment || null : null,
        deliveryCity: deliveryType === 'DELIVERY' ? selectedAddress?.city || null : null,
        deliveryLatitude: deliveryType === 'DELIVERY' ? selectedAddress?.latitude ?? null : null,
        deliveryLongitude: deliveryType === 'DELIVERY' ? selectedAddress?.longitude ?? null : null,
        deliveryInstructions: deliveryInstructions.trim() || null,
        paymentMethod,
        couponCode: appliedCoupon?.code || null,
        tip: effectiveTip,
      };
      const payloadSignature = JSON.stringify(requestPayload);
      if (
        !checkoutIdempotencyRef.current ||
        checkoutIdempotencyRef.current.signature !== payloadSignature
      ) {
        const generated =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        checkoutIdempotencyRef.current = { signature: payloadSignature, key: generated };
      }

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': checkoutIdempotencyRef.current.key,
        },
        body: payloadSignature,
      });

      const data = await response.json();

      if (response.status === 401) {
        router.push('/login?callbackUrl=/cart');
        return;
      }

      if (!response.ok) {
        // Allow retry with a fresh key if the previous attempt failed with validation/business error
        checkoutIdempotencyRef.current = null;
        if (data.code === 'PHONE_VERIFICATION_REQUIRED') {
          setPhoneVerification((prev) => ({ ...prev, checked: true, verified: false }));
        }
        throw new Error(data.error || 'Checkout failed');
      }

      checkoutIdempotencyRef.current = null;

      if (data.requiresPaymentAction && data.clientSecret && stripeConfig.publishableKey) {
        setPendingStripe({
          clientSecret: data.clientSecret,
          orderIds: data.orderIds || [],
          orderNumbers: data.orderNumbers || [],
          pickupCodes: data.pickupCodes || [],
          total: data.total ?? pricingSummary.totals.total,
          currency: data.currency || pricingSummary.primaryCurrencyCode,
        });
        return;
      }

      setOrderNumbers(data.orderNumbers || []);
      setOrderIds(data.orderIds || []);
      setPickupCodes(data.pickupCodes || []);
      setCheckoutSuccess(true);
      clearCart();
    } catch (error) {
      console.error('Checkout error:', error);
      setCheckoutError(error instanceof Error ? error.message : 'Checkout failed');
    } finally {
      setIsCheckingOut(false);
    }
  };

  const handleStripeSuccess = () => {
    if (!pendingStripe) return;
    setOrderNumbers(pendingStripe.orderNumbers);
    setOrderIds(pendingStripe.orderIds);
    setPickupCodes(pendingStripe.pickupCodes);
    setPendingStripe(null);
    setCheckoutSuccess(true);
    clearCart();
  };

  const handleCancelPendingStripe = async () => {
    if (!pendingStripe) return;
    const idsToCancel = pendingStripe.orderIds;
    setPendingStripe(null);
    await Promise.allSettled(
      idsToCancel.map((id) =>
        fetch(`/api/orders/${encodeURIComponent(id)}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'Customer cancelled card payment before completion' }),
        })
      )
    );
    setCheckoutError('Card payment cancelled. Your items are still in your basket.');
  };

  // Checkout Success View
  if (checkoutSuccess) {
    const trackHref =
      orderIds.length === 1 ? `/tracking/${orderIds[0]}` : '/profile/orders';

    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center"
        >
          <div className="w-20 h-20 bg-green-100 rounded-full mx-auto mb-5 flex items-center justify-center">
            <Check className="w-10 h-10 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Confirmed!</h1>
          <p className="text-gray-500 text-sm mb-6">
            {orderNumbers.length > 1
              ? `Your basket has been split into ${orderNumbers.length} separate restaurant orders.`
              : deliveryType === 'PICKUP'
                ? 'Your pickup order has been sent to the restaurant.'
                : 'Your order has been sent to the restaurant for preparation.'}
          </p>

          {orderNumbers.length > 0 && (
            <div className="bg-gray-50 rounded-xl p-4 mb-4">
              <p className="text-xs uppercase tracking-wide text-gray-500 font-semibold mb-1.5">
                Order Reference{orderNumbers.length > 1 ? 's' : ''}
              </p>
              {orderNumbers.map((num) => (
                <p key={num} className="font-mono text-base font-bold text-gray-900">
                  #{num}
                </p>
              ))}
            </div>
          )}

          {pickupCodes.length > 0 && (
            <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 mb-6">
              <p className="text-xs uppercase tracking-wide text-orange-700 font-semibold mb-1">
                🌙 Nightly Rescue Pickup PIN
              </p>
              {pickupCodes.map((pin) => (
                <p key={pin} className="font-mono text-2xl font-extrabold text-orange-700 tracking-wider">
                  {pin}
                </p>
              ))}
              <p className="text-xs text-orange-600 mt-1">
                Show this code to restaurant staff when collecting your rescued meal.
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <Link
              href={trackHref}
              className="px-6 py-3 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 transition-colors"
            >
              Track Your Order
            </Link>
            <Link
              href="/"
              className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl font-medium hover:bg-gray-200 transition-colors"
            >
              Back to Home
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  // Hydration loading state
  if (!_hasHydrated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
      </div>
    );
  }

  // Empty cart
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center max-w-sm">
          <div className="w-24 h-24 bg-gray-100 rounded-full mx-auto mb-6 flex items-center justify-center">
            <ShoppingBag className="w-12 h-12 text-gray-400" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Your basket is empty</h1>
          <p className="text-gray-500 mb-6">
            Explore local restaurants or grab a discounted Nightly Rescue portion!
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/search"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 transition-colors"
            >
              Browse Restaurants
            </Link>
            <Link
              href="/rescue"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-orange-500 text-white rounded-xl font-semibold hover:bg-orange-600 transition-colors"
            >
              🌙 Rescue Deals
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalItemCount = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      {/* Sticky Header positioned cleanly beneath Navbar (top-16) */}
      <div className="bg-white border-b border-gray-100 sticky top-16 z-30">
        <div className="container mx-auto px-4 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Go back"
                onClick={() => router.back()}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Your Basket</h1>
                <p className="text-xs text-gray-500">
                  {totalItemCount} item{totalItemCount > 1 ? 's' : ''} from {restaurantGroups.length}{' '}
                  restaurant{restaurantGroups.length > 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-medium text-red-600 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors"
            >
              Clear Basket
            </button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Restaurant Groups & Cart Items */}
          <div className="lg:col-span-2 space-y-6">
            {restaurantGroups.length > 1 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-900 text-sm">Multi-Restaurant Checkout</p>
                  <p className="text-xs text-amber-700 mt-0.5">
                    Your basket contains items from {restaurantGroups.length} restaurants. Each
                    restaurant prepares and tracks its own order independently.
                  </p>
                </div>
              </div>
            )}

            {pricingSummary.perRestaurant.map(({ group, quote, minOrderCheck, effectiveMinOrder }, groupIndex) => {
              const progressPct =
                effectiveMinOrder > 0
                  ? Math.min(100, Math.round((group.subtotal / effectiveMinOrder) * 100))
                  : 100;
              const displayFee = quote ? quote.fee : group.deliveryFee;
              const feeSymbol = quote?.currencySymbol || pricingSummary.primaryCurrencySymbol;
              const groupCurrency = quote?.currencyCode || pricingSummary.primaryCurrencyCode;

              return (
                <motion.div
                  key={group.restaurantId}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: groupIndex * 0.06 }}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
                >
                  {/* Restaurant Group Header */}
                  <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center flex-shrink-0">
                      <Store className="w-5 h-5 text-green-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="font-bold text-gray-900 truncate">
                        {group.restaurantName}
                        {group.restaurantCity && (
                          <span className="ml-2 px-2 py-0.5 bg-white border border-gray-200 text-gray-600 text-[11px] font-medium rounded-full">
                            {group.restaurantCity}
                          </span>
                        )}
                      </h2>
                      <p className="text-xs text-gray-500">
                        {deliveryType === 'PICKUP'
                          ? `Self Pickup (${formatCurrencyAmount(0, feeSymbol)} delivery fee)`
                          : quote?.outOfRange
                            ? `Out of delivery range (${quote.distanceKm?.toFixed(1)} km · max ${quote.maxDistanceKm} km)`
                            : displayFee === 0
                              ? 'Free delivery'
                              : quote?.distanceKm != null
                                ? `${quote.distanceKm.toFixed(1)} km · ${quote.tierLabel} · ${formatCurrencyAmount(displayFee, feeSymbol)}`
                                : `Delivery fee: ${formatCurrencyAmount(displayFee, feeSymbol)}`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-gray-500">Subtotal</p>
                      <p className="font-bold text-gray-900">
                        {formatMoney(group.subtotal, groupCurrency)}
                      </p>
                    </div>
                  </div>

                  {/* Closed Early Warning */}
                  {quote?.isClosedEarly && (
                    <div className="px-4 py-3 bg-red-50 border-b border-red-200 text-xs text-red-800 flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>
                        <strong>{group.restaurantName}</strong> has closed early for today and is
                        not accepting orders right now
                        {quote.closedEarlyReason ? ` (${quote.closedEarlyReason})` : ''}.
                      </span>
                    </div>
                  )}

                  {/* Out-of-Range Distance Warning */}
                  {deliveryType === 'DELIVERY' && quote?.outOfRange && (
                    <div className="px-4 py-3 bg-red-50 border-b border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-medium">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                        <strong>{group.restaurantName}</strong> is{' '}
                        <strong>{quote.distanceKm?.toFixed(1)} km</strong> away (max{' '}
                        {quote.maxDistanceKm} km).
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeliveryType('PICKUP')}
                        className="px-2.5 py-1 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700"
                      >
                        Switch to Pickup
                      </button>
                    </div>
                  )}

                  {/* Same-city delivery warning for mismatched restaurant city */}
                  {deliveryType === 'DELIVERY' &&
                    selectedAddress?.city &&
                    group.restaurantCity &&
                    !areCitiesMatching(selectedAddress.city, group.restaurantCity) && (
                      <div className="px-4 py-3 bg-red-50 border-b border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-medium">
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                          Delivery unavailable: <strong>{group.restaurantName}</strong> only
                          delivers within <strong>{group.restaurantCity}</strong> (your address is
                          in <strong>{selectedAddress.city}</strong>).
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowAddressModal(true)}
                            className="px-2.5 py-1 bg-white border border-red-200 rounded-lg font-semibold text-red-700 hover:bg-red-100"
                          >
                            Change Address
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryType('PICKUP')}
                            className="px-2.5 py-1 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700"
                          >
                            Switch to Pickup
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Minimum Order Progress Bar (for regular delivery orders) */}
                  {deliveryType === 'DELIVERY' && !group.isRescueOnly && effectiveMinOrder > 0 && (
                    <div
                      className={`px-4 py-2.5 border-b text-xs ${
                        minOrderCheck.valid
                          ? 'bg-green-50/70 border-green-100 text-green-700'
                          : 'bg-amber-50 border-amber-100 text-amber-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5 font-medium">
                        {minOrderCheck.valid ? (
                          <span className="flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Minimum order reached (
                            {formatMoney(effectiveMinOrder, groupCurrency)})
                          </span>
                        ) : (
                          <span>
                            Add{' '}
                            <strong>{formatMoney(minOrderCheck.shortfall, groupCurrency)}</strong>{' '}
                            more to reach minimum order (
                            {formatMoney(effectiveMinOrder, groupCurrency)})
                          </span>
                        )}
                        <span>{progressPct}%</span>
                      </div>
                      <div className="h-1.5 bg-white/80 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            minOrderCheck.valid ? 'bg-green-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Line Items */}
                  <div className="divide-y divide-gray-100">
                    {group.items.map((item) => {
                      const unitPrice = getCartItemUnitPrice(item);
                      const atMax =
                        typeof item.maxQuantity === 'number' && item.quantity >= item.maxQuantity;

                      return (
                        <div key={item.lineKey} className="p-4 flex gap-4">
                          <div className="w-20 h-20 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0 relative">
                            {item.imageUrl ? (
                              <Image
                                src={item.imageUrl}
                                alt={item.name}
                                fill
                                sizes="80px"
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Leaf className="w-8 h-8 text-gray-300" />
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-semibold text-gray-900">{item.name}</h3>
                              {(item.isRescueItem || item.nightlyRescueItemId) && (
                                <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-[10px] font-bold rounded-full">
                                  🌙 Rescue
                                </span>
                              )}
                            </div>

                            {item.selectedOptions && item.selectedOptions.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {item.selectedOptions.map((opt) => (
                                  <span
                                    key={opt.choiceId}
                                    className="px-2 py-0.5 bg-gray-100 text-gray-600 text-[11px] rounded-md"
                                  >
                                    {opt.optionName}: {opt.choiceName}
                                    {opt.priceAdd > 0
                                      ? ` (+${formatMoney(opt.priceAdd, groupCurrency)})`
                                      : ''}
                                  </span>
                                ))}
                              </div>
                            )}

                            {item.specialInstructions && (
                              <p className="text-xs text-gray-500 mt-1 italic">
                                Note: &ldquo;{item.specialInstructions}&rdquo;
                              </p>
                            )}

                            <p className="text-green-600 font-bold mt-1.5 text-sm">
                              {formatMoney(unitPrice * item.quantity, groupCurrency)}{' '}
                              <span className="text-xs text-gray-400 font-normal">
                                ({formatMoney(unitPrice, groupCurrency)} each)
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-col items-end justify-between gap-2">
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => removeItem(item.lineKey)}
                              className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                            <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQuantity(item.lineKey, item.quantity - 1)}
                                className="p-1.5 hover:bg-white rounded-md transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center text-sm font-semibold">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                disabled={atMax}
                                onClick={() => updateQuantity(item.lineKey, item.quantity + 1)}
                                className="p-1.5 hover:bg-white rounded-md transition-colors disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Right Column: Fulfillment, Coupon, Tip, Payment & Exact Breakdown */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-36 space-y-5">
              <h2 className="text-lg font-bold text-gray-900">Order Summary</h2>

              {/* Delivery vs Self Pickup Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDeliveryType('DELIVERY')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    deliveryType === 'DELIVERY'
                      ? 'bg-white text-green-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <Truck className="w-4 h-4" />
                  Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryType('PICKUP')}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    deliveryType === 'PICKUP'
                      ? 'bg-white text-green-700 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  <PackageCheck className="w-4 h-4" />
                  Pickup ({formatMoney(0, pricingSummary.primaryCurrencyCode)})
                </button>
              </div>

              {/* Delivery Address (only when DELIVERY) */}
              {deliveryType === 'DELIVERY' ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Deliver to</span>
                    <button
                      type="button"
                      onClick={() => setShowAddressModal(true)}
                      className="text-xs font-semibold text-green-600 hover:text-green-700"
                    >
                      {selectedAddress ? 'Change' : 'Select Address'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddressModal(true)}
                    className={`w-full text-left flex items-start gap-2.5 p-3 rounded-xl border transition-colors ${
                      selectedAddress
                        ? 'bg-gray-50 border-gray-100 hover:border-green-300'
                        : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <MapPin className="w-4 h-4 text-green-600 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      {selectedAddress ? (
                        <>
                          <p className="font-semibold text-gray-900 text-sm">
                            {selectedAddress.label}
                          </p>
                          <p className="text-xs text-gray-600 line-clamp-2">
                            {selectedAddress.street}
                            {selectedAddress.apartment ? `, ${selectedAddress.apartment}` : ''}
                            {selectedAddress.city ? `, ${selectedAddress.city}` : ''}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs font-medium text-amber-800">
                          Tap here to select or detect your delivery address
                        </p>
                      )}
                    </div>
                  </button>

                  {/* Courier Instructions */}
                  <input
                    type="text"
                    maxLength={250}
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                    placeholder="Delivery instructions (e.g., ring bell, leave at door)"
                    className="w-full px-3.5 py-2 text-xs border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
              ) : (
                <div className="p-3 bg-green-50 border border-green-100 rounded-xl text-xs text-green-800 flex items-start gap-2">
                  <PackageCheck className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
                  <span>
                    You&apos;ll collect your order directly from the restaurant counter with zero
                    delivery fee.
                  </span>
                </div>
              )}

              {/* Promo / Coupon Code */}
              <div>
                <label className="text-sm font-medium text-gray-700 flex items-center gap-1.5 mb-2">
                  <Tag className="w-4 h-4 text-green-600" />
                  Promo Code
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-green-50 border border-green-200 rounded-xl">
                    <div>
                      <span className="font-mono text-sm font-bold text-green-800">
                        {appliedCoupon.code}
                      </span>
                      <p className="text-xs text-green-700">
                        {activeDiscountAmount > 0
                          ? `Saving ${formatMoney(activeDiscountAmount, pricingSummary.primaryCurrencyCode)}`
                          : `Add more to reach ${formatMoney(appliedCoupon.minOrderAmount ?? 0, pricingSummary.primaryCurrencyCode)} minimum`}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove coupon"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponError(null);
                      }}
                      className="p-1 text-green-700 hover:bg-green-100 rounded-lg"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="e.g. WELCOME20"
                      className="flex-1 px-3.5 py-2 text-sm border border-gray-200 rounded-xl uppercase focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                    <button
                      type="submit"
                      disabled={isValidatingCoupon || !couponInput.trim()}
                      className="px-4 py-2 bg-gray-900 text-white text-sm font-semibold rounded-xl hover:bg-gray-800 disabled:opacity-50 transition-colors"
                    >
                      {isValidatingCoupon ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Apply'}
                    </button>
                  </form>
                )}
                {couponError && <p className="text-xs text-red-600 mt-1.5">{couponError}</p>}
              </div>

              {/* Courier Tip (Delivery only) */}
              {deliveryType === 'DELIVERY' && (
                <div>
                  <span className="text-sm font-medium text-gray-700 flex items-center gap-1.5 mb-2">
                    <HeartHandshake className="w-4 h-4 text-green-600" />
                    Courier Tip
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {TIP_PRESETS.map((amount) => (
                      <button
                        type="button"
                        key={amount}
                        onClick={() => {
                          setIsCustomTip(false);
                          setTip(amount);
                        }}
                        className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          !isCustomTip && tip === amount
                            ? 'bg-green-600 text-white border-green-600'
                            : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-green-300'
                        }`}
                      >
                        {amount === 0
                          ? 'None'
                          : formatCurrencyAmount(amount, pricingSummary.primaryCurrencySymbol)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsCustomTip(true)}
                      className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        isCustomTip
                          ? 'bg-green-600 text-white border-green-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-green-300'
                      }`}
                    >
                      Other
                    </button>
                  </div>
                  {isCustomTip && (
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step="1"
                      value={customTipInput}
                      onChange={(e) => {
                        setCustomTipInput(e.target.value);
                        const num = Number(e.target.value);
                        setTip(Number.isFinite(num) && num >= 0 ? Math.min(1000, num) : 0);
                      }}
                      placeholder={`Enter tip in ${pricingSummary.primaryCurrencySymbol}`}
                      className="w-full mt-2 px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-green-500"
                    />
                  )}
                </div>
              )}

              {/* Payment Method */}
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-2">Payment Method</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`flex items-center gap-2 p-3 rounded-xl border-2 text-left transition-all ${
                      paymentMethod === 'CASH'
                        ? 'border-green-500 bg-green-50'
                        : 'border-gray-200 hover:border-green-300'
                    }`}
                  >
                    <Banknote className="w-4 h-4 text-green-600 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-gray-900">Cash</p>
                      <p className="text-[10px] text-gray-500">
                        {deliveryType === 'PICKUP' ? 'At counter' : 'On delivery'}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={!stripeConfig.stripeEnabled || !pricingSummary.isCardSupportedForRegion}
                    onClick={() => setPaymentMethod('CREDIT_CARD')}
                    className={`flex items-center gap-2 p-3 rounded-xl border-2 text-left transition-all ${
                      !stripeConfig.stripeEnabled || !pricingSummary.isCardSupportedForRegion
                        ? 'border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed'
                        : paymentMethod === 'CREDIT_CARD'
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-200 hover:border-green-300'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-green-600 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-gray-900">Card</p>
                      <p className="text-[10px] text-gray-500">
                        {!pricingSummary.isCardSupportedForRegion
                          ? `Cash only (${pricingSummary.primaryCurrencyCode})`
                          : stripeConfig.stripeEnabled
                            ? 'Stripe Elements'
                            : 'Not configured'}
                      </p>
                    </div>
                  </button>
                </div>
                {!pricingSummary.isCardSupportedForRegion && (
                  <p className="text-[11px] text-amber-700 mt-1.5 font-medium">
                    Online card payments via Stripe are not available for{' '}
                    <strong>{pricingSummary.primaryCurrencyCode}</strong>. Please use Cash on
                    Delivery or Pickup.
                  </p>
                )}
                {pricingSummary.isCardSupportedForRegion && !stripeConfig.stripeEnabled && (
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    Configure <code className="font-mono">STRIPE_SECRET_KEY</code> and{' '}
                    <code className="font-mono">NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> to enable
                    online card checkout.
                  </p>
                )}
              </div>

              {pricingSummary.hasMixedCurrencies && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                  Your basket mixes restaurants from regions with different currencies. Please check
                  out restaurants from the same currency separately.
                </div>
              )}

              {/* Exact Price Breakdown (matches POST /api/checkout cent-for-cent) */}
              <div className="space-y-2 pt-2 border-t border-gray-100 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Subtotal</span>
                  <span className="text-gray-900 font-medium">
                    {formatMoney(pricingSummary.totals.subtotal, pricingSummary.primaryCurrencyCode)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    Delivery Fee {deliveryType === 'PICKUP' && '(Pickup)'}
                  </span>
                  <span className="text-gray-900 font-medium">
                    {pricingSummary.totals.deliveryFee === 0
                      ? 'Free'
                      : formatMoney(
                          pricingSummary.totals.deliveryFee,
                          pricingSummary.primaryCurrencyCode
                        )}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    Service Fee ({pricingSummary.effectiveServiceFeePct}%)
                  </span>
                  <span className="text-gray-900 font-medium">
                    {formatMoney(pricingSummary.totals.serviceFee, pricingSummary.primaryCurrencyCode)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">
                    Tax / VAT ({pricingSummary.effectiveTaxPct}%)
                  </span>
                  <span className="text-gray-900 font-medium">
                    {formatMoney(pricingSummary.totals.tax, pricingSummary.primaryCurrencyCode)}
                  </span>
                </div>
                {pricingSummary.totals.tip > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Courier Tip</span>
                    <span className="text-gray-900 font-medium">
                      {formatMoney(pricingSummary.totals.tip, pricingSummary.primaryCurrencyCode)}
                    </span>
                  </div>
                )}
                {pricingSummary.totals.discount > 0 && (
                  <div className="flex justify-between text-green-600 font-medium">
                    <span>Promo ({appliedCoupon?.code})</span>
                    <span>
                      -{formatMoney(pricingSummary.totals.discount, pricingSummary.primaryCurrencyCode)}
                    </span>
                  </div>
                )}
                <div className="border-t border-gray-100 pt-3 flex justify-between items-baseline">
                  <span className="font-bold text-gray-900">Total</span>
                  <span className="font-extrabold text-xl text-green-600">
                    {formatMoney(pricingSummary.totals.total, pricingSummary.primaryCurrencyCode)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-gray-500 p-3 bg-gray-50 rounded-xl">
                <Clock className="w-4 h-4 text-gray-400" />
                <span>
                  {deliveryType === 'PICKUP'
                    ? 'Ready for pickup in ~15–25 min'
                    : 'Estimated delivery: 25–40 min'}
                </span>
              </div>

              {phoneVerification.checked && !phoneVerification.verified && (
                <PhoneVerificationCard
                  compact
                  phone={phoneVerification.phone}
                  phoneVerified={phoneVerification.verified}
                  title="Verify your phone to place this order"
                  description="Confirm your phone number once via SMS OTP (Demo SMS Mode works without a real SMS gateway)."
                  onVerified={(verifiedPhone) => {
                    setPhoneVerification({
                      checked: true,
                      phone: verifiedPhone,
                      verified: true,
                    });
                    setCheckoutError(null);
                  }}
                />
              )}

              {checkoutError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                  {checkoutError}
                </div>
              )}

              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={handleCheckout}
                disabled={
                  isCheckingOut ||
                  (phoneVerification.checked && !phoneVerification.verified) ||
                  pricingSummary.hasMinOrderFailure ||
                  pricingSummary.hasCityMismatch ||
                  pricingSummary.hasOutOfRange ||
                  pricingSummary.hasClosedEarly ||
                  pricingSummary.hasMixedCurrencies
                }
                className="w-full flex items-center justify-center gap-2 px-6 py-4 bg-green-600 text-white rounded-xl font-bold text-base hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isCheckingOut ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Placing Order...
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-5 h-5" />
                    Place Order • {formatMoney(pricingSummary.totals.total, pricingSummary.primaryCurrencyCode)}
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </div>

      <AddressSelectionModal
        isOpen={showAddressModal}
        onClose={() => setShowAddressModal(false)}
      />

      {pendingStripe && stripeConfig.publishableKey && (
        <StripePaymentModal
          isOpen={true}
          publishableKey={stripeConfig.publishableKey}
          clientSecret={pendingStripe.clientSecret}
          totalAmount={pendingStripe.total}
          currency={pendingStripe.currency}
          orderNumbers={pendingStripe.orderNumbers}
          onSuccess={handleStripeSuccess}
          onCancelOrder={handleCancelPendingStripe}
        />
      )}
    </div>
  );
}

export default function CartPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
        </div>
      }
    >
      <CartPageContent />
    </Suspense>
  );
}
