'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, DollarSign, Package, MapPin, User, Bike } from 'lucide-react';
import { formatMoney } from '@/lib/currency';

interface AdminOrderDetail {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  deliveryType: string;
  deliveryAddress?: string | null;
  deliveryCity?: string | null;
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  tax: number;
  tip: number;
  discount: number;
  total: number;
  currency?: string;
  createdAt: string;
  customer?: { id: string; name: string; email: string; phone?: string | null } | null;
  restaurant?: { id: string; name: string; city: string; phone?: string | null } | null;
  courier?: { id: string; name: string; phone?: string | null } | null;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    specialInstructions?: string | null;
  }>;
  statusHistory?: Array<{
    id: string;
    status: string;
    note?: string | null;
    createdAt: string;
  }>;
}

interface OrderDetailModalProps {
  orderId: string;
  isOpen: boolean;
  onClose: () => void;
}

export function OrderDetailModal({ orderId, isOpen, onClose }: OrderDetailModalProps) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !orderId) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          throw new Error(data.error || 'Failed to load order');
        }
        setOrder(data.order);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'An error occurred');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, orderId]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 16 }}
          className="relative w-full max-w-2xl bg-white rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        >
          <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/70">
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                Order #{order?.orderNumber?.slice(0, 12) || orderId.slice(0, 10)}
              </h2>
              {order && (
                <p className="text-xs text-gray-500 mt-0.5">
                  {new Date(order.createdAt).toLocaleString()} • {order.deliveryType} • Payment:{' '}
                  {order.paymentStatus}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order details"
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                <Loader2 className="w-8 h-8 animate-spin mb-3 text-gray-400" />
                <p className="text-sm">Loading order details...</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-12 text-red-500">
                <p className="text-sm">{error}</p>
              </div>
            ) : order ? (
              <div className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1">Status</p>
                    <span className="font-semibold px-2.5 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1">Restaurant</p>
                    <p className="font-semibold text-gray-900">
                      {order.restaurant?.name || 'Unknown'} ({order.restaurant?.city || '-'})
                    </p>
                  </div>
                  {order.customer && (
                    <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                      <p className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                        <User className="w-3.5 h-3.5" /> Customer
                      </p>
                      <p className="font-semibold text-gray-900">{order.customer.name}</p>
                      <p className="text-xs text-gray-500">{order.customer.email}</p>
                    </div>
                  )}
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1 flex items-center gap-1">
                      {order.courier ? <Bike className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                      {order.courier ? 'Assigned Courier' : 'Delivery Address'}
                    </p>
                    <p className="font-semibold text-gray-900 text-xs">
                      {order.courier
                        ? `${order.courier.name}${order.courier.phone ? ` (${order.courier.phone})` : ''}`
                        : order.deliveryAddress || 'Self Pickup'}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2">
                    <Package className="w-4 h-4" /> Order Items
                  </h3>
                  <div className="space-y-2 bg-white border border-gray-100 rounded-xl p-4 text-sm">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between items-center py-1.5 border-b border-gray-50 last:border-0"
                      >
                        <div className="flex gap-2.5 items-center">
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-xs font-semibold">
                            {item.quantity}x
                          </span>
                          <div>
                            <p className="font-medium text-gray-900">{item.name}</p>
                            {item.specialInstructions && (
                              <p className="text-xs text-gray-500">Note: {item.specialInstructions}</p>
                            )}
                          </div>
                        </div>
                        <span className="font-medium text-gray-900">
                          {formatMoney(item.totalPrice, order.currency || 'TRY')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2">
                    <DollarSign className="w-4 h-4" /> Pricing Breakdown
                  </h3>
                  <div className="bg-gray-50 rounded-xl p-4 space-y-1.5 border border-gray-100 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Subtotal</span>
                      <span>{formatMoney(order.subtotal, order.currency || 'TRY')}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Delivery Fee</span>
                      <span>{formatMoney(order.deliveryFee, order.currency || 'TRY')}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Tax &amp; Service Fee</span>
                      <span>{formatMoney(order.tax + order.serviceFee, order.currency || 'TRY')}</span>
                    </div>
                    {order.tip > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Courier Tip</span>
                        <span>{formatMoney(order.tip, order.currency || 'TRY')}</span>
                      </div>
                    )}
                    {order.discount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Discount</span>
                        <span>-{formatMoney(order.discount, order.currency || 'TRY')}</span>
                      </div>
                    )}
                    <div className="pt-2 mt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900 text-base">
                      <span>Total</span>
                      <span>{formatMoney(order.total, order.currency || 'TRY')}</span>
                    </div>
                  </div>
                </div>

                {order.statusHistory && order.statusHistory.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-gray-900 mb-2">Status Timeline</h3>
                    <div className="space-y-1.5 text-xs">
                      {order.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between p-2 bg-gray-50 rounded-lg"
                        >
                          <span className="font-semibold text-gray-800">
                            {h.status.replace(/_/g, ' ')}
                            {h.note ? ` — ${h.note}` : ''}
                          </span>
                          <span className="text-gray-400">
                            {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
