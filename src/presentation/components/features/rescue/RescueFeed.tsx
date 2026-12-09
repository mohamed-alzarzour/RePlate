// RescueFeed Component - Live Nightly Food Rescue Grid Wired to Cart Store
'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Leaf,
  Clock,
  AlertCircle,
  RefreshCw,
  Moon,
  Sparkles,
  ChevronRight,
  ShoppingBag,
  Check,
} from 'lucide-react';
import { RescueCard } from './RescueCard';
import type { RescueItem, RescueResponse } from '@/types/rescue';
import { useCountdown } from '@/presentation/hooks/useCountdown';
import { useCartStore } from '@/presentation/stores/cartStore';
import { useAddressStore } from '@/presentation/stores/addressStore';

interface RescueFeedProps {
  className?: string;
  maxItems?: number;
}

export function RescueFeed({ className = '', maxItems }: RescueFeedProps) {
  const addItem = useCartStore((state) => state.addItem);
  const selectedAddress = useAddressStore((state) => state.selectedAddress);

  const [data, setData] = useState<RescueResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimedToast, setClaimedToast] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [defaultDate] = useState(() => new Date());
  const windowCountdown = useCountdown(data?.rescueWindowStart || defaultDate);

  const lat = selectedAddress?.latitude ?? 0;
  const lng = selectedAddress?.longitude ?? 0;

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const params = new URLSearchParams();
        if (lat && lng) {
          params.set('lat', String(lat));
          params.set('lng', String(lng));
        }
        const queryStr = params.toString();
        const response = await fetch(`/api/rescue${queryStr ? `?${queryStr}` : ''}`);
        const result: RescueResponse = await response.json();

        if (!active) return;
        if (!result.success) {
          setError(result.message || 'Failed to fetch rescue items');
        } else {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Something went wrong');
      } finally {
        if (active) setIsLoading(false);
      }
    };

    load();
    const interval = setInterval(load, 30_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [lat, lng, refreshTick]);

  const handleManualRefresh = () => {
    setIsLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const handleClaim = useCallback(
    (item: RescueItem) => {
      if (item.quantityLeft <= 0) return;

      addItem({
        menuItemId: item.menuItemId,
        nightlyRescueItemId: item.id,
        isRescueItem: true,
        restaurantId: item.restaurantId,
        restaurantName: item.restaurantName,
        restaurantDeliveryFee: item.restaurantDeliveryFee,
        restaurantMinOrder: item.restaurantMinOrder,
        name: item.itemName,
        price: item.rescuePrice,
        quantity: 1,
        maxQuantity: item.quantityLeft,
        imageUrl: item.itemImage,
      });

      setClaimedToast(`${item.itemName} (${item.restaurantName})`);
    },
    [addItem]
  );

  const displayItems = maxItems ? data?.items.slice(0, maxItems) : data?.items;
  const hasItems = Boolean(displayItems && displayItems.length > 0);

  return (
    <section className={`py-8 ${className}`}>
      {/* Header */}
      <div className="mb-6">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              className="p-3 bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl shadow-lg"
            >
              <Moon className="w-6 h-6 text-white" />
            </motion.div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                Nightly Food Rescue
                <Sparkles className="w-5 h-5 text-yellow-500" />
              </h2>
              <p className="text-sm text-gray-500">
                Save food, save money — nightly from 21:00 to 02:00 (Turkey time)
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            aria-label="Refresh rescue deals"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleManualRefresh}
            disabled={isLoading}
            className="p-2.5 rounded-full bg-white border border-gray-200 hover:bg-gray-50 transition-colors shadow-sm"
          >
            <RefreshCw className={`w-5 h-5 text-gray-600 ${isLoading ? 'animate-spin' : ''}`} />
          </motion.button>
        </motion.div>
      </div>

      {/* Claimed Toast with direct link to Basket */}
      <AnimatePresence>
        {claimedToast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-5 p-3.5 bg-green-600 text-white rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>Added <strong>{claimedToast}</strong> to your basket!</span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/cart"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white text-green-700 rounded-lg text-xs font-bold hover:bg-green-50 transition-colors"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                Go to Basket →
              </Link>
              <button
                type="button"
                onClick={() => setClaimedToast(null)}
                className="text-xs text-green-100 hover:text-white px-2"
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Countdown Banner (shown outside 21:00–02:00 when no early deals are live) */}
      <AnimatePresence mode="wait">
        {data && !data.isRescueHours && !hasItems && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-6"
          >
            <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-emerald-600 rounded-2xl p-6 text-white shadow-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-white/20 rounded-xl backdrop-blur-sm">
                    <Clock className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold mb-1">🌙 Next Rescue Window Opens at 21:00</h3>
                    <p className="text-white/85 text-sm">
                      Local restaurants list freshly prepared surplus meals every evening at up to
                      70% off.
                    </p>
                  </div>
                </div>
                <div className="sm:text-right flex-shrink-0">
                  <div className="text-3xl font-bold font-mono">{windowCountdown.formatted}</div>
                  <div className="text-xs text-white/80">until rescue opens</div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Rescue Banner */}
      {hasItems && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mb-6 bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl p-4 text-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <motion.div
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                <Leaf className="w-6 h-6" />
              </motion.div>
              <div className="text-sm sm:text-base">
                <span className="font-bold">🔥 RESCUE DEALS LIVE</span>
                <span className="mx-2">•</span>
                <span>{data?.items.length} meal deal{(data?.items.length ?? 0) === 1 ? '' : 's'} available now</span>
              </div>
            </div>
            {maxItems && (
              <Link
                href="/rescue"
                className="flex items-center gap-1 text-sm font-semibold hover:underline whitespace-nowrap"
              >
                View All <ChevronRight className="w-4 h-4" />
              </Link>
            )}
          </div>
        </motion.div>
      )}

      {/* Loading Skeleton */}
      {isLoading && !data && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden border border-gray-100">
              <div className="h-48 bg-gray-200 animate-pulse" />
              <div className="p-4 space-y-3">
                <div className="h-4 bg-gray-200 rounded animate-pulse w-3/4" />
                <div className="h-6 bg-gray-200 rounded animate-pulse" />
                <div className="h-4 bg-gray-200 rounded animate-pulse w-1/2" />
                <div className="h-10 bg-gray-200 rounded-xl animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-red-700 mb-1">Could not load rescue deals</h3>
          <p className="text-sm text-red-600 mb-4">{error}</p>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 transition-colors"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty State during active rescue hours */}
      {data?.isRescueHours && !hasItems && !error && (
        <div className="bg-white border border-gray-200 rounded-2xl p-12 text-center">
          <Leaf className="w-14 h-14 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-700 mb-2">
            No rescue items available right now
          </h3>
          <p className="text-gray-500 max-w-md mx-auto text-sm">
            Partner kitchens are listing surplus dishes throughout the night. Check back in a few
            minutes!
          </p>
        </div>
      )}

      {/* Items Grid */}
      {hasItems && displayItems && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {displayItems.map((item, index) => (
            <RescueCard key={item.id} item={item} index={index} onClaim={handleClaim} />
          ))}
        </div>
      )}

      {/* View More Link */}
      {maxItems && data?.items && data.items.length > maxItems && (
        <div className="mt-8 text-center">
          <Link
            href="/rescue"
            className="px-6 py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-800 transition-colors inline-flex items-center gap-2"
          >
            View All {data.items.length} Rescue Items
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
      )}
    </section>
  );
}
