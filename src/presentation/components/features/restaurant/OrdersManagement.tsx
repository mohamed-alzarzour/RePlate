// Restaurant Orders Management - Silent background polling, multi-restaurant scoped
'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  X,
  Check,
  Loader2,
  ChevronDown,
  ChevronUp,
  Phone,
  MapPin,
  Leaf,
  AlertCircle,
  RefreshCw,
  Bike,
  Store,
} from 'lucide-react';

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  specialInstructions?: string | null;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  deliveryType?: 'DELIVERY' | 'PICKUP';
  paymentMethod?: string | null;
  paymentStatus?: string | null;
  total: number;
  createdAt: string;
  isRescueOrder: boolean;
  items: OrderItem[];
  customer?: { name: string; phone?: string | null } | null;
  courier?: { name: string; phone?: string | null } | null;
  deliveryAddress?: string | null;
  deliveryInstructions?: string | null;
}

const DELIVERY_FLOW = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'];
const PICKUP_FLOW = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'DELIVERED'];

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  PICKED_UP: 'Picked Up by Courier',
  ON_THE_WAY: 'On the Way',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  CONFIRMED: 'bg-blue-100 text-blue-800',
  PREPARING: 'bg-orange-100 text-orange-800',
  READY_FOR_PICKUP: 'bg-purple-100 text-purple-800',
  PICKED_UP: 'bg-indigo-100 text-indigo-800',
  ON_THE_WAY: 'bg-indigo-100 text-indigo-800',
  DELIVERED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-gray-100 text-gray-700',
};

const CANCEL_REASON_PRESETS = [
  'Item out of stock',
  'Kitchen overloaded — unable to fulfill in time',
  'Closing early / store unavailable',
  'Unable to accommodate special instructions',
];

interface OrdersManagementProps {
  restaurantId?: string;
}

