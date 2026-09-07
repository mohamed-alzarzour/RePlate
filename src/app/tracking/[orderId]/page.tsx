// Dynamic Order Tracking Page with SWR Polling
'use client';

import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, MoreVertical, Share2, HelpCircle, AlertCircle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useParams, notFound } from 'next/navigation';
import useSWR from 'swr';
import { TrackingMap } from '@/presentation/components/features/tracking/TrackingMap';
import { OrderStatusTimeline, OrderTrackingStatus } from '@/presentation/components/features/tracking/OrderStatusTimeline';
import { useCourierSimulation } from '@/presentation/hooks/useCourierSimulation';

// Fetcher for SWR
const fetcher = (url: string) => fetch(url).then(res => {
  if (!res.ok) throw new Error('Order not found');
  return res.json();
});

// Demo coordinates (Karabük, Turkey)
const USER_LOCATION = { lat: 41.2061, lng: 32.6204 };
const RESTAURANT_LOCATION = { lat: 41.2000, lng: 32.6150 };

interface OrderData {
  id: string;
  orderNumber: string;
  status: string;
  restaurant: {
    name: string;
    address?: string;
    latitude?: number;
    longitude?: number;
  };
  deliveryAddress?: string;
  deliveryLatitude?: number;
  deliveryLongitude?: number;
  createdAt: string;
  estimatedDeliveryTime?: string;
  courier?: {
    name: string;
    phone: string;
  };
}

