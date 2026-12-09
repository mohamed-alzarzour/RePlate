// Partner Dashboard Reviews & Replies Management Tab
'use client';

import { useState, useEffect } from 'react';
import { Star, MessageSquare, Send, Loader2, CheckCircle2, AlertCircle, Store } from 'lucide-react';
import { StarRating } from '@/presentation/components/ui/StarRating';

interface PartnerReview {
  id: string;
  overallRating: number;
  foodQualityRating?: number | null;
  deliveryRating?: number | null;
  valueRating?: number | null;
  sustainabilityRating?: number | null;
  title: string | null;
  comment: string | null;
  wasRescueOrder: boolean;
  createdAt: string;
  user: { name: string };
  response?: { id: string; message: string; createdAt: string } | null;
}

interface PartnerReviewsTabProps {
  restaurantId?: string;
}

export function PartnerReviewsTab({ restaurantId }: PartnerReviewsTabProps) {
  const [reviews, setReviews] = useState<PartnerReview[]>([]);
  const [summary, setSummary] = useState<{ rating: number; reviewCount: number }>({
    rating: 0,
    reviewCount: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    const url = restaurantId
      ? `/api/restaurant/reviews?restaurantId=${encodeURIComponent(restaurantId)}`
      : '/api/restaurant/reviews';

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success) return;
        setReviews(data.reviews || []);
        if (data.restaurant) {
          setSummary({
            rating: data.restaurant.rating || 0,
            reviewCount: data.restaurant.reviewCount || 0,
          });
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantId]);

  const handleSubmitReply = async (reviewId: string) => {
    const message = (replyDrafts[reviewId] || '').trim();
    if (message.length < 2) return;

    setSavingId(reviewId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/restaurant/reviews/${encodeURIComponent(reviewId)}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not post reply.' });
        return;
      }

      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? {
                ...r,
                response: {
                  id: data.response.id,
                  message: data.response.message,
                  createdAt: data.response.createdAt || new Date().toISOString(),
                },
              }
            : r
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      setFeedback({ type: 'success', text: 'Your official reply has been published!' });
    } catch {
      setFeedback({ type: 'error', text: 'Network error while saving reply.' });
    } finally {
      setSavingId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="py-12 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500 mx-auto" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-100 p-6 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-orange-500" />
            Customer Reviews &amp; Replies
          </h2>
          <p className="text-sm text-gray-500">
            Respond directly to verified customer feedback to build trust.
          </p>
        </div>
        <div className="flex items-center gap-3 bg-amber-50 px-4 py-2.5 rounded-xl border border-amber-100">
          <Star className="w-6 h-6 text-amber-500 fill-amber-500" />
          <div>
            <p className="text-xl font-extrabold text-gray-900">{summary.rating.toFixed(1)}</p>
            <p className="text-xs text-gray-500">{summary.reviewCount} verified reviews</p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-sm font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-800'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {reviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
          <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="font-medium">No customer reviews yet.</p>
          <p className="text-xs mt-1">
            Verified diners can leave a review after receiving a delivered order.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => {
            const draft = replyDrafts[review.id] ?? '';
            const isSaving = savingId === review.id;

            return (
              <div
                key={review.id}
                className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-gray-900">{review.user.name}</p>
                      <StarRating rating={review.overallRating} size="sm" />
                      {review.wasRescueOrder && (
                        <span className="text-xs font-semibold px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full">
                          🌙 Rescue Order
                        </span>
                      )}
                    </div>
                    {review.title && (
                      <p className="font-semibold text-gray-800 text-sm mt-1">{review.title}</p>
                    )}
                    {review.comment && (
                      <p className="text-sm text-gray-600 mt-1">{review.comment}</p>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 whitespace-nowrap">
                    {new Date(review.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                {review.response ? (
                  <div className="p-3.5 bg-green-50 border border-green-100 rounded-xl">
                    <p className="text-xs font-bold text-green-800 flex items-center gap-1.5 mb-1">
                      <Store className="w-3.5 h-3.5" />
                      Your Published Reply
                    </p>
                    <p className="text-sm text-green-950">{review.response.message}</p>
                  </div>
                ) : (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [review.id]: e.target.value }))
                      }
                      placeholder="Write a thank-you or helpful response..."
                      maxLength={1000}
                      className="flex-1 px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    />
                    <button
                      type="button"
                      disabled={isSaving || draft.trim().length < 2}
                      onClick={() => handleSubmitReply(review.id)}
                      className="px-4 py-2 bg-orange-600 text-white rounded-xl text-sm font-semibold hover:bg-orange-700 disabled:opacity-50 flex items-center gap-1.5"
                    >
                      {isSaving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      Reply
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
