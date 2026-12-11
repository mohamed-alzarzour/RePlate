// Reusable Timed or Permanent Ban Modal for Admin Users Directory & UserDetailsModal
'use client';

import { useState } from 'react';
import { Ban, Clock, Loader2, X, AlertCircle } from 'lucide-react';

export type BanDurationChoice = '24h' | '3d' | '7d' | '30d' | 'custom' | 'permanent';

export interface BanSubmission {
  banDuration: BanDurationChoice;
  banExpiresAt?: string | null;
  reason: string;
}

interface BanUserModalProps {
  userName: string;
  userEmail: string;
  isOpen: boolean;
  isSubmitting?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (payload: BanSubmission) => void | Promise<void>;
}

const DURATION_OPTIONS: Array<{ value: BanDurationChoice; label: string; hint: string }> = [
  { value: '24h', label: '24 Hours', hint: 'Short cooling-off ban' },
  { value: '3d', label: '3 Days', hint: 'Temporary suspension' },
  { value: '7d', label: '7 Days', hint: '1-week suspension' },
  { value: '30d', label: '30 Days', hint: '1-month suspension' },
  { value: 'custom', label: 'Custom Date', hint: 'Pick exact expiry date & time' },
  { value: 'permanent', label: 'Forever (Permanent)', hint: 'Stays banned until reinstated' },
];

export function BanUserModal({
  userName,
  userEmail,
  isOpen,
  isSubmitting = false,
  error = null,
  onClose,
  onConfirm,
}: BanUserModalProps) {
  const [duration, setDuration] = useState<BanDurationChoice>('7d');
  const [customExpiresAt, setCustomExpiresAt] = useState('');
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 3) {
      setLocalError('Please provide a clear reason (at least 3 characters) for banning this account.');
      return;
    }

    let isoExpiresAt: string | null = null;
    if (duration === 'custom') {
      if (!customExpiresAt) {
        setLocalError('Please choose an expiry date and time.');
        return;
      }
      const parsed = new Date(customExpiresAt);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setLocalError('Custom ban expiry must be in the future.');
        return;
      }
      isoExpiresAt = parsed.toISOString();
    }

    await onConfirm({
      banDuration: duration,
      banExpiresAt: isoExpiresAt,
      reason: trimmedReason,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-black/55 z-[60] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-red-50/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-red-100 text-red-700 rounded-xl">
              <Ban className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-base">Ban User Account</h3>
              <p className="text-xs text-gray-600">
                {userName} ({userEmail})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ban modal"
            className="p-1.5 hover:bg-gray-100 rounded-lg text-gray-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {(localError || error) && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{localError || error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-red-500" />
              Ban Duration
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDuration(opt.value)}
                  className={`p-2.5 rounded-xl border text-left transition-colors ${
                    duration === opt.value
                      ? opt.value === 'permanent'
                        ? 'border-red-600 bg-red-50 text-red-900'
                        : 'border-amber-500 bg-amber-50 text-amber-900'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[10px] opacity-75 mt-0.5">{opt.hint}</p>
                </button>
              ))}
            </div>
          </div>

          {duration === 'custom' && (
            <div>
              <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
                Ban Expires At
              </label>
              <input
                type="datetime-local"
                value={customExpiresAt}
                onChange={(e) => setCustomExpiresAt(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-bold uppercase text-gray-500 mb-1">
              Ban Reason (Required — visible to other admins inspecting this account)
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain clearly why this user is being banned (policy violation, fraud, repeated no-shows, abuse)..."
              className="w-full p-3 border border-gray-200 rounded-xl text-sm resize-none focus:ring-2 focus:ring-red-500 outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || reason.trim().length < 3}
              className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
              {duration === 'permanent' ? 'Confirm Permanent Ban' : 'Confirm Timed Ban'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
