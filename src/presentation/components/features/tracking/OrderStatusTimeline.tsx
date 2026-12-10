// Order Status Timeline Component - All 9 Statuses, Pickup PINs, Receipt Drawer & Rate Order CTA
'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { formatMoney } from '@/lib/currency';
import {
  Check,
  ChefHat,
  Bike,
  MapPin,
  Clock,
  Phone,
  Package,
  XCircle,
  RefreshCcw,
  Receipt,
  ChevronDown,
  Star,
} from 'lucide-react';

export type OrderTrackingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

interface ReceiptItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  specialInstructions?: string | null;
}

interface OrderStatusTimelineProps {
  orderId?: string;
  currentStatus: OrderTrackingStatus;
  deliveryType?: 'DELIVERY' | 'PICKUP';
  estimatedTime?: string;
  courierName?: string | null;
  courierPhone?: string | null;
  courierVehicle?: string | null;
  pickupCodes?: string[];
  restaurantName?: string;
  restaurantSlug?: string;
  items?: ReceiptItem[];
  subtotal?: number;
  deliveryFee?: number;
  serviceFee?: number;
  tax?: number;
  tip?: number;
  discount?: number;
  total?: number;
  currency?: string;
  cancellationReason?: string | null;
}

interface StepDef {
  id: OrderTrackingStatus;
  label: string;
  icon: React.ReactNode;
  description: string;
}

const DELIVERY_STEPS: StepDef[] = [
  {
    id: 'PENDING',
    label: 'Order Placed',
    icon: <Clock className="w-4 h-4" />,
    description: 'Waiting for restaurant confirmation',
  },
  {
    id: 'CONFIRMED',
    label: 'Confirmed',
    icon: <Check className="w-4 h-4" />,
    description: 'Restaurant accepted your order',
  },
  {
    id: 'PREPARING',
    label: 'Preparing',
    icon: <ChefHat className="w-4 h-4" />,
    description: 'Kitchen is preparing your meal',
  },
  {
    id: 'READY_FOR_PICKUP',
    label: 'Ready for Courier',
    icon: <Package className="w-4 h-4" />,
    description: 'Packed and waiting for pickup',
  },
  {
    id: 'PICKED_UP',
    label: 'Picked Up',
    icon: <Bike className="w-4 h-4" />,
    description: 'Courier collected your order',
  },
  {
    id: 'ON_THE_WAY',
    label: 'On the Way',
    icon: <MapPin className="w-4 h-4" />,
    description: 'Heading to your address',
  },
  {
    id: 'DELIVERED',
    label: 'Delivered',
    icon: <Check className="w-4 h-4" />,
    description: 'Enjoy your meal!',
  },
];

const PICKUP_STEPS: StepDef[] = [
  DELIVERY_STEPS[0],
  DELIVERY_STEPS[1],
  DELIVERY_STEPS[2],
  {
    id: 'READY_FOR_PICKUP',
    label: 'Ready at Counter',
    icon: <Package className="w-4 h-4" />,
    description: 'Show your order number or Rescue PIN at the counter',
  },
  {
    id: 'DELIVERED',
    label: 'Picked Up',
    icon: <Check className="w-4 h-4" />,
    description: 'Collected — enjoy your meal!',
  },
];

const HEADER_META: Record<
  OrderTrackingStatus,
  { title: string; subtitle: string; gradient: string }
> = {
  PENDING: {
    title: 'Waiting for Confirmation',
    subtitle: 'Your order was sent to the kitchen.',
    gradient: 'from-amber-500 to-orange-500',
  },
  CONFIRMED: {
    title: 'Order Confirmed!',
    subtitle: 'The restaurant received and accepted your order.',
    gradient: 'from-blue-600 to-indigo-600',
  },
  PREPARING: {
    title: 'Preparing Your Food',
    subtitle: 'Chefs are freshly preparing your order right now.',
    gradient: 'from-indigo-600 to-purple-600',
  },
  READY_FOR_PICKUP: {
    title: 'Ready for Pickup',
    subtitle: 'Your order is freshly packed and ready.',
    gradient: 'from-purple-600 to-emerald-600',
  },
  PICKED_UP: {
    title: 'Courier Picked Up Your Order',
    subtitle: 'Your courier has collected the order from the restaurant.',
    gradient: 'from-sky-600 to-emerald-600',
  },
  ON_THE_WAY: {
    title: 'Order On the Way!',
    subtitle: 'Your courier is heading straight to your door.',
    gradient: 'from-green-500 to-emerald-600',
  },
  DELIVERED: {
    title: 'Order Delivered!',
    subtitle: 'Thank you for ordering with RePlate. Afiyet olsun!',
    gradient: 'from-green-600 to-teal-600',
  },
  CANCELLED: {
    title: 'Order Cancelled',
    subtitle: 'This order has been cancelled.',
    gradient: 'from-red-600 to-rose-600',
  },
  REFUNDED: {
    title: 'Order Refunded',
    subtitle: 'Your payment has been refunded.',
    gradient: 'from-gray-600 to-slate-700',
  },
};