export default function OrderTrackingPage() {
  const params = useParams();
  const orderId = params?.orderId as string;
  
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [showDetails, setShowDetails] = useState(true);

  // Poll order status every 10 seconds
  const { data, error, isLoading, mutate } = useSWR<{ order: OrderData }>(
    orderId ? `/api/orders/${orderId}` : null,
    fetcher,
    {
      refreshInterval: 10000, // Poll every 10 seconds
      revalidateOnFocus: true,
      onError: (err: any) => console.error('Order fetch error:', err),
    }
  );

  const order = data?.order;

  // Get coordinates from order or use defaults
  const restaurantCoords = order?.restaurant?.latitude && order?.restaurant?.longitude
    ? { lat: order.restaurant.latitude, lng: order.restaurant.longitude }
    : RESTAURANT_LOCATION;
  
  const userCoords = order?.deliveryLatitude && order?.deliveryLongitude
    ? { lat: order.deliveryLatitude, lng: order.deliveryLongitude }
    : USER_LOCATION;

  // Determine simulation duration based on order status
  const shouldSimulate = order?.status === 'ON_THE_WAY' || order?.status === 'PICKED_UP';
  
  // Courier simulation - 60 second journey
  const {
    courierLocation,
    status: simulatedStatus,
    progress,
    isRunning,
    estimatedTimeRemaining,
    start,
    reset,
  } = useCourierSimulation({
    startLocation: restaurantCoords,
    endLocation: userCoords,
    durationMs: 60000, // 60 seconds
    autoStart: shouldSimulate,
  });

  // Map status from DB to simulation
  const getDisplayStatus = useCallback((): OrderTrackingStatus => {
    if (!order) return 'pending';
    
    // Use real status from DB
    switch (order.status) {
      case 'PENDING': return 'pending';
      case 'CONFIRMED': return 'confirmed';
      case 'PREPARING': return 'preparing';
      case 'READY_FOR_PICKUP': return 'ready';
      case 'PICKED_UP': return 'picked_up';
      case 'ON_THE_WAY': 
        // Use progress-based status when simulating
        if (progress < 0.2) return 'picked_up';
        if (progress < 0.8) return 'on_the_way';
        if (progress < 0.95) return 'arriving';
        return 'delivered';
      case 'DELIVERED': return 'delivered';
      case 'CANCELLED': return 'cancelled';
      default: return simulatedStatus as OrderTrackingStatus;
    }
  }, [order, progress, simulatedStatus]);

  const handleMapLoad = useCallback(() => {
    setIsMapLoaded(true);
  }, []);

  const handleCallCourier = useCallback(() => {
    if (order?.courier?.phone) {
      window.open(`tel:${order.courier.phone}`);
    } else {
      alert('Courier contact not available yet');
    }
  }, [order]);

  const handleMessageCourier = useCallback(() => {
    // text functionality to be implemented
    console.log('Open chat');
  }, []);

  const handleRefresh = useCallback(() => {
    mutate();
  }, [mutate]);

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Not Found</h1>
          <p className="text-gray-500 mb-6">
            We couldn't find an order with ID: {orderId}
          </p>
          <Link
            href="/profile/orders"
            className="inline-flex items-center gap-2 px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
          >
            View All Orders
          </Link>
        </div>
      </div>
    );
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            className="w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full mx-auto mb-4"
          />
          <p className="text-white font-medium">Loading order...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-full overflow-hidden bg-gray-900">
      {/* Map Layer */}
      <div className="absolute inset-0">
        <TrackingMap
          userLocation={userCoords}
          restaurantLocation={restaurantCoords}
          courierLocation={shouldSimulate ? courierLocation : undefined}
          onMapLoad={handleMapLoad}
        />
        
        {/* Map Loading Overlay */}
        <AnimatePresence>
          {!isMapLoaded && (
            <motion.div
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-gray-900 flex items-center justify-center"
            >
              <div className="text-center">
                <motion.div
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  className="w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full mx-auto mb-4"
                />
                <p className="text-white font-medium">Loading map...</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Top Navigation Bar */}
      <div className="absolute top-0 left-0 right-0 z-20">
        <motion.div
          initial={{ y: -100 }}
          animate={{ y: 0 }}
          className="flex items-center justify-between p-4"
        >
          <Link href="/profile/orders">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-3 bg-white rounded-full shadow-lg"
            >
              <ArrowLeft className="w-5 h-5 text-gray-700" />
            </motion.button>
          </Link>
          
          <div className="flex gap-2">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleRefresh}
              className="p-3 bg-white rounded-full shadow-lg"
              title="Refresh status"
            >
              <RefreshCw className="w-5 h-5 text-gray-700" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-3 bg-white rounded-full shadow-lg"
            >
              <Share2 className="w-5 h-5 text-gray-700" />
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="p-3 bg-white rounded-full shadow-lg"
            >
              <HelpCircle className="w-5 h-5 text-gray-700" />
            </motion.button>
          </div>
        </motion.div>
      </div>

      {/* Order Info Badge */}
      <div className="absolute top-20 left-4 z-20">
        <div className="bg-white/90 backdrop-blur-sm rounded-xl px-4 py-2 shadow-lg">
          <p className="text-xs text-gray-500">Order</p>
          <p className="font-bold text-gray-900">#{order?.orderNumber || orderId.slice(0, 8)}</p>
        </div>
      </div>

      {/* Progress Bar */}
      {shouldSimulate && (
        <div className="absolute top-20 left-32 right-4 z-20">
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            className="bg-white/90 backdrop-blur-sm rounded-full h-2 overflow-hidden"
          >
            <motion.div
              className="h-full bg-gradient-to-r from-green-400 to-green-600"
              initial={{ width: 0 }}
              animate={{ width: `${progress * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </motion.div>
          <div className="flex justify-between mt-2 text-xs text-white font-medium">
            <span className="bg-black/50 px-2 py-1 rounded-full">🍽️ {order?.restaurant?.name || 'Restaurant'}</span>
            <span className="bg-black/50 px-2 py-1 rounded-full">
              {Math.round(progress * 100)}% complete
            </span>
            <span className="bg-black/50 px-2 py-1 rounded-full">🏠 You</span>
          </div>
        </div>
      )}

      {/* Floating ETA Card */}
      <motion.div
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="absolute top-36 left-1/2 -translate-x-1/2 z-20"
      >
        <div className="bg-white rounded-2xl shadow-xl px-6 py-3 flex items-center gap-4">
          <div className="text-center">
            <p className="text-3xl font-bold text-gray-900">
              {shouldSimulate ? estimatedTimeRemaining : getStatusText(order?.status)}
            </p>
            <p className="text-xs text-gray-500">
              {shouldSimulate ? 'Estimated arrival' : 'Order status'}
            </p>
          </div>
          <div className="w-px h-10 bg-gray-200" />
          <motion.div
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="text-4xl"
          >
            {getStatusEmoji(order?.status)}
          </motion.div>
        </div>
      </motion.div>

      {/* Bottom Sheet - Order Status */}
      <div className="absolute bottom-0 left-0 right-0 z-20">
        <div className="flex justify-center mb-2">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowDetails(!showDetails)}
            className="bg-white px-6 py-2 rounded-full shadow-lg text-sm font-medium text-gray-700"
          >
            {showDetails ? 'Hide Details' : 'Show Details'}
          </motion.button>
        </div>

        <AnimatePresence>
          {showDetails && (
            <motion.div
              initial={{ y: 300 }}
              animate={{ y: 0 }}
              exit={{ y: 300 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            >
              <OrderStatusTimeline
                currentStatus={getDisplayStatus()}
                estimatedTime={estimatedTimeRemaining}
                courierName={order?.courier?.name || 'Looking for courier...'}
                courierPhone={order?.courier?.phone || ''}
                onCallCourier={handleCallCourier}
                onMessageCourier={handleMessageCourier}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Polling Indicator */}
      <div className="absolute bottom-4 left-4 z-30">
        <div className="flex items-center gap-2 bg-black/50 px-3 py-1 rounded-full text-xs text-white">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
          Live tracking
        </div>
      </div>
    </div>
  );
}

// Helper functions
function getStatusText(status?: string): string {
  switch (status) {
    case 'PENDING': return 'Pending';
    case 'CONFIRMED': return 'Confirmed';
    case 'PREPARING': return 'Preparing';
    case 'READY_FOR_PICKUP': return 'Ready';
    case 'PICKED_UP': return 'Picked Up';
    case 'ON_THE_WAY': return 'On the Way';
    case 'DELIVERED': return 'Delivered';
    case 'CANCELLED': return 'Cancelled';
    default: return 'Processing';
  }
}

function getStatusEmoji(status?: string): string {
  switch (status) {
    case 'PENDING': return '⏳';
    case 'CONFIRMED': return '✅';
    case 'PREPARING': return '👨‍🍳';
    case 'READY_FOR_PICKUP': return '📦';
    case 'PICKED_UP': return '🛵';
    case 'ON_THE_WAY': return '🛵';
    case 'DELIVERED': return '🎉';
    case 'CANCELLED': return '❌';
    default: return '🍽️';
  }
}
