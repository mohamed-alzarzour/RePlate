// Dedicated Admin Orders Directory - Global Read-Only Oversight & Area-Scoped Refunds/Management
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShoppingBag,
  Search,
  Eye,
  Loader2,
  AlertCircle,
  Crown,
  Globe,
  MapPin,
  RefreshCw,
  RotateCcw,
  XCircle,
  PlayCircle,
  Leaf,
} from 'lucide-react';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';
import { formatMoney } from '@/lib/currency';

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus?: string;
  disputeStatus?: string | null;
  refundedAmount?: number;
  total: number;
  currency?: string;
  createdAt: string;
  isRescueOrder: boolean;
  customer: { id: string; name: string; email: string };
  restaurant: { id: string; name: string; city?: string };
  items: { name: string; quantity: number; totalPrice: number }[];
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [isReadOnlyOversight, setIsReadOnlyOversight] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [adminScopeRegion, setAdminScopeRegion] = useState<string | null>(null);
  const [directCities, setDirectCities] = useState<string[]>([]);
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        tab: 'orders',
        scope: scopeMode,
      });
      if (cityFilter.trim()) params.set('city', cityFilter.trim());

      const res = await fetch(`/api/admin?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load orders');

      setOrders(data.orders || []);
      setIsReadOnlyOversight(Boolean(data.isReadOnlyOversight));
      setAdminTier(data.adminTier || 'CITY');
      setAdminScopeRegion(data.adminScopeRegion ?? null);
      setDirectCities(data.directCities || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders');
    } finally {
      setIsLoading(false);
    }
  }, [scopeMode, cityFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchOrders();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchOrders]);

  const handleOrderAction = async (
    action: 'cancel_order' | 'reactivate_order' | 'refund_order',
    order: AdminOrder
  ) => {
    if (isReadOnlyOversight) return;
    const actionVerb =
      action === 'refund_order'
        ? 'refunding'
        : action === 'reactivate_order'
          ? 'reactivating'
          : 'cancelling';
    const promptResult = prompt(`Reason for ${actionVerb} order ${order.orderNumber}:`);
    if (promptResult === null) return;
    const reason = promptResult.trim() || undefined;

    setActionLoading(order.id);
    setError(null);
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: order.id, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order action failed');
      await fetchOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter === 'DISPUTED') {
        if (o.disputeStatus !== 'PENDING_REVIEW') return false;
      } else if (statusFilter !== 'ALL' && o.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.email.toLowerCase().includes(q) ||
        o.restaurant.name.toLowerCase().includes(q) ||
        (o.restaurant.city || '').toLowerCase().includes(q)
      );
    });
  }, [orders, statusFilter, search]);

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-emerald-600" />
            Orders Directory
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isReadOnlyOversight
              ? 'Platform-wide read-only order oversight across all cities.'
              : adminTier === 'REGION'
                ? `Inspect, cancel, and refund orders across ${adminScopeRegion || 'your region'}.`
                : 'Manage and refund orders strictly within your assigned city area.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {adminTier === 'REGION' && directCities.length > 0 && (
            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setScopeMode('region')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'region'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> All Region Cities
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('direct')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> My Direct Cities ({directCities.length})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void fetchOrders()}
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {isReadOnlyOversight && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-purple-600 shrink-0" />
            <span>
              <strong>Global Oversight · View &amp; Search Only:</strong> Order cancellations and
              refunds are executed by the City or Regional Admin responsible for that restaurant&apos;s
              city.
            </span>
          </div>
          <span className="px-2.5 py-0.5 bg-white border border-purple-200 rounded-full text-[11px] font-bold text-purple-700">
            READ-ONLY
          </span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, customer, restaurant, or city..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter order status"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="DISPUTED">Disputes (Needs Review)</option>
            <option value="PENDING">Pending</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="PREPARING">Preparing</option>
            <option value="READY_FOR_PICKUP">Ready for Pickup</option>
            <option value="ON_THE_WAY">On the Way</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="REFUNDED">Refunded</option>
          </select>

          {(isReadOnlyOversight || adminTier === 'REGION') && (
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Filter city..."
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm w-40 focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          )}

          <span className="text-xs font-semibold text-gray-500 ml-auto">
            {filtered.length} orders
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            <ShoppingBag className="w-10 h-10 mx-auto mb-2 text-gray-300" />
            <p className="font-medium">No orders found in this scope.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left">Order #</th>
                  <th className="px-4 py-3 text-left">Customer</th>
                  <th className="px-4 py-3 text-left">Restaurant &amp; City</th>
                  <th className="px-4 py-3 text-left">Total</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((o) => {
                  const canCancel =
                    o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && o.status !== 'REFUNDED';
                  const canReactivate =
                    o.status === 'CANCELLED' && o.paymentStatus !== 'REFUNDED';
                  const canRefund = o.paymentStatus !== 'REFUNDED' && o.status !== 'REFUNDED';
                  return (
                    <tr key={o.id} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3 font-mono font-semibold text-gray-900">
                        <div className="flex items-center gap-1.5">
                          {o.orderNumber}
                          {o.isRescueOrder && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px] font-sans font-bold">
                              <Leaf className="w-2.5 h-2.5" /> Rescue
                            </span>
                          )}
                          {o.disputeStatus === 'PENDING_REVIEW' && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-sans font-bold">
                              Dispute
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{o.customer.name}</p>
                        <p className="text-xs text-gray-500">{o.customer.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{o.restaurant.name}</p>
                        {o.restaurant.city && (
                          <span className="text-xs text-gray-500 inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-gray-400" />
                            {o.restaurant.city}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-900">
                        {formatMoney(o.total, o.currency || 'TRY')}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            o.status === 'DELIVERED'
                              ? 'bg-green-100 text-green-700'
                              : o.status === 'CANCELLED' || o.status === 'REFUNDED'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {o.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {new Date(o.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOrderId(o.id)}
                            className="px-2.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200 inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> Details
                          </button>
                          {!isReadOnlyOversight && canCancel && (
                            <button
                              type="button"
                              disabled={actionLoading === o.id}
                              onClick={() => void handleOrderAction('cancel_order', o)}
                              className="px-2.5 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold hover:bg-amber-100 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Cancel
                            </button>
                          )}
                          {!isReadOnlyOversight && canReactivate && (
                            <button
                              type="button"
                              disabled={actionLoading === o.id}
                              onClick={() => void handleOrderAction('reactivate_order', o)}
                              className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <PlayCircle className="w-3.5 h-3.5" /> Reactivate
                            </button>
                          )}
                          {!isReadOnlyOversight && canRefund && (
                            <button
                              type="button"
                              disabled={actionLoading === o.id}
                              onClick={() => void handleOrderAction('refund_order', o)}
                              className="px-2.5 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrderId && (
        <OrderDetailModal
          orderId={selectedOrderId}
          isOpen={Boolean(selectedOrderId)}
          onClose={() => setSelectedOrderId(null)}
          onUpdated={() => void fetchOrders()}
        />
      )}
    </div>
  );
}