export function OrderStatusTimeline({
  orderId,
  currentStatus,
  deliveryType = 'DELIVERY',
  estimatedTime,
  courierName,
  courierPhone,
  courierVehicle,
  pickupCodes = [],
  restaurantName,
  restaurantSlug,
  items = [],
  subtotal = 0,
  deliveryFee = 0,
  serviceFee = 0,
  tax = 0,
  tip = 0,
  discount = 0,
  total = 0,
  currency = 'TRY',
  cancellationReason,
}: OrderStatusTimelineProps) {
  const [showReceipt, setShowReceipt] = useState(false);
  const fmt = (val: number) => formatMoney(val, currency);

  const steps = deliveryType === 'PICKUP' ? PICKUP_STEPS : DELIVERY_STEPS;
  const header = HEADER_META[currentStatus] ?? HEADER_META.PENDING;
  const isTerminalNegative = currentStatus === 'CANCELLED' || currentStatus === 'REFUNDED';
  const currentStepIndex = steps.findIndex((s) => s.id === currentStatus);

  const getStepState = (index: number): 'completed' | 'current' | 'upcoming' => {
    if (isTerminalNegative) return 'upcoming';
    if (currentStatus === 'DELIVERED') return 'completed';
    if (index < currentStepIndex) return 'completed';
    if (index === currentStepIndex) return 'current';
    return 'upcoming';
  };

  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="bg-white rounded-t-3xl shadow-2xl overflow-hidden max-h-[68vh] flex flex-col"
    >
      {/* Dynamic Status Header */}
      <div className={`bg-gradient-to-r ${header.gradient} p-5 text-white flex-shrink-0`}>
        <div className="flex items-center justify-between gap-3 mb-1">
          <h2 className="text-lg sm:text-xl font-bold">{header.title}</h2>
          {estimatedTime && !isTerminalNegative && currentStatus !== 'DELIVERED' && (
            <div className="flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap">
              <Clock className="w-3.5 h-3.5" />
              <span>{estimatedTime}</span>
            </div>
          )}
        </div>
        <p className="text-white/85 text-xs sm:text-sm">
          {isTerminalNegative && cancellationReason ? cancellationReason : header.subtitle}
        </p>
      </div>

      {/* Scrollable Body */}
      <div className="overflow-y-auto divide-y divide-gray-100">
        {/* Rescue Pickup PIN Banner */}
        {pickupCodes.length > 0 && !isTerminalNegative && (
          <div className="p-4 bg-orange-50 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-orange-800 uppercase tracking-wide">
                🌙 Nightly Rescue Handoff PIN
              </p>
              <p className="text-xs text-orange-700">
                {deliveryType === 'DELIVERY'
                  ? 'Give this 6-digit PIN to your courier at your door to confirm delivery'
                  : 'Show this 6-digit PIN to restaurant staff at pickup'}
              </p>
            </div>
            <div className="flex gap-2">
              {pickupCodes.map((pin) => (
                <span
                  key={pin}
                  className="px-3 py-1.5 bg-white border-2 border-orange-300 rounded-xl font-mono text-base font-extrabold text-orange-700 tracking-wider"
                >
                  {pin}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Courier Card (only when assigned on DELIVERY orders) */}
        {deliveryType === 'DELIVERY' && courierName && !isTerminalNegative && (
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-green-100 flex items-center justify-center text-xl">
                🛵
              </div>
              <div>
                <p className="font-bold text-gray-900 text-sm">{courierName}</p>
                <p className="text-xs text-gray-500">
                  Your courier{courierVehicle ? ` · ${courierVehicle.toLowerCase()}` : ''}
                </p>
              </div>
            </div>
            {courierPhone && (
              <a
                href={`tel:${courierPhone}`}
                aria-label={`Call courier ${courierName}`}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-green-600 text-white rounded-xl text-xs font-semibold hover:bg-green-700 transition-colors"
              >
                <Phone className="w-4 h-4" />
                Call
              </a>
            )}
          </div>
        )}

        {/* Post-Delivery Rate Order CTA */}
        {currentStatus === 'DELIVERED' && restaurantSlug && (
          <div className="p-4 bg-green-50/70 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold text-gray-900">How was {restaurantName || 'your meal'}?</p>
                <p className="text-xs text-gray-600">Share a verified review to help other diners.</p>
              </div>
            </div>
            <Link
              href={`/restaurants/${restaurantSlug}${orderId ? `?orderId=${encodeURIComponent(orderId)}` : ''}#reviews`}
              className="px-4 py-2 bg-green-600 text-white rounded-xl text-xs font-bold hover:bg-green-700 transition-colors whitespace-nowrap"
            >
              Rate Order →
            </Link>
          </div>
        )}

        {/* Timeline Steps (or Cancelled/Refunded Notice) */}
        <div className="p-5">
          {isTerminalNegative ? (
            <div className="flex items-center gap-3 p-4 bg-red-50 rounded-2xl text-red-800">
              {currentStatus === 'REFUNDED' ? (
                <RefreshCcw className="w-6 h-6 text-gray-600 flex-shrink-0" />
              ) : (
                <XCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
              )}
              <div className="text-sm">
                <p className="font-bold">
                  {currentStatus === 'REFUNDED' ? 'Payment Refunded' : 'Order Cancelled'}
                </p>
                <p className="text-xs opacity-80">
                  {cancellationReason || 'Please contact support if you have any questions.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {steps.map((step, index) => {
                const state = getStepState(index);
                const isLast = index === steps.length - 1;
                return (
                  <div key={step.id} className="flex items-start gap-3.5 relative">
                    <div className="relative flex flex-col items-center">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center z-10 transition-colors ${
                          state === 'completed' || state === 'current'
                            ? 'bg-green-600 text-white'
                            : 'bg-gray-100 text-gray-400'
                        }`}
                      >
                        {state === 'completed' ? <Check className="w-4 h-4" /> : step.icon}
                      </div>
                      {!isLast && (
                        <div
                          className={`w-0.5 h-6 mt-1 ${
                            state === 'completed' ? 'bg-green-500' : 'bg-gray-200'
                          }`}
                        />
                      )}
                    </div>
                    <div className="flex-1 pt-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`text-sm font-semibold ${
                            state === 'upcoming' ? 'text-gray-400' : 'text-gray-900'
                          }`}
                        >
                          {step.label}
                        </h3>
                        {state === 'current' && (
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 text-[11px] font-bold rounded-full">
                            Current
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs ${
                          state === 'upcoming' ? 'text-gray-300' : 'text-gray-500'
                        }`}
                      >
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Collapsible Itemized Receipt Drawer */}
        {items.length > 0 && (
          <div className="p-4">
            <button
              type="button"
              onClick={() => setShowReceipt(!showReceipt)}
              className="w-full flex items-center justify-between text-sm font-semibold text-gray-800 hover:text-green-700"
            >
              <span className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-green-600" />
                Order Receipt ({items.length} item{items.length !== 1 ? 's' : ''})
              </span>
              <span className="flex items-center gap-1.5 font-bold">
                {fmt(total)}
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showReceipt ? 'rotate-180' : ''}`}
                />
              </span>
            </button>

            <AnimatePresence>
              {showReceipt && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden mt-3 pt-3 border-t border-gray-100 space-y-2 text-xs"
                >
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between text-gray-700">
                      <span>
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-medium">{fmt(item.totalPrice)}</span>
                    </div>
                  ))}
                  <div className="border-t border-gray-100 pt-2 space-y-1 text-gray-500">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span>{fmt(subtotal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span>{fmt(deliveryFee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Service Fee</span>
                      <span>{fmt(serviceFee)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tax / VAT</span>
                      <span>{fmt(tax)}</span>
                    </div>
                    {tip > 0 && (
                      <div className="flex justify-between">
                        <span>Courier Tip</span>
                        <span>{fmt(tip)}</span>
                      </div>
                    )}
                    {discount > 0 && (
                      <div className="flex justify-between text-green-600 font-medium">
                        <span>Discount</span>
                        <span>-{fmt(discount)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-gray-900 pt-1 text-sm">
                      <span>Total</span>
                      <span>{fmt(total)}</span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </motion.div>
  );
}
