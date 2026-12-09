// Order History Component
'use client';

import { useState, useEffect } from 'react';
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
  Calendar
} from 'lucide-react';
import Link from 'next/link';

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

const STATUS_CONFIG: Record<OrderStatusKey, { label: string; color: string; icon: React.ReactNode }> = {
  PENDING: { label: 'Pending', color: 'bg-yellow-100 text-yellow-700', icon: <Clock className="w-4 h-4" /> },
  CONFIRMED: { label: 'Confirmed', color: 'bg-blue-100 text-blue-700', icon: <CheckCircle className="w-4 h-4" /> },
  PREPARING: { label: 'Preparing', color: 'bg-indigo-100 text-indigo-700', icon: <Package className="w-4 h-4" /> },
  READY_FOR_PICKUP: { label: 'Ready', color: 'bg-purple-100 text-purple-700', icon: <CheckCircle className="w-4 h-4" /> },
  PICKED_UP: { label: 'Picked Up', color: 'bg-sky-100 text-sky-700', icon: <Package className="w-4 h-4" /> },
  ON_THE_WAY: { label: 'On the Way', color: 'bg-emerald-100 text-emerald-700', icon: <Package className="w-4 h-4" /> },
  DELIVERED: { label: 'Delivered', color: 'bg-green-100 text-green-700', icon: <CheckCircle className="w-4 h-4" /> },
  CANCELLED: { label: 'Cancelled', color: 'bg-red-100 text-red-700', icon: <XCircle className="w-4 h-4" /> },
  REFUNDED: { label: 'Refunded', color: 'bg-gray-100 text-gray-700', icon: <RefreshCcw className="w-4 h-4" /> },
};

interface OrderCardProps {
  order: Order;
  onReorder: (order: Order) => void;
}

function OrderCard({ order, onReorder }: OrderCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const statusConfig = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.PENDING;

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
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-4">
            <div className={`p-3 rounded-xl ${order.isRescueOrder ? 'bg-green-100' : 'bg-gray-100'}`}>
              {order.isRescueOrder ? (
                <Leaf className="w-6 h-6 text-green-600" />
              ) : (
                <Store className="w-6 h-6 text-gray-600" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h3 className="font-bold text-gray-900">{order.restaurantName}</h3>
                {order.isRescueOrder && (
                  <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full font-medium">
                    Rescue Order
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500">
                {order.orderNumber || order.id} • {order.items.length} item{order.items.length > 1 ? 's' : ''}
              </p>
              <div className="flex items-center gap-2 mt-1 text-sm text-gray-500">
                <Calendar className="w-4 h-4" />
                {order.date.toLocaleDateString('en-US', { 
                  month: 'short', 
                  day: 'numeric', 
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </div>
            </div>
          </div>

          <div className="text-right">
            <p className="text-xl font-bold text-gray-900">₺{order.total.toFixed(2)}</p>
            <div className={`inline-flex items-center gap-1 mt-2 px-2 py-1 rounded-full text-xs font-medium ${statusConfig.color}`}>
              {statusConfig.icon}
              {statusConfig.label}
            </div>
          </div>
        </div>

        {/* Expand indicator */}
        <div className="flex justify-center mt-2">
          <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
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
            {order.items.map(item => (
              <div key={item.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-gray-500">{item.quantity}x</span>
                  <span className="text-gray-900">{item.name}</span>
                  {item.isRescue && (
                    <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs rounded">
                      Rescued
                    </span>
                  )}
                </div>
                <span className="font-medium text-gray-900">₺{(item.price * item.quantity).toFixed(2)}</span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="p-4 border-t border-gray-100 flex gap-3">
            <Link
              href={`/restaurants/${order.restaurantSlug}`}
              className="flex-1 px-4 py-2 border border-gray-200 text-gray-700 rounded-xl font-medium text-center hover:bg-gray-50 transition-colors"
            >
              View Restaurant
            </Link>
            {order.status === 'DELIVERED' && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onReorder(order)}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
              >
                <RefreshCcw className="w-4 h-4" />
                Re-order
              </motion.button>
            )}
            {ACTIVE_STATUSES.includes(order.status) && (
              <Link
                href={`/tracking/${order.id}`}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 transition-colors"
              >
                Track Order
              </Link>
            )}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

export function OrderHistory() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  useEffect(() => {
    fetch('/api/user/orders')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          // Parse dates
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const parsedOrders = data.orders.map((o: any) => ({
            ...o,
            date: new Date(o.date)
          }));
          setOrders(parsedOrders);
        }
      })
      .catch(err => console.error(err))
      .finally(() => setIsLoading(false));
  }, []);

  const filteredOrders = orders.filter((order) => {
    if (filter === 'active') return ACTIVE_STATUSES.includes(order.status);
    if (filter === 'completed') return ['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status);
    return true;
  });

  const handleReorder = (order: Order) => {
    // In production, add items to cart and navigate to checkout
    console.log('Re-ordering:', order);
    alert(`Added ${order.items.length} items from ${order.restaurantName} to cart!`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Order History</h2>
        <p className="text-gray-500">View and manage your past orders</p>
      </div>

      {/* Filters */}
      <div className="flex gap-2 p-1 bg-gray-100 rounded-xl w-fit">
        {[
          { id: 'all', label: 'All Orders' },
          { id: 'active', label: 'Active' },
          { id: 'completed', label: 'Completed' },
        ].map(tab => (
          <button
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
              <OrderCard key={order.id} order={order} onReorder={handleReorder} />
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
