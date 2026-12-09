// ReviewsSection Component - Display and submit reviews
'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import { MessageSquare, ThumbsUp, Send, Loader2, AlertCircle } from 'lucide-react';
import { StarRating, RatingDisplay } from '@/presentation/components/ui/StarRating';
import { useSession } from 'next-auth/react';

interface Review {
  id: string;
  overallRating: number;
  title: string | null;
  comment: string | null;
  wasRescueOrder: boolean;
  isVerifiedPurchase: boolean;
  createdAt: string;
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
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
  const [isLoading, setIsLoading] = useState(true);
  const [canReview, setCanReview] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  
  // Form state
  const [rating, setRating] = useState(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  // Fetch reviews
  useEffect(() => {
    fetchReviews();
    if (session?.user?.id) {
      checkCanReview();
    }
  }, [restaurantId, session]);

  const fetchReviews = async () => {
    try {
      const res = await fetch(`/api/reviews?restaurantId=${restaurantId}`);
      const data = await res.json();
      if (data.reviews) {
        setReviews(data.reviews);
        // Check if user already reviewed
        if (session?.user?.id) {
          const userReview = data.reviews.find((r: Review) => r.user.id === session.user?.id);
          setHasReviewed(!!userReview);
        }
      }
    } catch (err) {
      console.error('Failed to fetch reviews:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const checkCanReview = async () => {
    try {
      // Check if user has delivered orders from this restaurant
      const res = await fetch(`/api/user/orders?restaurantId=${restaurantId}&status=DELIVERED`);
      const data = await res.json();
      setCanReview(data.orders?.length > 0);
    } catch (err) {
      console.error('Failed to check review eligibility:', err);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (rating === 0) {
      setError('Please select a rating');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          rating,
          title,
          comment,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit review');
      }

      setSuccess(true);
      setShowReviewForm(false);
      setHasReviewed(true);
      fetchReviews(); // Refresh reviews
      
      // Reset form
      setRating(0);
      setTitle('');
      setComment('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit review');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-green-500" />
            Reviews
          </h3>
          <div className="flex items-center gap-3 mt-1">
            <RatingDisplay rating={averageRating} reviewCount={reviewCount} size="md" />
          </div>
        </div>

        {session && canReview && !hasReviewed && !showReviewForm && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowReviewForm(true)}
            className="px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
          >
            Write a Review
          </motion.button>
        )}
      </div>

      {/* Success Message */}
      <AnimatePresence>
        {success && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-4 p-4 bg-green-50 text-green-700 rounded-xl"
          >
            Thank you for your review! 🎉
          </motion.div>
        )}
      </AnimatePresence>

      {/* Review Form */}
      <AnimatePresence>
        {showReviewForm && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleSubmitReview}
            className="mb-6 p-4 bg-gray-50 rounded-xl space-y-4"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Your Rating *
              </label>
              <StarRating
                rating={rating}
                interactive
                size="lg"
                onChange={setRating}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Sum up your experience"
                className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Your Review (optional)
              </label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Tell others about your experience..."
                rows={3}
                className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
              />
            </div>

            {error && (
              <p className="text-red-500 text-sm flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowReviewForm(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || rating === 0}
                className="flex-1 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit Review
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
          <Loader2 className="w-6 h-6 animate-spin text-green-500" />
        </div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
          <p>No reviews yet</p>
          <p className="text-sm">Be the first to review {restaurantName}!</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review) => (
            <motion.div
              key={review.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="border-b border-gray-100 pb-4 last:border-0"
            >
              <div className="flex items-start gap-3">
                {/* Avatar */}
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-400 to-emerald-600 flex items-center justify-center text-white font-medium flex-shrink-0">
                  {review.user.avatar ? (
                    <Image src={review.user.avatar} alt="" width={40} height={40} className="w-full h-full rounded-full object-cover" unoptimized />
                  ) : (
                    review.user.name?.charAt(0).toUpperCase() || 'U'
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{review.user.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <StarRating rating={review.overallRating} size="sm" />
                        {review.isVerifiedPurchase && (
                          <span className="text-xs text-green-600 font-medium">✓ Verified</span>
                        )}
                        {review.wasRescueOrder && (
                          <span className="text-xs text-orange-500">🔥 Rescue</span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-gray-400">
                      {formatDate(review.createdAt)}
                    </span>
                  </div>

                  {review.title && (
                    <p className="font-medium text-gray-800 mt-2">{review.title}</p>
                  )}
                  
                  {review.comment && (
                    <p className="text-gray-600 text-sm mt-1">{review.comment}</p>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Not logged in message */}
      {!session && (
        <p className="text-center text-sm text-gray-500 mt-4">
          <a href="/login" className="text-green-600 hover:underline">Log in</a> to leave a review
        </p>
      )}

      {/* Can't review message */}
      {session && !canReview && !hasReviewed && (
        <p className="text-center text-sm text-gray-500 mt-4">
          Complete an order from this restaurant to leave a review
        </p>
      )}
    </div>
  );
}