export function OrdersManagement({ restaurantId }: OrdersManagementProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('active');
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState<string>(CANCEL_REASON_PRESETS[0]);
  const [cancelCustomNote, setCancelCustomNote] = useState<string>('');

  const fetchOrders = useCallback(
    async (silent = false) => {
      try {
        if (silent) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const response = await fetch(`/api/restaurant/orders${qs}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch orders');
        }

        setOrders(data.orders || []);
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Failed to load orders');
        }
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [restaurantId]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const response = await fetch(`/api/restaurant/orders${qs}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error || 'Failed to fetch orders');
        setOrders(data.orders || []);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load orders');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    // Silent background sync every 15s (zero full-screen spinner flashes)
    const interval = setInterval(() => {
      void fetchOrders(true);
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [restaurantId, fetchOrders]);

  const updateOrderStatus = async (orderId: string, newStatus: string, note?: string) => {
    setUpdatingOrderId(orderId);
    try {
      const response = await fetch(`/api/restaurant/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus, ...(note ? { note } : {}) }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to update order');
      }

      await fetchOrders(true);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update order');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleConfirmCancelOrder = async () => {
    if (!cancelTargetOrder) return;
    const finalNote = cancelCustomNote.trim()
      ? `${cancelReason}: ${cancelCustomNote.trim()}`
      : cancelReason;
    const targetId = cancelTargetOrder.id;
    setCancelTargetOrder(null);
    setCancelCustomNote('');
    await updateOrderStatus(targetId, 'CANCELLED', finalNote);
  };

  const getNextStatus = (order: Order): string | null => {
    const flow = order.deliveryType === 'PICKUP' ? PICKUP_FLOW : DELIVERY_FLOW;
    const idx = flow.indexOf(order.status);
    if (idx === -1 || idx >= flow.length - 1) return null;
    return flow[idx + 1];
  };

  const filteredOrders = orders.filter((order) => {
    if (filter === 'active') {
      return !['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status);
    }
    if (filter === 'completed') {
      return ['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status);
    }
    return true;
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-green-600 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h3 className="font-bold text-gray-900 mb-2">Failed to load orders</h3>
        <p className="text-gray-500 mb-4">{error}</p>
        <button
          type="button"
          onClick={() => fetchOrders(false)}
          className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Live Kitchen Orders</h2>
          <p className="text-sm text-gray-500">
            Accept, prepare, and hand off orders to couriers or pickup customers
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchOrders(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl text-xs font-medium text-gray-700"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        {(['active', 'completed', 'all'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-xl font-medium text-sm transition-colors ${
              filter === f
                ? 'bg-gray-900 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)} Orders
          </button>
        ))}
      </div>

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
          <ShoppingBag className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="font-bold text-gray-900 mb-2">No orders found</h3>
          <p className="text-gray-500 text-sm">
            {filter === 'active'
              ? 'No active orders at the moment.'
              : 'No orders match this filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const nextStatus = getNextStatus(order);
            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
              >
                <div
                  className="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() =>
                    setExpandedOrderId(expandedOrderId === order.id ? null : order.id)
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="font-bold text-gray-900 flex flex-wrap items-center gap-2">
                        #{order.orderNumber.slice(0, 12)}
                        {order.isRescueOrder && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                            <Leaf className="w-3 h-3" /> Rescue
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded-full">
                          {order.deliveryType === 'PICKUP' ? (
                            <>
                              <Store className="w-3 h-3" /> Pickup
                            </>
                          ) : (
                            <>
                              <Bike className="w-3 h-3" /> Delivery
                            </>
                          )}
                        </span>
                      </span>
                      <span className="text-xs text-gray-500 mt-0.5">
                        {new Date(order.createdAt).toLocaleString()}
                        {order.paymentMethod ? ` • ${order.paymentMethod.replace(/_/g, ' ')}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          STATUS_COLORS[order.status] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {STATUS_LABELS[order.status] || order.status}
                      </span>
                      <span className="font-bold text-gray-900">₺{order.total.toFixed(2)}</span>
                      {expandedOrderId === order.id ? (
                        <ChevronUp className="w-5 h-5 text-gray-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-400" />
                      )}
                    </div>
                  </div>
                </div>

                <AnimatePresence>
                  {expandedOrderId === order.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="border-t border-gray-100"
                    >
                      <div className="p-4 space-y-4">
                        <div className="flex flex-wrap gap-4 text-sm">
                          {order.customer && (
                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-gray-900">
                                Customer: {order.customer.name}
                              </span>
                              {order.customer.phone && (
                                <span className="flex items-center gap-1 text-gray-600">
                                  <Phone className="w-3.5 h-3.5" />
                                  {order.customer.phone}
                                </span>
                              )}
                            </div>
                          )}
                          {order.courier && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-indigo-50 text-indigo-700 rounded-full text-xs font-semibold">
                              <Bike className="w-3.5 h-3.5" />
                              Courier: {order.courier.name}
                              {order.courier.phone ? ` (${order.courier.phone})` : ''}
                            </span>
                          )}
                        </div>

                        {order.deliveryAddress && (
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <MapPin className="w-4 h-4 shrink-0" />
                            <span>
                              {order.deliveryAddress}
                              {order.deliveryInstructions
                                ? ` — Note: ${order.deliveryInstructions}`
                                : ''}
                            </span>
                          </div>
                        )}

                        <div className="bg-gray-50 rounded-xl p-4">
                          <h4 className="font-medium text-gray-900 mb-3 text-sm">Order Items</h4>
                          <div className="space-y-2 text-sm">
                            {order.items.map((item, idx) => (
                              <div
                                key={item.id || idx}
                                className="flex items-center justify-between"
                              >
                                <div>
                                  <span className="text-gray-900">
                                    {item.quantity}x {item.name}
                                  </span>
                                  {item.specialInstructions && (
                                    <p className="text-xs text-gray-500 italic mt-0.5">
                                      Note: {item.specialInstructions}
                                    </p>
                                  )}
                                </div>
                                <span className="text-gray-700 font-medium">
                                  ₺{(item.price * item.quantity).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                          <div className="border-t border-gray-200 mt-3 pt-3 flex justify-between font-bold text-sm">
                            <span>Total</span>
                            <span>₺{order.total.toFixed(2)}</span>
                          </div>
                        </div>

                        {!['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status) && (
                          <div className="flex gap-3">
                            {nextStatus && (
                              <button
                                type="button"
                                onClick={() => updateOrderStatus(order.id, nextStatus)}
                                disabled={updatingOrderId === order.id}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 disabled:opacity-50 text-sm"
                              >
                                {updatingOrderId === order.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Check className="w-4 h-4" />
                                )}
                                {order.deliveryType === 'PICKUP' && nextStatus === 'DELIVERED'
                                  ? 'Mark Handed Over'
                                  : `Mark as ${STATUS_LABELS[nextStatus]}`}
                              </button>
                            )}

                            {!['PICKED_UP', 'ON_THE_WAY'].includes(order.status) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelTargetOrder(order);
                                  setCancelReason(CANCEL_REASON_PRESETS[0]);
                                  setCancelCustomNote('');
                                }}
                                disabled={updatingOrderId === order.id}
                                aria-label="Cancel order"
                                title="Reject or cancel order"
                                className="px-4 py-3 border border-red-200 text-red-600 rounded-xl font-medium hover:bg-red-50 disabled:opacity-50"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Structured Rejection / Cancellation Reason Modal */}
      {cancelTargetOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Cancel Order #{cancelTargetOrder.orderNumber.slice(0, 12)}
                </h3>
                <p className="text-xs text-gray-500 mt-1">
                  If paid by card, Stripe will automatically refund the customer and any assigned
                  pre-pickup courier will be released without penalty.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetOrder(null)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wide">
                Cancellation Reason
              </label>
              <div className="space-y-2">
                {CANCEL_REASON_PRESETS.map((preset) => (
                  <label
                    key={preset}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                      cancelReason === preset
                        ? 'border-red-400 bg-red-50 text-red-900 font-medium'
                        : 'border-gray-200 hover:bg-gray-50 text-gray-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="cancelReason"
                      value={preset}
                      checked={cancelReason === preset}
                      onChange={() => setCancelReason(preset)}
                      className="accent-red-600"
                    />
                    <span>{preset}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Additional Note (optional)
              </label>
              <textarea
                rows={2}
                maxLength={220}
                value={cancelCustomNote}
                onChange={(e) => setCancelCustomNote(e.target.value)}
                placeholder="Share extra detail for the customer..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelTargetOrder(null)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl"
              >
                Keep Order
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmCancelOrder()}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
