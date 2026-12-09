// Consolidated Admin Change Requests Queue
// Uses PATCH + { action, note } with side-by-side DiffView for INFO_UPDATE, operatingHours, NEW_MENU_ITEM & MENU_UPDATE
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Check,
  X,
  Loader2,
  MessageSquare,
  User,
  RefreshCw,
  UserCheck,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ModificationRequest {
  id: string;
  type: 'INFO_UPDATE' | 'MENU_UPDATE' | 'NEW_MENU_ITEM';
  data: Record<string, unknown> | null;
  originalData: Record<string, unknown> | null;
  status: string;
  createdAt: string;
  adminNote?: string | null;
  assignedAdminId?: string | null;
  targetCity: string;
  restaurant: {
    name: string;
    city: string;
    owner: { email: string };
  };
}

function formatDiffValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '(empty)';
  if (key === 'operatingHours' && Array.isArray(val)) {
    return val
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return '';
        const h = entry as Record<string, unknown>;
        const day = String(h.dayOfWeek || h.day || '?');
        if (h.isClosed) return `${day}: Closed`;
        const rescue =
          h.rescueStartTime && h.rescueEndTime
            ? ` (Rescue ${h.rescueStartTime}-${h.rescueEndTime})`
            : '';
        return `${day}: ${h.openTime || '09:00'}-${h.closeTime || '22:00'}${rescue}`;
      })
      .filter(Boolean)
      .join('\n');
  }
  if (key === 'address' && typeof val === 'object' && !Array.isArray(val)) {
    const a = val as Record<string, unknown>;
    return [a.street, a.buildingNo, a.floor, a.suite, a.city, a.zipCode]
      .filter(Boolean)
      .join(', ');
  }
  if (key === 'itemOptions' && Array.isArray(val)) {
    return val
      .map((g) => {
        if (!g || typeof g !== 'object') return '';
        const grp = g as Record<string, unknown>;
        const choices = Array.isArray(grp.choices)
          ? grp.choices
              .map((c) => {
                const ch = c as Record<string, unknown>;
                return `${ch.name} (+₺${ch.priceAdd ?? 0})`;
              })
              .join(', ')
          : '';
        return `${grp.name}${grp.isRequired ? ' [Required]' : ''}: ${choices}`;
      })
      .join('\n');
  }
  if (Array.isArray(val)) return val.join(', ') || '(none)';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

