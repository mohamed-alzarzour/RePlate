// Admin Reviews Moderation Panel - City/Regional Admin Hide & Restore Controls (Read-Only for Global)
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Flag,
  EyeOff,
  Eye,
  Star,
  Loader2,
  AlertCircle,
  Search,
  RefreshCw,
  MapPin,
} from 'lucide-react';

interface ModeratedReviewRow {
  id: string;
  overallRating: number;
  title: string | null;
  comment: string | null;
  isVisible: boolean;
  reportCount: number;
  reportedReason: string | null;
  hiddenReason: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string };
  restaurant: { id: string; name: string; slug: string; city: string };
}

interface ReviewsModerationPanelProps {
  scopeMode: 'region' | 'direct';
  cityFilter: string;
  isReadOnlyOversight: boolean;
}

export function ReviewsModerationPanel({
  scopeMode,
  cityFilter,
  isReadOnlyOversight,
}: ReviewsModerationPanelProps) {
  const [reviews, setReviews] = useState<ModeratedReviewRow[]>([]);
  const [counts, setCounts] = useState({ reported: 0, hidden: 0, all: 0 });
  const [filter, setFilter] = useState<'reported' | 'hidden' | 'all'>('reported');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ filter, scope: scopeMode });
      if (cityFilter.trim()) params.set('city', cityFilter.trim());
      if (q.trim()) params.set('q', q.trim());

      const res = await fetch(`/api/admin/reviews?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load reviews');
      setReviews(data.reviews || []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reviews');
    } finally {
      setLoading(false);
    }
  }, [filter, scopeMode, cityFilter, q]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReviews();
    }, 150);
    return () => clearTimeout(t);
  }, [loadReviews]);

  const handleModerate = async (review: ModeratedReviewRow, action: 'hide' | 'restore') => {
    if (isReadOnlyOversight) return;
    let reason: string | undefined;
    if (action === 'hide') {
      const input = prompt(`Reason for hiding ${review.user.name}'s review on ${review.restaurant.name}:`);
      if (input === null) return;
      if (input.trim().length < 3) {
        setError('Please enter a moderation reason of at least 3 characters.');
        return;
      }
      reason = input.trim();
    }
    setBusyId(review.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Moderation failed');
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'reported', label: `Reported (${counts.reported})` },
              { id: 'hidden', label: `Hidden (${counts.hidden})` },
              { id: 'all', label: `All (${counts.all})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                filter === t.id
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search restaurant, author, comment, or report reason..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadReviews()}
          className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-100 inline-flex items-center gap-1"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && (
        <div className="m-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex justify-center text-gray-400">
          <Loader2 className="w-7 h-7 animate-spin" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="py-14 text-center text-gray-500 text-sm">
          <Flag className="w-9 h-9 mx-auto mb-2 text-gray-300" />
          No reviews match this moderation filter.
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {reviews.map((rev) => (
            <div key={rev.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-gray-900 text-sm">{rev.restaurant.name}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs text-gray-500">
                    <MapPin className="w-3 h-3" /> {rev.restaurant.city}
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 bg-amber-50 text-amber-800 rounded-full text-xs font-semibold">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {rev.overallRating}/5
                  </span>
                  {rev.reportCount > 0 && (
                    <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-[11px] font-bold">
                      {rev.reportCount} report{rev.reportCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {!rev.isVisible && (
                    <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded-full text-[11px] font-bold">
                      Hidden
                    </span>
                  )}
                </div>

                <p className="text-xs text-gray-500">
                  By <strong>{rev.user.name}</strong> ({rev.user.email}) ·{' '}
                  {new Date(rev.createdAt).toLocaleString()}
                </p>

                {rev.title && <p className="text-sm font-semibold text-gray-900">{rev.title}</p>}
                {rev.comment && <p className="text-sm text-gray-700">{rev.comment}</p>}

                {rev.reportedReason && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5">
                    <strong>Report reason:</strong> {rev.reportedReason}
                  </p>
                )}
                {rev.hiddenReason && (
                  <p className="text-xs text-gray-700 bg-gray-100 rounded-lg px-2.5 py-1.5">
                    <strong>Hidden reason:</strong> {rev.hiddenReason}
                  </p>
                )}
              </div>

              {!isReadOnlyOversight && (
                <div className="flex items-center gap-2 shrink-0">
                  {rev.isVisible ? (
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => void handleModerate(rev, 'hide')}
                      className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <EyeOff className="w-3.5 h-3.5" /> Hide Review
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === rev.id}
                      onClick={() => void handleModerate(rev, 'restore')}
                      className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 inline-flex items-center gap-1 disabled:opacity-50"
                    >
                      <Eye className="w-3.5 h-3.5" /> Restore Review
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
