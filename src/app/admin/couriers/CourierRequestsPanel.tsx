// Admin Courier Governance Requests Panel (Area/City Transfers & Quit/Resignation Approvals)
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  LogOut,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Clock,
  Crown,
  Bike,
  History,
  ScrollText,
  X,
  Phone,
  AlertTriangle,
} from 'lucide-react';

interface AdminCourierRequestRow {
  id: string;
  type: 'CITY_CHANGE' | 'QUIT_COURIER';
  currentCity: string | null;
  requestedCity: string | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByAdmin?: { id: string; name: string; employeeNumber: string | null } | null;
  createdAt: string;
  activeDeliveryCount: number;
  courier: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    city: string | null;
    vehicleType: string;
    licensePlate: string | null;
    isAvailable: boolean;
    totalDeliveries: number;
    rating: number;
  };
}

interface CourierRequestsPanelProps {
  scopeMode: 'region' | 'direct';
  onPendingCountChange?: (count: number) => void;
  onProcessed?: () => void;
  onInspectCourier?: (courierUserId: string, initialTab?: 'history' | 'logs') => void;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-700',
  CANCELLED: 'bg-gray-100 text-gray-600',
};

export function CourierRequestsPanel({
  scopeMode,
  onPendingCountChange,
  onProcessed,
  onInspectCourier,
}: CourierRequestsPanelProps) {
  const [requests, setRequests] = useState<AdminCourierRequestRow[]>([]);
  const [counts, setCounts] = useState({
    ALL: 0,
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    CITY_CHANGE_PENDING: 0,
    QUIT_PENDING: 0,
  });
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>(
    'PENDING'
  );
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<{
    req: AdminCourierRequestRow;
    action: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: statusFilter, scope: scopeMode });
      const res = await fetch(`/api/admin/courier-requests?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load courier requests');
      setRequests(data.requests || []);
      if (data.counts) {
        setCounts({
          ALL: data.counts.ALL || 0,
          PENDING: data.counts.PENDING || 0,
          APPROVED: data.counts.APPROVED || 0,
          REJECTED: data.counts.REJECTED || 0,
          CITY_CHANGE_PENDING: data.counts.CITY_CHANGE_PENDING || 0,
          QUIT_PENDING: data.counts.QUIT_PENDING || 0,
        });
        onPendingCountChange?.(data.counts.PENDING || 0);
      }
      setIsReadOnly(Boolean(data.isReadOnlyOversight));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courier requests');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, scopeMode, onPendingCountChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams({ status: statusFilter, scope: scopeMode });
        const res = await fetch(`/api/admin/courier-requests?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load courier requests');
        setRequests(data.requests || []);
        if (data.counts) {
          setCounts({
            ALL: data.counts.ALL || 0,
            PENDING: data.counts.PENDING || 0,
            APPROVED: data.counts.APPROVED || 0,
            REJECTED: data.counts.REJECTED || 0,
            CITY_CHANGE_PENDING: data.counts.CITY_CHANGE_PENDING || 0,
            QUIT_PENDING: data.counts.QUIT_PENDING || 0,
          });
          onPendingCountChange?.(data.counts.PENDING || 0);
        }
        setIsReadOnly(Boolean(data.isReadOnlyOversight));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load courier requests');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, scopeMode, onPendingCountChange]);

  const handleConfirmReview = async () => {
    if (!reviewTarget) return;
    if (reviewTarget.action === 'REJECT' && reviewNote.trim().length < 3) {
      setError('Please provide a clear rejection reason.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(
        `/api/admin/courier-requests/${encodeURIComponent(reviewTarget.req.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: reviewTarget.action,
            reviewNote: reviewNote.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to review courier request');
      setSuccessMsg(data.message || 'Courier request updated.');
      setReviewTarget(null);
      setReviewNote('');
      await fetchRequests();
      onProcessed?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to review courier request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {isReadOnly && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-purple-600 shrink-0" />
            <strong>Global Oversight · Read-Only:</strong> Local City and Regional Admins approve
            or reject courier area transfers and resignations in their jurisdiction.
          </span>
          <span className="px-2 py-0.5 bg-white border border-purple-200 rounded-full text-[10px] font-bold text-purple-700">
            READ-ONLY
          </span>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'PENDING', label: `Pending (${counts.PENDING})` },
              { key: 'APPROVED', label: `Approved (${counts.APPROVED})` },
              { key: 'REJECTED', label: `Rejected (${counts.REJECTED})` },
              { key: 'ALL', label: `All (${counts.ALL})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => setStatusFilter(pill.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                statusFilter === pill.key
                  ? 'bg-gray-900 text-white'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
          <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full">
            Area Transfers Pending: {counts.CITY_CHANGE_PENDING}
          </span>
          <span className="px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full">
            Resignations Pending: {counts.QUIT_PENDING}
          </span>
        </div>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 flex justify-center text-gray-400">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : requests.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-emerald-300" />
            <p className="font-medium text-sm text-gray-700">
              No courier area transfer or resignation requests in this filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {requests.map((r) => (
              <div
                key={r.id}
                className="p-4 flex flex-wrap items-start justify-between gap-4 hover:bg-gray-50/70"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        r.type === 'CITY_CHANGE'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}
                    >
                      {r.type === 'CITY_CHANGE' ? (
                        <>
                          <MapPin className="w-3 h-3" /> Area Transfer
                        </>
                      ) : (
                        <>
                          <LogOut className="w-3 h-3" /> Quit Courier
                        </>
                      )}
                    </span>
                    <p className="font-bold text-sm text-gray-900">{r.courier.name}</p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        STATUS_BADGE[r.status] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {r.status}
                    </span>
                    {r.activeDeliveryCount > 0 && r.status === 'PENDING' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> {r.activeDeliveryCount} Active
                        Deliver{r.activeDeliveryCount === 1 ? 'y' : 'ies'}
                      </span>
                    )}
                  </div>

                  {r.type === 'CITY_CHANGE' && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-50/70 border border-blue-200 rounded-xl text-xs font-bold text-blue-900">
                      <span>{r.currentCity || 'Unset'}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                      <span>{r.requestedCity}</span>
                    </div>
                  )}

                  <p className="text-xs text-gray-700">
                    <strong>Courier Reason:</strong> {r.reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    <span>{r.courier.email}</span>
                    {r.courier.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" /> {r.courier.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <Bike className="w-3.5 h-3.5 text-sky-600" /> {r.courier.vehicleType}
                      {r.courier.licensePlate ? ` (${r.courier.licensePlate})` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 text-gray-400">
                      <Clock className="w-3 h-3" /> {new Date(r.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {r.reviewNote && (
                    <p className="text-xs text-gray-600">
                      <strong>Review Note ({r.reviewedByAdmin?.name || 'Admin'}):</strong>{' '}
                      {r.reviewNote}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {onInspectCourier && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectCourier(r.courier.id, 'history')}
                        className="px-2.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" /> History
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectCourier(r.courier.id, 'logs')}
                        className="px-2.5 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ScrollText className="w-3.5 h-3.5" /> Logs
                      </button>
                    </>
                  )}
                  {!isReadOnly && r.status === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ req: r, action: 'APPROVE' });
                          setReviewNote('');
                        }}
                        className="px-3 py-1.5 bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ req: r, action: 'REJECT' });
                          setReviewNote('');
                        }}
                        className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approve / Reject Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !submitting && setReviewTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-gray-900">
                {reviewTarget.action === 'APPROVE' ? 'Approve' : 'Reject'}{' '}
                {reviewTarget.req.type === 'CITY_CHANGE'
                  ? 'Area Transfer Request'
                  : 'Courier Resignation'}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewTarget(null)}
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-gray-700">
                Courier: <strong>{reviewTarget.req.courier.name}</strong> (
                {reviewTarget.req.courier.email})
              </p>
              {reviewTarget.req.type === 'CITY_CHANGE' ? (
                <p className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 font-semibold">
                  Transfer: {reviewTarget.req.currentCity || 'Unset'} →{' '}
                  {reviewTarget.req.requestedCity}
                </p>
              ) : (
                <p className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900">
                  Approving returns this courier cleanly to a standard <strong>Customer</strong>{' '}
                  account (status: RESIGNED) and sets them offline.
                </p>
              )}
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Admin Note {reviewTarget.action === 'REJECT' ? '(required) *' : '(optional)'}
                </label>
                <textarea
                  rows={3}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder={
                    reviewTarget.action === 'REJECT'
                      ? 'Explain why this request is declined...'
                      : 'Optional note sent to the courier...'
                  }
                  className="w-full p-3 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  submitting ||
                  (reviewTarget.action === 'REJECT' && reviewNote.trim().length < 3)
                }
                onClick={() => void handleConfirmReview()}
                className={`px-4 py-2 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                  reviewTarget.action === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm {reviewTarget.action === 'APPROVE' ? 'Approval' : 'Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
