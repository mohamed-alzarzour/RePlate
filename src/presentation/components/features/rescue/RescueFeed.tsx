// RescueFeed Component - Flash Sale style grid of rescue items
"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Leaf,
  Clock,
  AlertCircle,
  RefreshCw,
  Moon,
  Sparkles,
  ChevronRight,
} from "lucide-react";
import { RescueCard } from "./RescueCard";
import { RescueItem, RescueResponse } from "@/types/rescue";
import { useCountdown } from "@/presentation/hooks/useCountdown";

interface RescueFeedProps {
  className?: string;
  maxItems?: number;
}

export function RescueFeed({ className = "", maxItems }: RescueFeedProps) {
  const [data, setData] = useState<RescueResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stable default date for when data is loading to prevent infinite re-renders
  const [defaultDate] = useState(() => new Date());

  // Countdown to rescue window start (if not active)
  const windowCountdown = useCountdown(data?.rescueWindowStart || defaultDate);

  const fetchRescueItems = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Get user location (optional)
      let lat = 0,
        lng = 0;
      try {
        const position = await new Promise<GeolocationPosition>(
          (resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 5000,
            });
          },
        );
        lat = position.coords.latitude;
        lng = position.coords.longitude;
      } catch {
        // Location not available, use default
      }

      const response = await fetch(
        `/api/rescue?lat=${lat}&lng=${lng}&radius=10`,
      );
      const result: RescueResponse = await response.json();

      if (!result.success) {
        throw new Error(result.message || "Failed to fetch rescue items");
      }

      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRescueItems();

    // Refresh every 30 seconds
    const interval = setInterval(fetchRescueItems, 30000);
    return () => clearInterval(interval);
  }, [fetchRescueItems]);

  const handleClaim = useCallback((item: RescueItem) => {
    // Navigate to claim page or open modal
    console.log("Claiming item:", item.id);
    // TODO: Implement claim logic
    // router.push(`/rescue/${item.id}/claim`);
  }, []);

  // Get items to display
  const displayItems = maxItems ? data?.items.slice(0, maxItems) : data?.items;

  return (
    <section className={`py-8 ${className}`}>
      {/* Header */}
      <div className="mb-6">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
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
                Save food, save money – available 9 PM to 2 AM
              </p>
            </div>
          </div>

          {/* Refresh button */}
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={fetchRescueItems}
            disabled={isLoading}
            className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
          >
            <RefreshCw
              className={`w-5 h-5 text-gray-600 ${isLoading ? "animate-spin" : ""}`}
            />
          </motion.button>
        </motion.div>
      </div>

      {/* Status Banner */}
      <AnimatePresence mode="wait">
        {data && !data.isRescueHours && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-6"
          >
            <div className="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 rounded-2xl p-6 text-white shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="p-3 bg-white/20 rounded-xl backdrop-blur-sm">
                    <Clock className="w-8 h-8" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold mb-1">
                      🌙 Rescue Hours Start Soon!
                    </h3>
                    <p className="text-white/80">
                      Great deals on surplus food become available at 9 PM
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-bold font-mono">
                    {windowCountdown.formatted}
                  </div>
                  <div className="text-sm text-white/80">
                    until rescue starts
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Rescue Banner */}
      {data?.isRescueHours && displayItems && displayItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mb-6 bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl p-4 text-white shadow-lg"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <motion.div
                animate={{ scale: [1, 1.2, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              >
                <Leaf className="w-6 h-6" />
              </motion.div>
              <div>
                <span className="font-bold">🔥 RESCUE MODE ACTIVE</span>
                <span className="mx-2">•</span>
                <span>{displayItems.length} items available now</span>
              </div>
            </div>
            <motion.button
              whileHover={{ x: 5 }}
              className="flex items-center gap-1 text-sm font-medium"
            >
              View All <ChevronRight className="w-4 h-4" />
            </motion.button>
          </div>
        </motion.div>
      )}

      {/* Loading State */}
      {isLoading && !data && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl shadow-lg overflow-hidden"
            >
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
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center"
        >
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
          <h3 className="text-lg font-semibold text-red-700 mb-2">
            Oops! Something went wrong
          </h3>
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={fetchRescueItems}
            className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
          >
            Try Again
          </button>
        </motion.div>
      )}

      {/* Empty State */}
      {data?.isRescueHours && displayItems?.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="bg-gray-50 border border-gray-200 rounded-2xl p-12 text-center"
        >
          <Leaf className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-gray-700 mb-2">
            No rescue items available right now
          </h3>
          <p className="text-gray-500 max-w-md mx-auto">
            Restaurants are still preparing their rescue items. Check back in a
            few minutes!
          </p>
        </motion.div>
      )}

      {/* Items Grid */}
      <AnimatePresence>
        {displayItems && displayItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          >
            {displayItems.map((item, index) => (
              <RescueCard
                key={item.id}
                item={item}
                index={index}
                onClaim={handleClaim}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* View More Link */}
      {maxItems && data?.items && data.items.length > maxItems && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-8 text-center"
        >
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="px-6 py-3 bg-gray-900 text-white rounded-xl font-semibold hover:bg-gray-800 transition-colors inline-flex items-center gap-2"
          >
            View All {data.items.length} Rescue Items
            <ChevronRight className="w-5 h-5" />
          </motion.button>
        </motion.div>
      )}
    </section>
  );
}
