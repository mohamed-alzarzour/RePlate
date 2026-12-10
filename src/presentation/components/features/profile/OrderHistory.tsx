// Order History Component with 1-Click Live Re-order & Self-Cancellation
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Package,
  Clock,
  CheckCircle,
  XCircle,
  RefreshCcw,
  ChevronDown,
  Leaf,
  Store,
  Calendar,
  Loader2,
  Ban,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useCartStore, type CartItemInput } from '@/presentation/stores/cartStore';
import { formatMoney } from '@/lib/currency';

interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  isRescue: boolean;
}

type OrderStatusKey =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'ON_THE_WAY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REFUNDED';

interface Order {
  id: string;
  orderNumber?: string;
  restaurantId?: string;
  restaurantName: string;
  restaurantSlug: string;
  items: OrderItem[];
  total: number;
  currency?: string;
  status: OrderStatusKey;
  date: Date;
  isRescueOrder: boolean;
}

const ACTIVE_STATUSES: OrderStatusKey[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'ON_THE_WAY',
];

const CANCELLABLE_STATUSES: OrderStatusKey[] = ['PENDING', 'CONFIRMED'];

const STATUS_CONFIG: Record<
  OrderStatusKey,
  { label: string; color: string; icon: React.ReactNode }
> = {
  PENDING: {
    label: 'Pending',
    color: 'bg-yellow-100 text-yellow-700',
    icon: <Clock className="w-4 h-4" />,
  },
  CONFIRMED: {
    label: 'Confirmed',
    color: 'bg-blue-100 text-blue-700',
    icon: <CheckCircle className="w-4 h-4" />,
  },
  PREPARING: {
    label: 'Preparing',
    color: 'bg-indigo-100 text-indigo-700',
    icon: <Package className="w-4 h-4" />,
  },
  READY_FOR_PICKUP: {
    label: 'Ready',
    color: 'bg-purple-100 text-purple-700',
    icon: <CheckCircle className="w-4 h-4" />,
  },
  PICKED_UP: {
    label: 'Picked Up',
    color: 'bg-sky-100 text-sky-700',
    icon: <Package className="w-4 h-4" />,
  },
  ON_THE_WAY: {
    label: 'On the Way',
    color: 'bg-emerald-100 text-emerald-700',
    icon: <Package className="w-4 h-4" />,
  },
  DELIVERED: {
    label: 'Delivered',
    color: 'bg-green-100 text-green-700',
    icon: <CheckCircle className="w-4 h-4" />,
  },
  CANCELLED: {
    label: 'Cancelled',
    color: 'bg-red-100 text-red-700',
    icon: <XCircle className="w-4 h-4" />,
  },
  REFUNDED: {
    label: 'Refunded',
    color: 'bg-gray-100 text-gray-700',
    icon: <RefreshCcw className="w-4 h-4" />,
  },
};

interface OrderCardProps {
  order: Order;
  isReordering: boolean;
  isCancelling: boolean;
  onReorder: (order: Order) => void;
  onCancel: (order: Order, reason: string) => void;
}

