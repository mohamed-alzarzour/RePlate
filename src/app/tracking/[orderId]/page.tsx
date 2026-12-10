// Live Real-Time SSE Order Tracking Page
'use client';

import { useState, useCallback, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, HelpCircle, AlertCircle, RefreshCw, Radio } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { TrackingMap } from '@/presentation/components/features/tracking/TrackingMap';
import {
  OrderStatusTimeline,
  type OrderTrackingStatus,
} from '@/presentation/components/features/tracking/OrderStatusTimeline';
import { ShareButton } from '@/presentation/components/ui/ShareButton';

const FALLBACK_LOCATION = { lat: 41.2061, lng: 32.6204 };

interface TrackedOrder {
  id: string;
  orderNumber: string;
  status: OrderTrackingStatus;
  paymentStatus: string;
  deliveryType: 'DELIVERY' | 'PICKUP';
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  tax: number;
  tip: number;
  discount: number;
  total: number;
  currency?: string;
  deliveryAddress?: string | null;
  deliveryApartment?: string | null;
  deliveryCity?: string | null;
  deliveryLatitude?: number | null;
  deliveryLongitude?: number | null;
  estimatedPrepTime?: number;
  estimatedDeliveryTime?: string | null;
  cancellationReason?: string | null;
  pickupCodes?: string[];
  restaurant: {
    id: string;
    name: string;
    slug?: string;
    address?: string;
    city?: string;
    latitude?: number;
    longitude?: number;
    phone?: string | null;
  };
  courier?: {
    id: string;
    name: string;
    phone?: string | null;
    vehicleType?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    specialInstructions?: string | null;
  }>;
}

