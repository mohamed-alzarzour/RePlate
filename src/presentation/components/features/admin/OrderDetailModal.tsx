'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Loader2,
  DollarSign,
  Package,
  MapPin,
  User,
  Bike,
  AlertTriangle,
  CheckCircle2,
  UserMinus,
  UserCheck,
  RotateCcw,
  ShieldAlert,
  Wrench,
  XCircle,
  Copy,
  Check,
  ScrollText,
  Clock,
  Store,
  Search,
} from 'lucide-react';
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
  isRescueOrder?: boolean;
  disputeStatus?: string | null;
  disputeResolutionNote?: string | null;
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  tax: number;
  tip: number;
  discount: number;
  total: number;
  refundedAmount?: number;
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
    changedBy?: string | null;
    createdAt: string;
    actor?: {
      id: string;
      name: string;
      email: string;
      role: string;
      employeeNumber?: string | null;
    } | null;
  }>;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
}

interface CancellationSummary {
  status: string;
  channel: string;
  reason: string | null;
  cancelledAt: string | null;
  paymentStatus: string;
  paymentMethod: string | null;
  refundedAmount: number;
  total: number;
  cancelledBy: {
    id: string | null;
    name: string;
    email: string | null;
    role: string;
    employeeNumber: string | null;
  } | null;
}

interface OrderActivityEntry {
  id: string;
  source: 'STATUS_HISTORY' | 'ADMIN_AUDIT' | 'PORTAL_LOG';
  title: string;
  description: string;
  actorName: string | null;
  actorRole: string | null;
  actorEmail: string | null;
  timestamp: string;
}

function getOrderStatusBadgeClass(status: string): string {
  switch (status) {
    case 'CANCELLED':
      return 'bg-red-100 text-red-800 border border-red-200';
    case 'REFUNDED':
      return 'bg-purple-100 text-purple-800 border border-purple-200';
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'PENDING':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    default:
      return 'bg-blue-100 text-blue-700 border border-blue-200';
  }
}

function formatRoleLabel(role: string | null | undefined): string {
  if (!role) return 'System';
  const r = role.toUpperCase();
  if (r === 'RESTAURANT_OWNER') return 'Restaurant Owner';
  if (r === 'ADMIN') return 'Administrator';
  if (r === 'COURIER') return 'Courier';
  if (r === 'CUSTOMER') return 'Customer';
  return role;
}

interface AvailableCourierOption {
  id: string;
  name: string;
  phone: string | null;
  city: string | null;
  vehicleType: string;
  isAvailable: boolean;
}

interface OrderDetailModalProps {
  orderId: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdated?: () => void;
}

