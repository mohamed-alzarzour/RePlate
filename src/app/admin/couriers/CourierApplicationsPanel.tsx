// Area-Scoped Courier Applications Queue & Verification Drawer (Embedded inside /admin/couriers)
'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import {
  FileCheck2,
  MapPin,
  Phone,
  Bike,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Loader2,
  AlertCircle,
  X,
  Send,
  Crown,
  Clock,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
  Ban,
  History,
  ScrollText,
} from 'lucide-react';

interface AppMessage {
  id: string;
  content: string;
  isFromAdmin: boolean;
  attachmentUrl?: string | null;
  createdAt: string;
  sender?: { id: string; name: string; role: string } | null;
}

export interface AdminCourierApplication {
  id: string;
  city: string;
  phone: string;
  vehicleType: string;
  licensePlate: string | null;
  licenseNumber: string | null;
  nationalIdNumber: string | null;
  licenseImageUrl: string | null;
  vehicleImageUrl: string | null;
  notes: string | null;
  status: 'PENDING' | 'MORE_INFO_REQUESTED' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
  };
  reviewedByAdmin?: {
    id: string;
    name: string;
    employeeNumber: string | null;
  } | null;
  messages: AppMessage[];
}

interface CourierApplicationsPanelProps {
  scopeMode: 'region' | 'direct';
  mode?: 'applications' | 'suspended';
  onPendingCountChange?: (count: number) => void;
  onSuspendedCountChange?: (count: number) => void;
  onApproved?: () => void;
  onInspectCourier?: (courierUserId: string, initialTab?: 'history' | 'logs') => void;
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'bg-blue-100 text-blue-800',
  MORE_INFO_REQUESTED: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-800',
  SUSPENDED: 'bg-rose-100 text-rose-800',
};