function DiffView({
  original,
  proposed,
  type,
}: {
  original: Record<string, unknown> | null;
  proposed: Record<string, unknown> | null;
  type: ModificationRequest['type'];
}) {
  if (!proposed) return null;

  if (type === 'NEW_MENU_ITEM' || !original) {
    return (
      <div className="bg-green-50/70 p-4 rounded-xl border border-green-200 space-y-2">
        <h4 className="text-xs font-bold text-green-800 uppercase tracking-wide">
          Proposed New Submission
        </h4>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          {Object.entries(proposed).map(([key, val]) => (
            <div key={key} className="bg-white p-2.5 rounded-lg border border-green-100">
              <p className="text-[11px] font-semibold uppercase text-gray-400">
                {key.replace(/([A-Z])/g, ' $1')}
              </p>
              <p className="text-xs text-gray-800 whitespace-pre-wrap mt-0.5 font-mono">
                {formatDiffValue(key, val)}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const keys = Array.from(new Set([...Object.keys(original), ...Object.keys(proposed)]));

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="bg-red-50/60 p-4 rounded-xl border border-red-100 space-y-2.5">
        <h4 className="text-xs font-bold text-red-700 uppercase">Current Live Value</h4>
        {keys.map((key) => (
          <div key={`orig-${key}`} className="bg-white/80 p-2.5 rounded-lg border border-red-100">
            <span className="text-[11px] font-semibold uppercase text-gray-500">
              {key.replace(/([A-Z])/g, ' $1')}
            </span>
            <div className="text-xs font-mono text-gray-800 whitespace-pre-wrap break-words mt-0.5">
              {formatDiffValue(key, original[key])}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-green-50/60 p-4 rounded-xl border border-green-100 space-y-2.5">
        <h4 className="text-xs font-bold text-green-700 uppercase">Proposed Value</h4>
        {keys.map((key) => {
          const changed = JSON.stringify(original[key]) !== JSON.stringify(proposed[key]);
          return (
            <div
              key={`prop-${key}`}
              className={`p-2.5 rounded-lg border ${
                changed
                  ? 'bg-green-100/70 border-green-300'
                  : 'bg-white/80 border-green-100'
              }`}
            >
              <span className="text-[11px] font-semibold uppercase text-gray-600">
                {key.replace(/([A-Z])/g, ' $1')}
                {changed && (
                  <span className="ml-1.5 text-[10px] font-bold text-green-700">CHANGED</span>
                )}
              </span>
              <div className="text-xs font-mono text-gray-900 whitespace-pre-wrap break-words mt-0.5">
                {formatDiffValue(key, proposed[key])}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminRequestsPage() {
  const [requests, setRequests] = useState<ModificationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeRequest, setActiveRequest] = useState<ModificationRequest | null>(null);
  const [actionType, setActionType] = useState<'REJECT' | 'REQUEST_CHANGES' | null>(null);
  const [note, setNote] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/modification-requests');
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/admin/modification-requests');
        if (res.ok && !cancelled) {
          const json = await res.json();
          setRequests(json.requests || []);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const executeAction = async (
    id: string,
    action: 'CLAIM' | 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES',
    noteVal?: string
  ) => {
    setProcessingId(id);
    try {
      const res = await fetch(`/api/admin/modification-requests/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note: noteVal }),
      });

      const data = await res.json();
      if (res.ok) {
        if (action === 'CLAIM') {
          await fetchRequests();
        } else {
          setRequests((prev) => prev.filter((r) => r.id !== id));
          setActiveRequest(null);
          setActionType(null);
          setNote('');
        }
      } else {
        alert(data.error || 'Action failed');
      }
    } catch {
      alert('Network error processing request');
    } finally {
      setProcessingId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-red-500" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            Change Requests Queue ({requests.length})
          </h2>
          <p className="text-sm text-gray-500">
            Review partner profile updates, operating hours, new dishes, and menu edits side-by-side
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void fetchRequests();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {requests.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm">
          <Check className="w-12 h-12 text-green-500 mx-auto mb-3" />
          <p className="text-gray-900 font-semibold">All caught up!</p>
          <p className="text-gray-500 text-sm">No pending modification requests in your scope.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {requests.map((req) => (
            <div
              key={req.id}
              className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
            >
              <div className="p-4 border-b border-gray-100 flex flex-wrap justify-between items-start gap-3 bg-gray-50/70">
                <div className="flex gap-3 items-start">
                  <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-700 font-bold shrink-0">
                    {req.restaurant.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">{req.restaurant.name}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3" /> {req.restaurant.owner.email}
                      </span>
                      <span>•</span>
                      <span>{req.targetCity}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {new Date(req.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {req.assignedAdminId && (
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 inline-flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" /> Claimed
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                    {req.type.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              <div className="p-5">
                <DiffView original={req.originalData} proposed={req.data} type={req.type} />
                {req.adminNote && (
                  <div className="mt-4 p-3 bg-orange-50 rounded-xl text-sm text-orange-800 border border-orange-200">
                    <strong>Previous Admin Note:</strong> {req.adminNote}
                  </div>
                )}
              </div>

              <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-wrap justify-end gap-2.5">
                {!req.assignedAdminId && (
                  <button
                    type="button"
                    disabled={processingId === req.id}
                    onClick={() => executeAction(req.id, 'CLAIM')}
                    className="px-4 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-xl hover:bg-indigo-100 font-medium text-sm inline-flex items-center gap-1.5"
                  >
                    <UserCheck className="w-4 h-4" /> Claim
                  </button>
                )}
                <button
                  type="button"
                  disabled={processingId === req.id}
                  onClick={() => {
                    setActiveRequest(req);
                    setActionType('REQUEST_CHANGES');
                    setNote('');
                  }}
                  className="px-4 py-2 bg-white border border-orange-200 text-orange-700 rounded-xl hover:bg-orange-50 font-medium text-sm inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-4 h-4" /> Request Changes
                </button>
                <button
                  type="button"
                  disabled={processingId === req.id}
                  onClick={() => {
                    setActiveRequest(req);
                    setActionType('REJECT');
                    setNote('');
                  }}
                  className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-xl hover:bg-red-50 font-medium text-sm inline-flex items-center gap-1.5"
                >
                  <X className="w-4 h-4" /> Reject
                </button>
                <button
                  type="button"
                  disabled={processingId === req.id}
                  onClick={() => {
                    if (confirm('Approve and apply these changes live?')) {
                      void executeAction(req.id, 'APPROVE');
                    }
                  }}
                  className="px-5 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 font-semibold text-sm inline-flex items-center gap-1.5"
                >
                  {processingId === req.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  Approve &amp; Apply
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {activeRequest && actionType && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            >
              <div className="p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-1">
                  {actionType === 'REJECT' ? 'Reject Modification Request' : 'Request Changes'}
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Provide clear feedback for {activeRequest.restaurant.name}.
                </p>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Explain what needs correction or why this was rejected..."
                  className="w-full p-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none h-32 resize-none text-sm"
                  autoFocus
                />
              </div>
              <div className="p-4 bg-gray-50 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRequest(null);
                    setActionType(null);
                  }}
                  className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => executeAction(activeRequest.id, actionType, note.trim())}
                  disabled={!note.trim() || processingId === activeRequest.id}
                  className={`px-4 py-2 text-sm text-white rounded-xl font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                    actionType === 'REJECT'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-orange-500 hover:bg-orange-600'
                  }`}
                >
                  {processingId === activeRequest.id && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  {actionType === 'REJECT' ? 'Confirm Reject' : 'Send Feedback'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