function OrderCard({
  order,
  isReordering,
  isCancelling,
  onReorder,
  onCancel,
}: OrderCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const statusConfig = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.PENDING;
  const canCancel = CANCELLABLE_STATUSES.includes(order.status);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
    >
      {/* Header */}
      <div
        className="p-4 cursor-pointer hover:bg-gray-50 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-4">
            <div
              className={`p-3 rounded-xl ${
                order.isRescueOrder ? 'bg-orange-100' : 'bg-gray-100'
              }`}
            >
              {order.isRescueOrder ? (
                <Leaf className="w-6 h-6 text-orange-600" />
              ) : (
                <Store className="w-6 h-6 text-gray-600" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <h3 className="font-bold text-gray-900">{order.restaurantName}</h3>
                {order.isRescueOrder && (
                  <span className="px-2 py-0.5 bg-orange-100 text-orange-700 text-xs rounded-full font-medium">
                    🌙 Rescue Order
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500">
                #{order.orderNumber || order.id} • {order.items.length} item
                {order.items.length !== 1 ? 's' : ''}
              </p>
              <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                <Calendar className="w-3.5 h-3.5" />
                {order.date.toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          </div>

          <div className="text-right flex-shrink-0">
            <p className="text-xl font-bold text-gray-900">
              {formatMoney(order.total, order.currency || 'TRY')}
            </p>
            <div
              className={`inline-flex items-center gap-1 mt-2 px-2.5 py-1 rounded-full text-xs font-medium ${statusConfig.color}`}
            >
              {statusConfig.icon}
              {statusConfig.label}
            </div>
          </div>
        </div>

        <div className="flex justify-center mt-2">
          <ChevronDown
            className={`w-5 h-5 text-gray-400 transition-transform ${
              isExpanded ? 'rotate-180' : ''
            }`}
          />
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          className="border-t border-gray-100"
        >
          {/* Items List */}
          <div className="p-4 space-y-2">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 font-medium">{item.quantity}x</span>
                  <span className="text-gray-900">{item.name}</span>
                  {item.isRescue && (
                    <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 text-xs rounded">
                      Rescued
                    </span>
                  )}
                </div>
                <span className="font-medium text-gray-900">
                  {formatMoney(item.price * item.quantity, order.currency || 'TRY')}
                </span>
              </div>
            ))}
          </div>

          {/* Inline Self-Cancel Confirmation */}
          {showCancelConfirm && canCancel && (
            <div className="mx-4 mb-3 p-3.5 bg-red-50 border border-red-200 rounded-xl space-y-2.5">
              <p className="text-xs font-semibold text-red-800">
                Are you sure you want to cancel order #{order.orderNumber || order.id}?
              </p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (optional)"
                maxLength={200}
                className="w-full px-3 py-2 text-xs bg-white border border-red-200 rounded-lg focus:ring-2 focus:ring-red-400"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  className="flex-1 py-1.5 text-xs font-medium bg-white border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50"
                >
                  Keep Order
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => onCancel(order, cancelReason.trim())}
                  className="flex-1 py-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-1"
                >
                  {isCancelling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    'Confirm Cancel'
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="p-4 border-t border-gray-100 flex flex-wrap gap-2.5">
            <Link
              href={`/restaurants/${order.restaurantSlug}`}
              className="flex-1 min-w-[130px] px-4 py-2 border border-gray-200 text-gray-700 rounded-xl text-sm font-medium text-center hover:bg-gray-50 transition-colors"
            >
              View Restaurant
            </Link>

            {ACTIVE_STATUSES.includes(order.status) && (
              <Link
                href={`/tracking/${order.id}`}
                className="flex-1 min-w-[130px] flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors"
              >
                Track Order
              </Link>
            )}

            {canCancel && !showCancelConfirm && (
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                className="flex items-center justify-center gap-1.5 px-4 py-2 border border-red-200 text-red-600 rounded-xl text-sm font-medium hover:bg-red-50 transition-colors"
              >
                <Ban className="w-4 h-4" />
                Cancel
              </button>
            )}

            {order.status === 'DELIVERED' && (
              <Link
                href={`/restaurants/${order.restaurantSlug}?orderId=${encodeURIComponent(order.id)}#reviews`}
                className="flex items-center justify-center gap-1.5 px-4 py-2 border border-amber-200 bg-amber-50 text-amber-800 rounded-xl text-sm font-medium hover:bg-amber-100 transition-colors"
              >
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                Rate Order
              </Link>
            )}

            {!ACTIVE_STATUSES.includes(order.status) && !order.isRescueOrder && (
              <motion.button
                type="button"
                disabled={isReordering}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onReorder(order)}
                className="flex-1 min-w-[130px] flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {isReordering ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCcw className="w-4 h-4" />
                )}
                Re-order
              </motion.button>
            )}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

export function OrderHistory() {
  const router = useRouter();
  const addItem = useCartStore((state) => state.addItem);

  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch('/api/user/orders')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.orders)) {
          const parsedOrders: Order[] = data.orders.map(
            (o: Omit<Order, 'date'> & { date: string }) => ({
              ...o,
              date: new Date(o.date),
            })
          );
          setOrders(parsedOrders);
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));
  }, []);

  const filteredOrders = orders.filter((order) => {
    if (filter === 'active') return ACTIVE_STATUSES.includes(order.status);
    if (filter === 'completed')
      return ['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status);
    return true;
  });

  const handleReorder = async (order: Order) => {
    setFeedback(null);
    setReorderingId(order.id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/reorder`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not re-order items.' });
        return;
      }

      const itemsToAdd: CartItemInput[] = data.items || [];
      for (const item of itemsToAdd) {
        addItem(item);
      }

      if (Array.isArray(data.unavailableItems) && data.unavailableItems.length > 0) {
        setFeedback({
          type: 'success',
          text: `Added available items to basket. Skipped unavailable: ${data.unavailableItems.join(', ')}.`,
        });
      }

      router.push('/cart');
    } catch {
      setFeedback({ type: 'error', text: 'Failed to prepare reorder. Please try again.' });
    } finally {
      setReorderingId(null);
    }
  };

  const handleCancel = async (order: Order, reason: string) => {
    setFeedback(null);
    setCancellingId(order.id);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not cancel order.' });
        return;
      }

      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: 'CANCELLED' } : o))
      );
      setFeedback({
        type: 'success',
        text: `Order #${order.orderNumber || order.id} has been cancelled.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'Failed to cancel order. Please try again.' });
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Order History</h2>
        <p className="text-gray-500">Track active orders, cancel pending orders, or re-order in 1 click</p>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-sm font-medium ${
            feedback.type === 'error'
              ? 'bg-red-50 border border-red-200 text-red-700'
              : 'bg-green-50 border border-green-200 text-green-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2 p-1 bg-gray-100 rounded-xl w-fit">
        {[
          { id: 'all', label: 'All Orders' },
          { id: 'active', label: 'Active' },
          { id: 'completed', label: 'Completed' },
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${
              filter === tab.id
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders List */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-28 bg-gray-100 rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <>
            {filteredOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                isReordering={reorderingId === order.id}
                isCancelling={cancellingId === order.id}
                onReorder={handleReorder}
                onCancel={handleCancel}
              />
            ))}

            {filteredOrders.length === 0 && (
              <div className="text-center py-12 bg-gray-50 rounded-2xl">
                <Package className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No orders found</p>
                <Link
                  href="/search"
                  className="mt-4 inline-block text-green-600 font-medium hover:underline"
                >
                  Browse restaurants
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
