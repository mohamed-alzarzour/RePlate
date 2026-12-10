// ReviewsSection Component - Verified Sub-Ratings, Review Photos & Partner Responses
'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import {
  MessageSquare,
  Send,
  Loader2,
  AlertCircle,
  Store,
  X,
  Camera,
  Pencil,
  Trash2,
  Flag,
} from 'lucide-react';
import { StarRating, RatingDisplay } from '@/presentation/components/ui/StarRating';
import { useSession } from 'next-auth/react';
import { UploadButton } from '@/lib/uploadthing';

interface ReviewResponseItem {
  id: string;
  message: string;
  createdAt: string;
}

interface Review {
  id: string;
  orderId?: string | null;
  overallRating: number;
  foodQualityRating?: number | null;
  deliveryRating?: number | null;
  valueRating?: number | null;
  sustainabilityRating?: number | null;
  title: string | null;
  comment: string | null;
  images?: string[];
  wasRescueOrder: boolean;
  isVerifiedPurchase: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
  response?: ReviewResponseItem | null;
}

interface ReviewsSectionProps {
  restaurantId: string;
  restaurantName: string;
  averageRating: number;
  reviewCount: number;
}

export function ReviewsSection({
  restaurantId,
  restaurantName,
  averageRating,
  reviewCount,
}: ReviewsSectionProps) {
  const { data: session } = useSession();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [displayAvg, setDisplayAvg] = useState(averageRating);
  const [displayCount, setDisplayCount] = useState(reviewCount);
  const [isLoading, setIsLoading] = useState(true);
  const [deliveredOrders, setDeliveredOrders] = useState<Array<{ id: string; orderNumber?: string }>>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Form state
  const [rating, setRating] = useState(0);
  const [foodQualityRating, setFoodQualityRating] = useState(0);
  const [deliveryRating, setDeliveryRating] = useState(0);
  const [valueRating, setValueRating] = useState(0);
  const [sustainabilityRating, setSustainabilityRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const userId = session?.user?.id ?? null;

  const reloadReviews = useCallback(async () => {
    try {
      const res = await fetch(`/api/reviews?restaurantId=${encodeURIComponent(restaurantId)}`);
      const data = await res.json();
      if (Array.isArray(data.reviews)) {
        setReviews(data.reviews);
      }
    } catch (err) {
      console.error('Failed to fetch reviews:', err);
    } finally {
      setIsLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    let active = true;
    const urlOrderId =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('orderId') || ''
        : '';

    Promise.all([
      fetch(`/api/reviews?restaurantId=${encodeURIComponent(restaurantId)}`).then((res) =>
        res.json()
      ),
      userId
        ? fetch(
            `/api/user/orders?restaurantId=${encodeURIComponent(restaurantId)}&status=DELIVERED`
          ).then((res) => (res.ok ? res.json() : null))
        : Promise.resolve(null),
    ])
      .then(([revData, ordData]) => {
        if (!active) return;
        const loadedReviews: Review[] = Array.isArray(revData?.reviews) ? revData.reviews : [];
        setReviews(loadedReviews);

        const loadedOrders: Array<{ id: string; orderNumber?: string }> = Array.isArray(
          ordData?.orders
        )
          ? ordData.orders.map((o: { id: string; orderNumber?: string }) => ({
              id: o.id,
              orderNumber: o.orderNumber,
            }))
          : [];
        setDeliveredOrders(loadedOrders);

        if (userId && loadedOrders.length > 0) {
          const reviewedOrderIds = new Set(
            loadedReviews
              .filter((r) => r.user.id === userId && r.orderId)
              .map((r) => r.orderId as string)
          );
          const unreviewed = loadedOrders.filter((o) => !reviewedOrderIds.has(o.id));
          if (urlOrderId && unreviewed.some((o) => o.id === urlOrderId)) {
            setSelectedOrderId(urlOrderId);
            setShowReviewForm(true);
          } else if (unreviewed[0]) {
            setSelectedOrderId(unreviewed[0].id);
          }
        }
      })
      .catch((err) => console.error('Failed to fetch reviews:', err))
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantId, userId]);

  // Repeat-order eligibility: customer can review EVERY distinct delivered order at this restaurant!
  const reviewedOrderIds = new Set(
    reviews.filter((r) => userId && r.user.id === userId && r.orderId).map((r) => r.orderId as string)
  );
  const unreviewedOrders = deliveredOrders.filter((o) => !reviewedOrderIds.has(o.id));
  const canReviewAnotherOrder = unreviewedOrders.length > 0;
  const hasAnyReview = Boolean(userId && reviews.some((r) => r.user.id === userId));

  const startEditReview = (review: Review) => {
    setEditingReviewId(review.id);
    setRating(review.overallRating);
    setFoodQualityRating(review.foodQualityRating ?? 0);
    setDeliveryRating(review.deliveryRating ?? 0);
    setValueRating(review.valueRating ?? 0);
    setSustainabilityRating(review.sustainabilityRating ?? 0);
    setTitle(review.title || '');
    setComment(review.comment || '');
    setImages(review.images || []);
    setError('');
    setShowReviewForm(true);
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!confirm('Delete your review permanently?')) return;
    setError('');
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete review');
      if (typeof data.newRating === 'number') setDisplayAvg(data.newRating);
      if (typeof data.newReviewCount === 'number') setDisplayCount(data.newReviewCount);
      setActionMsg('Your review has been deleted.');
      await reloadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete review');
    }
  };

  const handleReportReview = async (reviewId: string) => {
    const reason = prompt('Why are you reporting this review? (min 5 characters)');
    if (reason === null) return;
    if (reason.trim().length < 5) {
      setError('Please provide a reason of at least 5 characters.');
      return;
    }
    setError('');
    try {
      const res = await fetch(`/api/reviews/${encodeURIComponent(reviewId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'report', reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to report review');
      setActionMsg('Thank you — this review has been flagged for local moderator review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to report review');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();

    if (rating === 0) {
      setError('Please select an overall star rating');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const isEditing = Boolean(editingReviewId);
      const endpoint = isEditing
        ? `/api/reviews/${encodeURIComponent(editingReviewId!)}`
        : '/api/reviews';
      const targetOrderId = selectedOrderId || unreviewedOrders[0]?.id || undefined;

      const res = await fetch(endpoint, {
        method: isEditing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEditing ? {} : { restaurantId, orderId: targetOrderId }),
          rating,
          ...(foodQualityRating > 0 ? { foodQualityRating } : isEditing ? { foodQualityRating: null } : {}),
          ...(deliveryRating > 0 ? { deliveryRating } : isEditing ? { deliveryRating: null } : {}),
          ...(valueRating > 0 ? { valueRating } : isEditing ? { valueRating: null } : {}),
          ...(sustainabilityRating > 0
            ? { sustainabilityRating }
            : isEditing
              ? { sustainabilityRating: null }
              : {}),
          title: title.trim() || (isEditing ? null : undefined),
          comment: comment.trim() || (isEditing ? null : undefined),
          images: images.length > 0 ? images : isEditing ? [] : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit review');
      }

      if (typeof data.newRating === 'number') setDisplayAvg(data.newRating);
      if (typeof data.newReviewCount === 'number') setDisplayCount(data.newReviewCount);
      setSuccess(true);
      setActionMsg(isEditing ? 'Your review was updated!' : null);
      setShowReviewForm(false);
      setEditingReviewId(null);
      setRating(0);
      setFoodQualityRating(0);
      setDeliveryRating(0);
      setValueRating(0);
      setSustainabilityRating(0);
      setTitle('');
      setComment('');
      setImages([]);
      await reloadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

  return (
    <div id="reviews" className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 scroll-mt-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-green-600" />
            Verified Diner Reviews
          </h3>
          <div className="flex items-center gap-3 mt-1">
            <RatingDisplay rating={displayAvg} reviewCount={displayCount} size="md" />
          </div>
        </div>

        {session && canReviewAnotherOrder && !showReviewForm && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setEditingReviewId(null);
              if (!selectedOrderId && unreviewedOrders[0]) {
                setSelectedOrderId(unreviewedOrders[0].id);
              }
              setShowReviewForm(true);
            }}
            className="px-4 py-2 bg-green-600 text-white rounded-xl font-semibold text-sm hover:bg-green-700 transition-colors"
          >
            {hasAnyReview ? 'Review Another Order' : 'Write a Review'}
          </motion.button>
        )}
      </div>

      {actionMsg && (
        <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)} className="p-0.5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Success Message */}
      <AnimatePresence>
        {success && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-4 p-4 bg-green-50 border border-green-200 text-green-800 rounded-xl text-sm font-medium"
          >
            Thank you for sharing your verified review! 🎉
          </motion.div>
        )}
      </AnimatePresence>

      {/* Review Submission Form */}
      <AnimatePresence>
        {showReviewForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleSubmitReview}
            className="mb-6 p-5 bg-gray-50 border border-gray-100 rounded-2xl space-y-4"
          >
            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-2">
                Overall Rating *
              </label>
              <StarRating rating={rating} interactive size="lg" onChange={setRating} />
            </div>

            {/* Sub-ratings */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-3.5 rounded-xl border border-gray-100">
              {[
                { label: 'Food Quality', val: foodQualityRating, set: setFoodQualityRating },
                { label: 'Delivery', val: deliveryRating, set: setDeliveryRating },
                { label: 'Value', val: valueRating, set: setValueRating },
                { label: 'Sustainability', val: sustainabilityRating, set: setSustainabilityRating },
              ].map((sub) => (
                <div key={sub.label}>
                  <p className="text-xs font-medium text-gray-600 mb-1">{sub.label}</p>
                  <StarRating rating={sub.val} interactive size="sm" onChange={sub.set} />
                </div>
              ))}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title <span className="text-gray-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Sum up your meal in a few words"
                className="w-full px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Your Review <span className="text-gray-400 font-normal">(Optional)</span>
              </label>
              <textarea
                value={comment}
                maxLength={1500}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell others about the food, packaging, and service..."
                rows={3}
                className="w-full px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
              />
            </div>

            {/* Optional Photo Upload */}
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-green-600" />
                Add Photos <span className="text-xs text-gray-400 font-normal">(Up to 4)</span>
              </p>
              {images.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {images.map((url) => (
                    <div
                      key={url}
                      className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200"
                    >
                      <Image src={url} alt="Review upload" fill className="object-cover" unoptimized />
                      <button
                        type="button"
                        aria-label="Remove photo"
                        onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                        className="absolute top-0.5 right-0.5 p-0.5 bg-black/70 text-white rounded-full"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {images.length < 4 && (
                <UploadButton
                  endpoint="reviewImage"
                  onClientUploadComplete={(res) => {
                    const urls = res
                      .map((f) => f.ufsUrl || f.url)
                      .filter((u): u is string => Boolean(u));
                    setImages((prev) => [...prev, ...urls].slice(0, 4));
                  }}
                  onUploadError={(err) => {
                    setError(`Photo upload failed: ${err.message}`);
                  }}
                  appearance={{
                    button:
                      'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 px-3 py-1.5 rounded-lg text-xs font-medium',
                    allowedContent: 'text-gray-400 text-[11px]',
                  }}
                />
              )}
            </div>

            {error && (
              <p className="text-red-600 text-sm flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowReviewForm(false);
                  setEditingReviewId(null);
                }}
                className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || rating === 0}
                className="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-semibold hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    {editingReviewId ? 'Save Review Changes' : 'Submit Review'}
                  </>
                )}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Reviews List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-green-600" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-40" />
          <p className="font-medium">No reviews yet</p>
          <p className="text-sm">Be the first to review {restaurantName}!</p>
        </div>
      ) : (
        <div className="space-y-5">
          {reviews.map((review) => (
            <div key={review.id} className="border-b border-gray-100 pb-5 last:border-0 last:pb-0">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white font-semibold flex-shrink-0 overflow-hidden">
                  {review.user.avatar ? (
                    <Image
                      src={review.user.avatar}
                      alt={review.user.name || 'Reviewer'}
                      width={40}
                      height={40}
                      className="w-full h-full object-cover"
                      unoptimized
                    />
                  ) : (
                    review.user.name?.charAt(0).toUpperCase() || 'U'
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">{review.user.name}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <StarRating rating={review.overallRating} size="sm" />
                        {review.isVerifiedPurchase && (
                          <span className="text-xs text-green-700 font-medium">✓ Verified Order</span>
                        )}
                        {review.wasRescueOrder && (
                          <span className="text-xs text-orange-600 font-medium">🌙 Rescue Meal</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400">{formatDate(review.createdAt)}</span>
                      {userId && review.user.id === userId && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditReview(review)}
                            title="Edit review"
                            className="p-1 text-gray-400 hover:text-blue-600 rounded"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(review.id)}
                            title="Delete review"
                            className="p-1 text-gray-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {userId && review.user.id !== userId && (
                        <button
                          type="button"
                          onClick={() => void handleReportReview(review.id)}
                          title="Report review"
                          className="p-1 text-gray-400 hover:text-amber-600 rounded"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Sub-ratings pills */}
                  {(review.foodQualityRating ||
                    review.deliveryRating ||
                    review.valueRating ||
                    review.sustainabilityRating) && (
                    <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-gray-600">
                      {review.foodQualityRating && (
                        <span className="px-2 py-0.5 bg-gray-100 rounded-md">
                          Food: {review.foodQualityRating}/5
                        </span>
                      )}
                      {review.deliveryRating && (
                        <span className="px-2 py-0.5 bg-gray-100 rounded-md">
                          Delivery: {review.deliveryRating}/5
                        </span>
                      )}
                      {review.valueRating && (
                        <span className="px-2 py-0.5 bg-gray-100 rounded-md">
                          Value: {review.valueRating}/5
                        </span>
                      )}
                      {review.sustainabilityRating && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md">
                          Eco: {review.sustainabilityRating}/5
                        </span>
                      )}
                    </div>
                  )}

                  {review.title && (
                    <p className="font-semibold text-gray-900 text-sm mt-2">{review.title}</p>
                  )}

                  {review.comment && (
                    <p className="text-gray-600 text-sm mt-1 leading-relaxed">{review.comment}</p>
                  )}

                  {/* Uploaded review photos */}
                  {review.images && review.images.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {review.images.map((img, i) => (
                        <a
                          key={`${review.id}-img-${i}`}
                          href={img}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative w-20 h-20 rounded-xl overflow-hidden border border-gray-200 hover:opacity-90 transition-opacity"
                        >
                          <Image src={img} alt="Customer meal photo" fill className="object-cover" unoptimized />
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Official Restaurant Owner Response */}
                  {review.response && (
                    <div className="mt-3 p-3.5 bg-green-50/70 border-l-4 border-green-500 rounded-r-xl">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-green-900 flex items-center gap-1.5">
                          <Store className="w-3.5 h-3.5 text-green-600" />
                          Response from {restaurantName}
                        </span>
                        <span className="text-[11px] text-green-700">
                          {formatDate(review.response.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-green-950">{review.response.message}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!session && (
        <p className="text-center text-sm text-gray-500 mt-5">
          <Link href="/login" className="text-green-600 font-medium hover:underline">
            Sign in
          </Link>{' '}
          to leave a verified review
        </p>
      )}

      {session && !canReviewAnotherOrder && !hasAnyReview && (
        <p className="text-center text-sm text-gray-500 mt-5">
          Complete an order from {restaurantName} to unlock verified reviews
        </p>
      )}
    </div>
  );
}