export default function OrderTrackingPage() {
  const params = useParams();
  const orderId = params?.orderId as string;

  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.error || 'Order not found');
        setOrder(null);
        return;
      }
      const data = await res.json();
      setOrder(data.order);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Failed to load order details.');
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`);
        if (cancelled) return;
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (!cancelled) {
            setErrorMsg(errData.error || 'Order not found');
            setOrder(null);
          }
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setOrder(data.order);
          setErrorMsg(null);
        }
      } catch {
        if (!cancelled) setErrorMsg('Failed to load order details.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const initTimer = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 30000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, []);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    if (!orderId) return;
    const es = new EventSource(`/api/orders/${encodeURIComponent(orderId)}/stream`);

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.addEventListener('snapshot', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                status: payload.status ?? prev.status,
                paymentStatus: payload.paymentStatus ?? prev.paymentStatus,
                estimatedDeliveryTime: payload.estimatedDeliveryTime ?? prev.estimatedDeliveryTime,
                courier: payload.courier !== undefined ? payload.courier : prev.courier,
              }
            : prev
        );
      } catch {
        // Ignore malformed SSE payload
      }
    });

    es.addEventListener('status_updated', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                status: payload.status ?? prev.status,
                cancellationReason:
                  payload.status === 'CANCELLED' ? payload.note || prev.cancellationReason : prev.cancellationReason,
              }
            : prev
        );
      } catch {
        // Ignore
      }
    });

    es.addEventListener('courier_assigned', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        if (payload.courier) {
          setOrder((prev) => (prev ? { ...prev, courier: payload.courier } : prev));
        }
      } catch {
        // Ignore
      }
    });

    es.addEventListener('courier_location', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        if (typeof payload.latitude === 'number' && typeof payload.longitude === 'number') {
          setOrder((prev) =>
            prev
              ? {
                  ...prev,
                  courier: prev.courier
                    ? {
                        ...prev.courier,
                        latitude: payload.latitude,
                        longitude: payload.longitude,
                      }
                    : {
                        id: 'courier',
                        name: 'Your Courier',
                        latitude: payload.latitude,
                        longitude: payload.longitude,
                      },
                }
              : prev
          );
        }
      } catch {
        // Ignore
      }
    });

    return () => {
      es.close();
    };
  }, [orderId]);

  const restLat = order?.restaurant?.latitude ?? FALLBACK_LOCATION.lat;
  const restLng = order?.restaurant?.longitude ?? FALLBACK_LOCATION.lng;
  const userLat = order?.deliveryLatitude ?? FALLBACK_LOCATION.lat;
  const userLng = order?.deliveryLongitude ?? FALLBACK_LOCATION.lng;
  const courierLat = order?.courier?.latitude;
  const courierLng = order?.courier?.longitude;

  // Memoize coordinates strictly so Mapbox never re-initializes
  const restaurantCoords = useMemo(() => ({ lat: restLat, lng: restLng }), [restLat, restLng]);

  const userCoords = useMemo(() => ({ lat: userLat, lng: userLng }), [userLat, userLng]);

  const courierCoords = useMemo(() => {
    if (typeof courierLat === 'number' && typeof courierLng === 'number') {
      return { lat: courierLat, lng: courierLng };
    }
    return null;
  }, [courierLat, courierLng]);

  const handleMapLoad = useCallback(() => {
    setIsMapLoaded(true);
  }, []);

  const estimatedLabel = useMemo(() => {
    if (!order) return undefined;
    if (order.estimatedDeliveryTime && nowMs !== null) {
      const mins = Math.max(
        1,
        Math.round((new Date(order.estimatedDeliveryTime).getTime() - nowMs) / 60000)
      );
      return `~${mins} min`;
    }
    return order.deliveryType === 'PICKUP'
      ? `~${order.estimatedPrepTime || 20} min`
      : `~${(order.estimatedPrepTime || 25) + 15} min`;
  }, [order, nowMs]);

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center max-w-sm">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Unable to Track Order</h1>
          <p className="text-gray-500 text-sm mb-6">{errorMsg}</p>
          <Link
            href="/profile/orders"
            className="inline-flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 transition-colors"
          >
            View My Orders
          </Link>
        </div>
      </div>
    );
  }

  if (isLoading || !order) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-white font-medium">Loading live order stream...</p>
        </div>
      </div>
    );
  }

  const displayAddress = [order.deliveryAddress, order.deliveryApartment, order.deliveryCity]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="relative h-[calc(100vh-4rem)] w-full overflow-hidden bg-slate-900">
      {/* Live Map / Fallback Route Layer */}
      <div className="absolute inset-0">
        <TrackingMap
          userLocation={userCoords}
          restaurantLocation={restaurantCoords}
          courierLocation={courierCoords}
          restaurantName={order.restaurant.name}
          deliveryAddress={displayAddress}
          deliveryType={order.deliveryType}
          onMapLoad={handleMapLoad}
        />

        <AnimatePresence>
          {!isMapLoaded && (
            <motion.div
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-900 flex items-center justify-center"
            >
              <div className="text-center">
                <div className="w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white font-medium">Preparing tracking view...</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Top Controls */}
      <div className="absolute top-0 left-0 right-0 z-20 p-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/profile/orders"
            aria-label="Back to orders"
            className="p-2.5 bg-white/95 rounded-full shadow-lg hover:bg-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-800" />
          </Link>

          <div className="bg-white/95 backdrop-blur-sm rounded-xl px-3.5 py-2 shadow-lg">
            <p className="text-[10px] uppercase tracking-wide text-gray-500 font-semibold">
              {order.restaurant.name}
            </p>
            <p className="font-mono font-bold text-gray-900 text-xs sm:text-sm">
              #{order.orderNumber}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 bg-black/65 backdrop-blur-sm px-3 py-1.5 rounded-full text-xs text-white font-medium">
            <Radio
              className={`w-3.5 h-3.5 ${
                sseConnected ? 'text-green-400 animate-pulse' : 'text-amber-400'
              }`}
            />
            {sseConnected ? 'Live SSE' : 'Syncing...'}
          </div>

          <button
            type="button"
            aria-label="Refresh order status"
            onClick={loadOrder}
            className="p-2.5 bg-white/95 rounded-full shadow-lg hover:bg-white transition-colors"
          >
            <RefreshCw className="w-5 h-5 text-gray-700" />
          </button>

          <ShareButton
            title={`RePlate Order #${order.orderNumber}`}
            text={`Track RePlate order #${order.orderNumber} from ${order.restaurant.name}`}
            url={`/tracking/${order.id}`}
            className="p-2.5 bg-white/95 rounded-full shadow-lg hover:bg-white"
          />

          <Link
            href={`/profile/support?orderId=${encodeURIComponent(order.id)}`}
            aria-label="Order help and support"
            className="p-2.5 bg-white/95 rounded-full shadow-lg hover:bg-white transition-colors"
          >
            <HelpCircle className="w-5 h-5 text-gray-700" />
          </Link>
        </div>
      </div>

      {/* Bottom Sheet Timeline & Receipt */}
      <div className="absolute bottom-0 left-0 right-0 z-20 max-w-2xl mx-auto">
        <div className="flex justify-center mb-2">
          <button
            type="button"
            onClick={() => setShowDetails(!showDetails)}
            className="bg-white px-5 py-1.5 rounded-full shadow-lg text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            {showDetails ? 'Hide Order Details' : 'Show Order Details'}
          </button>
        </div>

        <AnimatePresence>
          {showDetails && (
            <motion.div
              initial={{ y: 240 }}
              animate={{ y: 0 }}
              exit={{ y: 240 }}
              transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            >
              <OrderStatusTimeline
                orderId={order.id}
                currentStatus={order.status}
                deliveryType={order.deliveryType}
                estimatedTime={estimatedLabel}
                courierName={order.courier?.name}
                courierPhone={order.courier?.phone}
                courierVehicle={order.courier?.vehicleType}
                pickupCodes={order.pickupCodes}
                restaurantName={order.restaurant.name}
                restaurantSlug={order.restaurant.slug}
                items={order.items}
                subtotal={order.subtotal}
                deliveryFee={order.deliveryFee}
                serviceFee={order.serviceFee}
                tax={order.tax}
                tip={order.tip}
                discount={order.discount}
                total={order.total}
                currency={order.currency}
                cancellationReason={order.cancellationReason}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