export function OrderDetailModal({ orderId, isOpen, onClose, onUpdated }: OrderDetailModalProps) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [cancellationSummary, setCancellationSummary] = useState<CancellationSummary | null>(null);
  const [orderActivityTrail, setOrderActivityTrail] = useState<OrderActivityEntry[]>([]);
  const [availableCouriers, setAvailableCouriers] = useState<AvailableCourierOption[]>([]);
  const [isReadOnlyOversight, setIsReadOnlyOversight] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedOrderNum, setCopiedOrderNum] = useState(false);

  // Operational City/Regional Admin intervention controls
  const [activeTool, setActiveTool] = useState<
    null | 'reassign' | 'force_deliver' | 'force_cancel' | 'partial_refund' | 'resolve_dispute'
  >(null);
  const [selectedCourierId, setSelectedCourierId] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [refundAmountInput, setRefundAmountInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load order');
      }
      setOrder(data.order);
      setCancellationSummary(data.cancellationSummary || null);
      setOrderActivityTrail(data.orderActivityTrail || []);
      setAvailableCouriers(data.availableCouriers || []);
      setIsReadOnlyOversight(Boolean(data.isReadOnlyOversight));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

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
        setCancellationSummary(data.cancellationSummary || null);
        setOrderActivityTrail(data.orderActivityTrail || []);
        setAvailableCouriers(data.availableCouriers || []);
        setIsReadOnlyOversight(Boolean(data.isReadOnlyOversight));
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

  const executeIntervention = async (payload: Record<string, unknown>, successText: string) => {
    if (!order) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Intervention failed');
      setActionMessage({ type: 'ok', text: successText });
      setActiveTool(null);
      setReasonInput('');
      setRefundAmountInput('');
      setSelectedCourierId('');
      await loadOrder();
      onUpdated?.();
    } catch (err) {
      setActionMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Intervention failed',
      });
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const isTerminal = order ? ['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status) : true;
  const refundedSoFar = order?.refundedAmount ?? 0;
  const remainingRefundable = order
    ? Math.max(0, Math.round((order.total - refundedSoFar) * 100) / 100)
    : 0;
  const currency = order?.currency || 'TRY';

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
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 font-mono break-all">
                  Order #{order?.orderNumber || orderId}
                </h2>
                {order?.orderNumber && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(order.orderNumber);
                      setCopiedOrderNum(true);
                      setTimeout(() => setCopiedOrderNum(false), 1800);
                    }}
                    title="Copy full order number"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-gray-200 text-[11px] font-semibold text-gray-600 hover:bg-gray-100"
                  >
                    {copiedOrderNum ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy #
                      </>
                    )}
                  </button>
                )}
                {order?.orderNumber && (
                  <Link
                    href={`/admin/search?q=${encodeURIComponent(order.orderNumber)}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-50 border border-purple-200 text-[11px] font-semibold text-purple-700 hover:bg-purple-100"
                  >
                    <Search className="w-3 h-3" /> Full Search View
                  </Link>
                )}
              </div>
              {order && (
                <p className="text-xs text-gray-500 mt-0.5">
                  {new Date(order.createdAt).toLocaleString()} • {order.deliveryType} • Payment:{' '}
                  {order.paymentStatus}
                  {order.paymentMethod ? ` (${order.paymentMethod.replace(/_/g, ' ')})` : ''}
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
                {/* Dispute Alert Banner */}
                {order.disputeStatus && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                      order.disputeStatus === 'PENDING_REVIEW'
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    {order.disputeStatus === 'PENDING_REVIEW' ? (
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-bold">
                        {order.disputeStatus === 'PENDING_REVIEW'
                          ? 'Delivery Dispute Pending City Admin Review'
                          : 'Delivery Dispute Resolved'}
                      </p>
                      {order.disputeResolutionNote && (
                        <p className="mt-1 opacity-90">{order.disputeResolutionNote}</p>
                      )}
                    </div>
                  </div>
                )}

                {actionMessage && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-medium ${
                      actionMessage.type === 'ok'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                  >
                    {actionMessage.text}
                  </div>
                )}

                {/* Cancellation & Refund Forensics Banner — ALWAYS explains WHO cancelled, HOW, and WHY */}
                {cancellationSummary && (
                  <div className="p-4 rounded-2xl border border-red-200 bg-red-50/70 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-red-900">
                        <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          Order {cancellationSummary.status === 'REFUNDED' ? 'Refunded' : 'Cancelled'} — Forensics Summary
                        </span>
                      </div>
                      {cancellationSummary.cancelledAt && (
                        <span className="text-[11px] text-red-700 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(cancellationSummary.cancelledAt).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <div className="bg-white/90 border border-red-200/70 rounded-xl p-2.5">
                        <p className="text-[10px] uppercase font-bold tracking-wide text-gray-500">
                          Cancelled By
                        </p>
                        {cancellationSummary.cancelledBy ? (
                          <div className="mt-0.5 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-gray-900">
                                {cancellationSummary.cancelledBy.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">
                                {formatRoleLabel(cancellationSummary.cancelledBy.role)}
                              </span>
                              {cancellationSummary.cancelledBy.employeeNumber && (
                                <span className="font-mono text-[10px] text-gray-500">
                                  {cancellationSummary.cancelledBy.employeeNumber}
                                </span>
                              )}
                            </div>
                            {cancellationSummary.cancelledBy.email && (
                              <p className="text-[11px] text-gray-500">
                                {cancellationSummary.cancelledBy.email}
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="font-semibold text-gray-800 mt-0.5">
                            System / Automated Process
                          </p>
                        )}
                      </div>

                      <div className="bg-white/90 border border-red-200/70 rounded-xl p-2.5">
                        <p className="text-[10px] uppercase font-bold tracking-wide text-gray-500">
                          How It Was Cancelled
                        </p>
                        <p className="font-bold text-gray-900 mt-0.5">
                          {cancellationSummary.channel}
                        </p>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Payment: <strong>{cancellationSummary.paymentStatus}</strong>
                          {cancellationSummary.refundedAmount > 0
                            ? ` · Refunded ${formatMoney(cancellationSummary.refundedAmount, currency)}`
                            : cancellationSummary.paymentStatus === 'COMPLETED'
                              ? ' · No refund recorded yet'
                              : ''}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white/90 border border-red-200/70 rounded-xl p-2.5">
                      <p className="text-[10px] uppercase font-bold tracking-wide text-gray-500">
                        Cancellation Reason / Note
                      </p>
                      <p className="text-gray-900 font-medium mt-0.5">
                        {cancellationSummary.reason || 'No cancellation reason was entered.'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1">Status</p>
                    <span
                      className={`font-semibold px-2.5 py-0.5 rounded-full text-xs ${getOrderStatusBadgeClass(order.status)}`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Store className="w-3.5 h-3.5" /> Restaurant
                      </span>
                      {order.restaurant?.id && (
                        <Link
                          href={`/admin/restaurants?openLogs=${encodeURIComponent(order.restaurant.id)}`}
                          onClick={onClose}
                          className="text-[11px] font-semibold text-purple-600 hover:underline"
                        >
                          Partner Logs →
                        </Link>
                      )}
                    </p>
                    <p className="font-semibold text-gray-900">
                      {order.restaurant?.name || 'Unknown'} ({order.restaurant?.city || '-'})
                    </p>
                  </div>
                  {order.customer && (
                    <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                      <p className="text-xs text-gray-500 mb-1 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5" /> Customer
                        </span>
                        <Link
                          href={`/admin/search?q=${encodeURIComponent(order.customer.email)}`}
                          onClick={onClose}
                          className="text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          Inspect →
                        </Link>
                      </p>
                      <p className="font-semibold text-gray-900">{order.customer.name}</p>
                      <p className="text-xs text-gray-500">
                        {order.customer.email}
                        {order.customer.phone ? ` • ${order.customer.phone}` : ''}
                      </p>
                    </div>
                  )}
                  <div className="bg-gray-50 p-3.5 rounded-xl border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        {order.courier ? (
                          <Bike className="w-3.5 h-3.5" />
                        ) : (
                          <MapPin className="w-3.5 h-3.5" />
                        )}
                        {order.courier ? 'Assigned Courier' : 'Delivery Address'}
                      </span>
                      {order.courier?.id && (
                        <Link
                          href={`/admin/couriers?inspectCourier=${encodeURIComponent(order.courier.id)}&inspectTab=logs`}
                          onClick={onClose}
                          className="text-[11px] font-semibold text-purple-600 hover:underline"
                        >
                          Courier Logs →
                        </Link>
                      )}
                    </p>
                    <p className="font-semibold text-gray-900 text-xs">
                      {order.courier
                        ? `${order.courier.name}${order.courier.phone ? ` (${order.courier.phone})` : ''}`
                        : order.deliveryAddress || 'Self Pickup'}
                    </p>
                  </div>
                </div>

                {/* Operational City / Regional Admin Intervention Toolkit */}
                {!isReadOnlyOversight && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-emerald-600" />
                        City Admin Intervention Toolkit
                      </h3>
                      {remainingRefundable > 0 && (
                        <span className="text-[11px] font-medium text-slate-500">
                          Refundable: {formatMoney(remainingRefundable, currency)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {!isTerminal && order.deliveryType === 'DELIVERY' && order.courier && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const reason = prompt(
                              `Reason for unassigning ${order.courier?.name} from #${order.orderNumber}:`
                            );
                            if (reason === null) return;
                            void executeIntervention(
                              { action: 'unassign_courier', reason: reason.trim() || undefined },
                              'Courier unassigned and order returned to queue.'
                            );
                          }}
                          className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-lg text-xs font-semibold hover:bg-amber-50 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <UserMinus className="w-3.5 h-3.5" /> Unassign Courier
                        </button>
                      )}

                      {!isTerminal && order.deliveryType === 'DELIVERY' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setActiveTool(activeTool === 'reassign' ? null : 'reassign')}
                          className="px-3 py-1.5 bg-white border border-blue-300 text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-50 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Reassign Courier
                        </button>
                      )}

                      {!isTerminal && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setActiveTool(activeTool === 'force_deliver' ? null : 'force_deliver')
                          }
                          className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-700 rounded-lg text-xs font-semibold hover:bg-emerald-50 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Force Mark Delivered
                        </button>
                      )}

                      {remainingRefundable > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setActiveTool(activeTool === 'partial_refund' ? null : 'partial_refund')
                          }
                          className="px-3 py-1.5 bg-white border border-purple-300 text-purple-700 rounded-lg text-xs font-semibold hover:bg-purple-50 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Partial Refund
                        </button>
                      )}

                      {order.disputeStatus === 'PENDING_REVIEW' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setActiveTool(
                              activeTool === 'resolve_dispute' ? null : 'resolve_dispute'
                            )
                          }
                          className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" /> Resolve Dispute
                        </button>
                      )}
                    </div>

                    {activeTool === 'reassign' && (
                      <div className="p-3 bg-white border border-blue-200 rounded-xl space-y-2.5">
                        <label className="block text-xs font-semibold text-gray-700">
                          Select Active Courier in {order.restaurant?.city}
                        </label>
                        {availableCouriers.length === 0 ? (
                          <p className="text-xs text-amber-700">
                            No active couriers registered in {order.restaurant?.city}.
                          </p>
                        ) : (
                          <select
                            value={selectedCourierId}
                            onChange={(e) => setSelectedCourierId(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs bg-white"
                          >
                            <option value="">Choose courier...</option>
                            {availableCouriers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.vehicleType} • {c.isAvailable ? 'Online' : 'Offline'})
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                          placeholder="Optional note..."
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || !selectedCourierId}
                          onClick={() =>
                            void executeIntervention(
                              {
                                action: 'reassign_courier',
                                courierId: selectedCourierId,
                                reason: reasonInput.trim() || undefined,
                              },
                              'Order reassigned to selected city courier.'
                            )
                          }
                          className="px-3.5 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 disabled:opacity-50"
                        >
                          Confirm Reassignment
                        </button>
                      </div>
                    )}

                    {activeTool === 'force_deliver' && (
                      <div className="p-3 bg-white border border-emerald-200 rounded-xl space-y-2.5">
                        <p className="text-xs text-gray-600">
                          Use this if the customer&apos;s phone died during a Nightly Rescue PIN
                          handoff or courier app lost signal after confirmed delivery.
                        </p>
                        <input
                          type="text"
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                          placeholder="Required audit reason (min 5 chars)..."
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                        />
                        <button
                          type="button"
                          disabled={busy || reasonInput.trim().length < 5}
                          onClick={() =>
                            void executeIntervention(
                              {
                                action: 'force_status',
                                status: 'DELIVERED',
                                reason: reasonInput.trim(),
                              },
                              'Order force-completed as DELIVERED.'
                            )
                          }
                          className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          Confirm Force Delivered
                        </button>
                      </div>
                    )}

                    {activeTool === 'partial_refund' && (
                      <div className="p-3 bg-white border border-purple-200 rounded-xl space-y-2.5">
                        <div className="grid sm:grid-cols-2 gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={remainingRefundable}
                            value={refundAmountInput}
                            onChange={(e) => setRefundAmountInput(e.target.value)}
                            placeholder={`Amount (max ${remainingRefundable})`}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                          />
                          <input
                            type="text"
                            value={reasonInput}
                            onChange={(e) => setReasonInput(e.target.value)}
                            placeholder="Reason (e.g., missing item, min 5 chars)"
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            !Number(refundAmountInput) ||
                            Number(refundAmountInput) <= 0 ||
                            reasonInput.trim().length < 5
                          }
                          onClick={() =>
                            void executeIntervention(
                              {
                                action: 'partial_refund',
                                amount: Number(refundAmountInput),
                                reason: reasonInput.trim(),
                              },
                              'Partial refund issued and audit logged.'
                            )
                          }
                          className="px-3.5 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 disabled:opacity-50"
                        >
                          Issue Partial Refund
                        </button>
                      </div>
                    )}

                    {activeTool === 'resolve_dispute' && (
                      <div className="p-3 bg-white border border-red-200 rounded-xl space-y-2.5">
                        <textarea
                          rows={2}
                          value={reasonInput}
                          onChange={(e) => setReasonInput(e.target.value)}
                          placeholder="Resolution summary sent to customer & restaurant (min 5 chars)..."
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                        />
                        {remainingRefundable > 0 && (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max={remainingRefundable}
                            value={refundAmountInput}
                            onChange={(e) => setRefundAmountInput(e.target.value)}
                            placeholder={`Optional refund amount (0 - ${remainingRefundable})`}
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
                          />
                        )}
                        <button
                          type="button"
                          disabled={busy || reasonInput.trim().length < 5}
                          onClick={() =>
                            void executeIntervention(
                              {
                                action: 'resolve_dispute',
                                resolutionNote: reasonInput.trim(),
                                refundAmount: refundAmountInput ? Number(refundAmountInput) : 0,
                              },
                              'Delivery dispute marked RESOLVED.'
                            )
                          }
                          className="px-3.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                        >
                          Mark Dispute Resolved
                        </button>
                      </div>
                    )}
                  </div>
                )}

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
                          {formatMoney(item.totalPrice, currency)}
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
                      <span>{formatMoney(order.subtotal, currency)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Delivery Fee</span>
                      <span>{formatMoney(order.deliveryFee, currency)}</span>
                    </div>
                    <div className="flex justify-between text-gray-600">
                      <span>Tax &amp; Service Fee</span>
                      <span>{formatMoney(order.tax + order.serviceFee, currency)}</span>
                    </div>
                    {order.tip > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Courier Tip</span>
                        <span>{formatMoney(order.tip, currency)}</span>
                      </div>
                    )}
                    {order.discount > 0 && (
                      <div className="flex justify-between text-green-600">
                        <span>Discount</span>
                        <span>-{formatMoney(order.discount, currency)}</span>
                      </div>
                    )}
                    <div className="pt-2 mt-2 border-t border-gray-200 flex justify-between font-bold text-gray-900 text-base">
                      <span>Total</span>
                      <span>{formatMoney(order.total, currency)}</span>
                    </div>
                    {refundedSoFar > 0 && (
                      <div className="flex justify-between text-purple-700 font-semibold text-xs pt-1">
                        <span>Refunded to Date</span>
                        <span>-{formatMoney(refundedSoFar, currency)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Full Audit, Status & Portal Activity Trail (Always Shows WHO Did What) */}
                <div>
                  <h3 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2">
                    <ScrollText className="w-4 h-4 text-purple-600" />
                    Order Activity &amp; Audit Timeline (
                    {orderActivityTrail.length > 0
                      ? orderActivityTrail.length
                      : order.statusHistory?.length || 0}
                    )
                  </h3>
                  {orderActivityTrail.length > 0 ? (
                    <div className="space-y-2 text-xs">
                      {orderActivityTrail.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                  entry.source === 'ADMIN_AUDIT'
                                    ? 'bg-purple-100 text-purple-800'
                                    : entry.source === 'PORTAL_LOG'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {entry.source === 'ADMIN_AUDIT'
                                  ? 'ADMIN AUDIT'
                                  : entry.source === 'PORTAL_LOG'
                                    ? 'PORTAL LOG'
                                    : 'STATUS'}
                              </span>
                              <span className="font-bold text-gray-900">{entry.title}</span>
                            </div>
                            <span className="text-[11px] text-gray-400">
                              {new Date(entry.timestamp).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-gray-700">{entry.description}</p>
                          <p className="text-[11px] text-gray-500">
                            Actor:{' '}
                            <strong className="text-gray-800">
                              {entry.actorName || 'System'}
                            </strong>{' '}
                            ({formatRoleLabel(entry.actorRole)})
                            {entry.actorEmail ? ` · ${entry.actorEmail}` : ''}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : order.statusHistory && order.statusHistory.length > 0 ? (
                    <div className="space-y-1.5 text-xs">
                      {order.statusHistory.map((h) => (
                        <div
                          key={h.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-gray-50 rounded-lg"
                        >
                          <div>
                            <span className="font-semibold text-gray-800">
                              {h.status.replace(/_/g, ' ')}
                              {h.note ? ` — ${h.note}` : ''}
                            </span>
                            {h.actor && (
                              <p className="text-[11px] text-gray-500 mt-0.5">
                                By <strong>{h.actor.name}</strong> ({formatRoleLabel(h.actor.role)})
                              </p>
                            )}
                          </div>
                          <span className="text-gray-400">
                            {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500 p-3 bg-gray-50 rounded-xl border border-gray-200">
                      Order placed on {new Date(order.createdAt).toLocaleString()} — no additional
                      status transitions recorded yet.
                    </p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