export function CourierApplicationsPanel({
  scopeMode,
  mode = 'applications',
  onPendingCountChange,
  onSuspendedCountChange,
  onApproved,
  onInspectCourier,
}: CourierApplicationsPanelProps) {
  const isSuspendedView = mode === 'suspended';
  const [applications, setApplications] = useState<AdminCourierApplication[]>([]);
  const [counts, setCounts] = useState({
    ALL: 0,
    PENDING: 0,
    MORE_INFO_REQUESTED: 0,
    APPROVED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
  });
  const [statusFilter, setStatusFilter] = useState(isSuspendedView ? 'SUSPENDED' : 'ALL');
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickReinstatingId, setQuickReinstatingId] = useState<string | null>(null);

  // Selected review modal
  const [selected, setSelected] = useState<AdminCourierApplication | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const effectiveStatusParam = isSuspendedView ? 'SUSPENDED' : statusFilter;

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: effectiveStatusParam, scope: scopeMode });
      const res = await fetch(`/api/admin/courier-applications?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load courier applications');
      const rawList: AdminCourierApplication[] = data.applications || [];
      const list = isSuspendedView
        ? rawList.filter((a) => a.status === 'SUSPENDED')
        : rawList.filter((a) => a.status !== 'SUSPENDED');
      setApplications(list);
      if (data.counts) {
        const nonSuspendedAll = Math.max(
          0,
          (data.counts.ALL || 0) - (data.counts.SUSPENDED || 0)
        );
        setCounts({
          ALL: nonSuspendedAll,
          PENDING: data.counts.PENDING || 0,
          MORE_INFO_REQUESTED: data.counts.MORE_INFO_REQUESTED || 0,
          APPROVED: data.counts.APPROVED || 0,
          REJECTED: data.counts.REJECTED || 0,
          SUSPENDED: data.counts.SUSPENDED || 0,
        });
        onPendingCountChange?.(
          (data.counts.PENDING || 0) + (data.counts.MORE_INFO_REQUESTED || 0)
        );
        onSuspendedCountChange?.(data.counts.SUSPENDED || 0);
      }
      setIsReadOnly(Boolean(data.isReadOnlyOversight));
      setSelected((prev) => (prev ? list.find((a) => a.id === prev.id) || prev : null));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courier applications');
    } finally {
      setLoading(false);
    }
  }, [effectiveStatusParam, scopeMode, isSuspendedView, onPendingCountChange, onSuspendedCountChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams({ status: effectiveStatusParam, scope: scopeMode });
        const res = await fetch(`/api/admin/courier-applications?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load courier applications');
        const rawList: AdminCourierApplication[] = data.applications || [];
        const list = isSuspendedView
          ? rawList.filter((a) => a.status === 'SUSPENDED')
          : rawList.filter((a) => a.status !== 'SUSPENDED');
        setApplications(list);
        if (data.counts) {
          const nonSuspendedAll = Math.max(
            0,
            (data.counts.ALL || 0) - (data.counts.SUSPENDED || 0)
          );
          setCounts({
            ALL: nonSuspendedAll,
            PENDING: data.counts.PENDING || 0,
            MORE_INFO_REQUESTED: data.counts.MORE_INFO_REQUESTED || 0,
            APPROVED: data.counts.APPROVED || 0,
            REJECTED: data.counts.REJECTED || 0,
            SUSPENDED: data.counts.SUSPENDED || 0,
          });
          onPendingCountChange?.(
            (data.counts.PENDING || 0) + (data.counts.MORE_INFO_REQUESTED || 0)
          );
          onSuspendedCountChange?.(data.counts.SUSPENDED || 0);
        }
        setIsReadOnly(Boolean(data.isReadOnlyOversight));
        setSelected((prev) => (prev ? list.find((a) => a.id === prev.id) || prev : null));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load courier applications');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [effectiveStatusParam, scopeMode, isSuspendedView, onPendingCountChange, onSuspendedCountChange]);

  const handleQuickReinstate = async (app: AdminCourierApplication) => {
    if (isReadOnly) return;
    if (
      !confirm(
        `Reinstate ${app.user.name} as an active Courier in ${app.city}? Their Courier Portal will be restored immediately.`
      )
    ) {
      return;
    }
    setQuickReinstatingId(app.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/courier-applications/${encodeURIComponent(app.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REINSTATE',
          note: 'Courier privileges reinstated from Suspended Couriers list.',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reinstate courier');
      await fetchApplications();
      onApproved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reinstate courier');
    } finally {
      setQuickReinstatingId(null);
    }
  };

  const handleReviewAction = async (
    action: 'REQUEST_INFO' | 'APPROVE' | 'REJECT' | 'REPLY' | 'REINSTATE'
  ) => {
    if (!selected || isReadOnly) return;
    if ((action === 'REQUEST_INFO' || action === 'REJECT' || action === 'REPLY') && noteInput.trim().length < 3) {
      setActionError(
        action === 'REQUEST_INFO'
          ? 'Please enter a message explaining what details or documents you need.'
          : action === 'REPLY'
            ? 'Please enter a reply message to send to the courier.'
            : 'Please enter a rejection reason.'
      );
      return;
    }

    setActionBusy(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/api/admin/courier-applications/${encodeURIComponent(selected.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, note: noteInput.trim() || undefined }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Review action failed');
      setNoteInput('');
      await fetchApplications();
      if (action === 'APPROVE' || action === 'REINSTATE') {
        onApproved?.();
      }
      if (action === 'APPROVE' || action === 'REJECT' || action === 'REINSTATE') {
        setSelected(null);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Review action failed');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {isReadOnly && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-purple-600 shrink-0" />
            <strong>Global Oversight · Read-Only:</strong> Local City and Regional Admins verify
            documents and approve courier applicants in their area.
          </span>
          <span className="px-2 py-0.5 bg-white border border-purple-200 rounded-full text-[10px] font-bold text-purple-700">
            READ-ONLY
          </span>
        </div>
      )}

      {/* Dedicated Suspended Couriers Banner OR Application Status Filter Pills */}
      {isSuspendedView ? (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Ban className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-bold text-rose-900">
                Suspended Couriers ({counts.SUSPENDED})
              </h3>
              <p className="text-xs text-rose-800 mt-0.5">
                Suspended couriers are reverted to standard Customer accounts and removed from the
                Active Fleet. Review their suspension reason, inspect historical delivery logs,
                answer appeals, or reinstate them below.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'ALL', label: `All (${counts.ALL})` },
              { key: 'PENDING', label: `Pending (${counts.PENDING})` },
              { key: 'MORE_INFO_REQUESTED', label: `Info Requested (${counts.MORE_INFO_REQUESTED})` },
              { key: 'APPROVED', label: `Approved (${counts.APPROVED})` },
              { key: 'REJECTED', label: `Rejected (${counts.REJECTED})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                statusFilter === tab.key
                  ? 'bg-gray-900 text-white'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Applications / Suspended List */}
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : applications.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            {isSuspendedView ? (
              <>
                <ShieldCheck className="w-10 h-10 mx-auto mb-2 text-emerald-300" />
                <p className="font-medium text-sm text-gray-700">
                  No suspended couriers in your area.
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Any courier suspended from the Active Fleet will be listed here.
                </p>
              </>
            ) : (
              <>
                <FileCheck2 className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                <p className="font-medium text-sm">No courier applications in this view.</p>
              </>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {applications.map((app) => (
              <div
                key={app.id}
                className="p-4 flex flex-wrap items-start justify-between gap-4 hover:bg-gray-50/80"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-sm text-gray-900">{app.user.name}</p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        STATUS_BADGE[app.status] || 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {app.status.replace(/_/g, ' ')}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[11px] font-semibold">
                      <MapPin className="w-3 h-3" /> {app.city}
                    </span>
                    {isSuspendedView && app.messages.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-[11px] font-semibold">
                        <MessageSquare className="w-3 h-3" /> {app.messages.length} msg
                        {app.messages.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    <span>{app.user.email}</span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" /> {app.phone}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-gray-700">
                      <Bike className="w-3.5 h-3.5 text-sky-600" /> {app.vehicleType}
                      {app.licensePlate ? ` (${app.licensePlate})` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 text-gray-400">
                      <Clock className="w-3 h-3" />{' '}
                      {isSuspendedView && app.reviewedAt
                        ? `Suspended ${new Date(app.reviewedAt).toLocaleString()}`
                        : new Date(app.createdAt).toLocaleDateString()}
                    </span>
                    {isSuspendedView && app.reviewedByAdmin && (
                      <span className="text-gray-500">
                        by <strong>{app.reviewedByAdmin.name}</strong>
                      </span>
                    )}
                  </div>
                  {isSuspendedView && app.reviewNote && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 max-w-2xl">
                      <strong className="text-rose-800">Suspension Reason:</strong> {app.reviewNote}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {isSuspendedView && onInspectCourier && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectCourier(app.user.id, 'history')}
                        className="px-3 py-2 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" /> History
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectCourier(app.user.id, 'logs')}
                        className="px-3 py-2 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ScrollText className="w-3.5 h-3.5" /> Logs
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(app);
                      setNoteInput('');
                      setActionError(null);
                    }}
                    className="px-3.5 py-2 bg-sky-600 text-white rounded-xl text-xs font-bold hover:bg-sky-700 inline-flex items-center gap-1.5"
                  >
                    {isSuspendedView ? (
                      <>
                        <MessageSquare className="w-3.5 h-3.5" />
                        {isReadOnly ? 'View Details' : 'Appeal & Reply'}
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="w-3.5 h-3.5" />
                        {isReadOnly ? 'Inspect Application' : 'Review & Verify'}
                      </>
                    )}
                  </button>
                  {isSuspendedView && !isReadOnly && (
                    <button
                      type="button"
                      disabled={quickReinstatingId === app.id}
                      onClick={() => void handleQuickReinstate(app)}
                      className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {quickReinstatingId === app.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      Reinstate
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Application Verification Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Courier Application — {selected.user.name}
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {selected.city} · {selected.vehicleType}
                  {selected.licensePlate ? ` (${selected.licensePlate})` : ''} · {selected.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close application modal"
                className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {actionError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {actionError}
                </div>
              )}

              {/* Details Grid */}
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">Phone</p>
                  <p className="font-bold text-gray-900 mt-0.5">{selected.phone}</p>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">Driver&apos;s License #</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selected.licenseNumber || 'Not provided'}
                  </p>
                </div>
                <div className="p-3 bg-gray-50 rounded-xl">
                  <p className="text-gray-500">National ID #</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selected.nationalIdNumber || 'Not provided'}
                  </p>
                </div>
              </div>

              {/* Uploaded Verification Photos */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="border border-gray-200 rounded-xl p-3">
                  <p className="text-xs font-bold text-gray-700 mb-2">Driver&apos;s License / ID Photo</p>
                  {selected.licenseImageUrl ? (
                    <a
                      href={selected.licenseImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block relative h-40 rounded-lg overflow-hidden bg-gray-100 group"
                    >
                      <Image
                        src={selected.licenseImageUrl}
                        alt="License photo"
                        fill
                        className="object-cover"
                        unoptimized
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-1 bg-black/70 text-white rounded text-[10px] font-semibold inline-flex items-center gap-1">
                        <ExternalLink className="w-3 h-3" /> Open Full Size
                      </span>
                    </a>
                  ) : (
                    <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-lg flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> No license photo uploaded yet
                    </p>
                  )}
                </div>

                <div className="border border-gray-200 rounded-xl p-3">
                  <p className="text-xs font-bold text-gray-700 mb-2">Vehicle Photo</p>
                  {selected.vehicleImageUrl ? (
                    <a
                      href={selected.vehicleImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block relative h-40 rounded-lg overflow-hidden bg-gray-100 group"
                    >
                      <Image
                        src={selected.vehicleImageUrl}
                        alt="Vehicle photo"
                        fill
                        className="object-cover"
                        unoptimized
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-1 bg-black/70 text-white rounded text-[10px] font-semibold inline-flex items-center gap-1">
                        <ExternalLink className="w-3 h-3" /> Open Full Size
                      </span>
                    </a>
                  ) : (
                    <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-lg">
                      No vehicle photo uploaded.
                    </p>
                  )}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="border border-gray-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-gray-50 border-b border-gray-100 text-xs font-bold text-gray-700 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
                  Verification Q&amp;A Thread ({selected.messages.length})
                </div>
                <div className="p-3.5 space-y-2.5 max-h-52 overflow-y-auto">
                  {selected.messages.length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-3">No messages exchanged yet.</p>
                  ) : (
                    selected.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl text-xs ${
                          m.isFromAdmin
                            ? 'bg-indigo-50 text-indigo-950 border border-indigo-200'
                            : 'bg-gray-50 text-gray-800 border border-gray-200'
                        }`}
                      >
                        <p className="font-bold text-[11px] mb-0.5">
                          {m.isFromAdmin ? `${m.sender?.name || 'Admin'} (Admin)` : selected.user.name}{' '}
                          · {new Date(m.createdAt).toLocaleString()}
                        </p>
                        <p>{m.content}</p>
                        {m.attachmentUrl && (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block mt-1 underline font-semibold text-sky-700"
                          >
                            View Attached Document
                          </a>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Action Controls (City & Regional Admins on Pending / Info Requested / Suspended) */}
              {!isReadOnly && selected.status === 'SUSPENDED' && (
                <div className="space-y-3 pt-1">
                  {selected.reviewNote && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900">
                      <strong>Suspension Reason:</strong> {selected.reviewNote}
                    </div>
                  )}
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Reply to this suspended courier's appeal or add a note before reinstating their courier access..."
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                  />
                  <div className="flex flex-wrap gap-2 justify-end">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReviewAction('REPLY')}
                      className="px-3.5 py-2 bg-sky-50 text-sky-800 border border-sky-200 rounded-xl text-xs font-bold hover:bg-sky-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Reply
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReviewAction('REINSTATE')}
                      className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
                    >
                      {actionBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5" />
                      )}
                      Reinstate Courier
                    </button>
                  </div>
                </div>
              )}

              {!isReadOnly &&
                (selected.status === 'PENDING' || selected.status === 'MORE_INFO_REQUESTED') && (
                  <div className="space-y-3 pt-1">
                    <textarea
                      rows={3}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Write a message asking for clearer license/ID photos, a welcome note for approval, or a rejection reason..."
                      className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-sky-500 outline-none"
                    />

                    <div className="flex flex-wrap gap-2 justify-end">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleReviewAction('REQUEST_INFO')}
                        className="px-3.5 py-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold hover:bg-amber-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Ask for More Info
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleReviewAction('REJECT')}
                        className="px-3.5 py-2 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleReviewAction('APPROVE')}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1.5 disabled:opacity-50 shadow-sm"
                      >
                        {actionBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Approve as Courier
                      </button>
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
