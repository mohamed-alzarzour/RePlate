// Courier Live Delivery Portal Client Component
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Bike,
  MapPin,
  Navigation,
  Phone,
  CheckCircle2,
  Package,
  RefreshCw,
  Loader2,
  Radio,
  Star,
  Store,
  AlertCircle,
  Banknote,
  ExternalLink,
} from 'lucide-react';

interface CourierOrder {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  tip: number;
  deliveryFee: number;
  paymentMethod: string;
  paymentStatus: string;
  deliveryAddress: string | null;
  deliveryApartment: string | null;
  deliveryCity: string | null;
  deliveryLatitude: number | null;
  deliveryLongitude: number | null;
  deliveryInstructions: string | null;
  distanceKm: number | null;
  createdAt: string;
  itemCount: number;
  customerName?: string;
  customerPhone?: string | null;
  restaurant: {
    id: string;
    name: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
    phone: string | null;
  };
  items: Array<{ id: string; name: string; quantity: number }>;
}

interface CourierProfile {
  isAvailable: boolean;
  vehicleType: 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING';
  totalDeliveries: number;
  rating: number;
  currentLatitude: number | null;
  currentLongitude: number | null;
}

interface CourierPortalClientProps {
  courierName: string;
  courierEmail: string;
}

const VEHICLES: Array<{ value: CourierProfile['vehicleType']; label: string }> = [
  { value: 'MOTORCYCLE', label: '🛵 Motorcycle' },
  { value: 'BICYCLE', label: '🚲 Bicycle' },
  { value: 'CAR', label: '🚗 Car' },
  { value: 'WALKING', label: '🚶 On Foot' },
];

export function CourierPortalClient({ courierName }: CourierPortalClientProps) {
  const [profile, setProfile] = useState<CourierProfile | null>(null);
  const [activeOrders, setActiveOrders] = useState<CourierOrder[]>([]);
  const [availableOrders, setAvailableOrders] = useState<CourierOrder[]>([]);
  const [completedToday, setCompletedToday] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [isTrackingGps, setIsTrackingGps] = useState(false);
  const [lastGpsCoords, setLastGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const watchIdRef = useRef<number | null>(null);
  const lastBroadcastAtRef = useRef<number>(0);

  const fetchOrders = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const res = await fetch('/api/courier/available-orders');
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setProfile(data.profile);
        setActiveOrders(data.activeOrders || []);
        setAvailableOrders(data.availableOrders || []);
        setCompletedToday(data.completedToday || 0);
        if (data.profile?.currentLatitude && data.profile?.currentLongitude) {
          setLastGpsCoords({
            lat: data.profile.currentLatitude,
            lng: data.profile.currentLongitude,
          });
        }
      }
    } catch {
      // Keep UI responsive
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/courier/available-orders')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success) return;
        setProfile(data.profile);
        setActiveOrders(data.activeOrders || []);
        setAvailableOrders(data.availableOrders || []);
        setCompletedToday(data.completedToday || 0);
        if (data.profile?.currentLatitude && data.profile?.currentLongitude) {
          setLastGpsCoords({
            lat: data.profile.currentLatitude,
            lng: data.profile.currentLongitude,
          });
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const interval = setInterval(() => fetchOrders(true), 15_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetchOrders]);

  // Clean up GPS watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const pushLocation = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch('/api/courier/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: lat, longitude: lng }),
      });
      if (res.ok) {
        setLastGpsCoords({ lat, lng });
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const toggleLiveGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({ type: 'error', text: 'Geolocation is not supported in this browser.' });
      return;
    }

    if (isTrackingGps) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsTrackingGps(false);
      return;
    }

    setFeedback(null);
    setIsTrackingGps(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastBroadcastAtRef.current < 8000) return;
        lastBroadcastAtRef.current = now;
        pushLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setFeedback({ type: 'error', text: `GPS error: ${err.message}` });
        setIsTrackingGps(false);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10_000 }
    );
  };

  const handleToggleAvailability = async () => {
    if (!profile) return;
    const next = !profile.isAvailable;
    setProfile({ ...profile, isAvailable: next });
    try {
      await fetch('/api/courier/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAvailable: next }),
      });
    } catch {
      setProfile({ ...profile, isAvailable: !next });
    }
  };

  const handleChangeVehicle = async (vehicleType: CourierProfile['vehicleType']) => {
    if (!profile) return;
    setProfile({ ...profile, vehicleType });
    await fetch('/api/courier/location', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleType }),
    }).catch(() => {});
  };

  const handleAcceptOrder = async (orderId: string) => {
    setBusyOrderId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/courier/orders/${encodeURIComponent(orderId)}/accept`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not accept order.' });
      } else {
        setFeedback({ type: 'success', text: 'Delivery accepted! Head to the restaurant.' });
      }
      await fetchOrders(true);
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceStatus = async (
    orderId: string,
    nextStatus: 'PICKED_UP' | 'ON_THE_WAY' | 'DELIVERED'
  ) => {
    setBusyOrderId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/courier/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to update status.' });
      } else {
        setFeedback({
          type: 'success',
          text:
            nextStatus === 'DELIVERED'
              ? 'Delivery completed! Great job.'
              : `Status updated to ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
        });
      }
      await fetchOrders(true);
    } finally {
      setBusyOrderId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-emerald-600 text-white">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 rounded-full text-xs font-semibold mb-2">
                <Bike className="w-3.5 h-3.5" />
                RePlate Courier Fleet
              </div>
              <h1 className="text-2xl md:text-3xl font-bold">Welcome, {courierName}</h1>
              <p className="text-blue-100 text-sm mt-1">
                Accept nearby deliveries and stream live GPS updates to customers.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Online / Offline Toggle */}
              <button
                type="button"
                onClick={handleToggleAvailability}
                className={`px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors shadow-sm ${
                  profile?.isAvailable
                    ? 'bg-green-500 hover:bg-green-400 text-white'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    profile?.isAvailable ? 'bg-white animate-pulse' : 'bg-gray-300'
                  }`}
                />
                {profile?.isAvailable ? 'Online & Receiving' : 'Offline'}
              </button>

              {/* Live GPS Stream Toggle */}
              <button
                type="button"
                onClick={toggleLiveGps}
                className={`px-4 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2 transition-colors shadow-sm ${
                  isTrackingGps
                    ? 'bg-amber-400 text-amber-950 hover:bg-amber-300'
                    : 'bg-white text-blue-700 hover:bg-blue-50'
                }`}
              >
                <Radio className={`w-4 h-4 ${isTrackingGps ? 'animate-pulse' : ''}`} />
                {isTrackingGps ? 'GPS Live' : 'Start Live GPS'}
              </button>

              {/* Vehicle Select */}
              <select
                aria-label="Vehicle type"
                value={profile?.vehicleType || 'MOTORCYCLE'}
                onChange={(e) =>
                  handleChangeVehicle(e.target.value as CourierProfile['vehicleType'])
                }
                className="px-3 py-2.5 rounded-xl bg-white/15 border border-white/25 text-white text-sm font-medium focus:outline-none"
              >
                {VEHICLES.map((v) => (
                  <option key={v.value} value={v.value} className="text-gray-900">
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Active Deliveries</p>
              <p className="text-2xl font-extrabold">{activeOrders.length}</p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Completed Today</p>
              <p className="text-2xl font-extrabold">{completedToday}</p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Total Deliveries</p>
              <p className="text-2xl font-extrabold">{profile?.totalDeliveries ?? 0}</p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Courier Rating</p>
              <p className="text-2xl font-extrabold flex items-center gap-1">
                <Star className="w-5 h-5 fill-yellow-300 text-yellow-300" />
                {(profile?.rating ?? 5.0).toFixed(1)}
              </p>
            </div>
          </div>

          {lastGpsCoords && (
            <p className="text-xs text-blue-100 mt-3 flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              Last GPS broadcast: {lastGpsCoords.lat.toFixed(5)}, {lastGpsCoords.lng.toFixed(5)}
            </p>
          )}
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 space-y-8">
        {feedback && (
          <div
            className={`p-4 rounded-xl text-sm font-medium flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-green-50 border border-green-200 text-green-800'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Section 1: My Active Deliveries */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-blue-600" />
              My Active Deliveries ({activeOrders.length})
            </h2>
            <button
              type="button"
              onClick={() => fetchOrders(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>

          {activeOrders.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-8 text-center text-gray-500">
              No active deliveries right now. Accept an order from the queue below!
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeOrders.map((order) => {
                const isBusy = busyOrderId === order.id;
                const dropoffText = [
                  order.deliveryAddress,
                  order.deliveryApartment,
                  order.deliveryCity,
                ]
                  .filter(Boolean)
                  .join(', ');

                const pickupMapUrl = `https://www.google.com/maps/search/?api=1&query=${order.restaurant.latitude},${order.restaurant.longitude}`;
                const dropoffMapUrl =
                  order.deliveryLatitude && order.deliveryLongitude
                    ? `https://www.google.com/maps/search/?api=1&query=${order.deliveryLatitude},${order.deliveryLongitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dropoffText)}`;

                return (
                  <motion.div
                    key={order.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-2xl shadow-sm border-2 border-blue-200 p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                          #{order.orderNumber}
                        </span>
                        <span className="ml-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                          {order.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-gray-900">
                          ₺{order.total.toFixed(2)}
                        </p>
                        {order.paymentMethod === 'CASH' && order.paymentStatus !== 'COMPLETED' && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                            <Banknote className="w-3.5 h-3.5" />
                            Collect Cash
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Pickup & Dropoff Stops */}
                    <div className="space-y-3 text-sm">
                      <div className="p-3 bg-orange-50/70 rounded-xl border border-orange-100">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-gray-900 flex items-center gap-1.5">
                            <Store className="w-4 h-4 text-orange-600" />
                            Pickup: {order.restaurant.name}
                          </p>
                          <div className="flex items-center gap-2">
                            {order.restaurant.phone && (
                              <a
                                href={`tel:${order.restaurant.phone}`}
                                className="p-1.5 bg-white rounded-lg border border-orange-200 text-orange-700 hover:bg-orange-100"
                                title="Call restaurant"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <a
                              href={pickupMapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 bg-white rounded-lg border border-orange-200 text-orange-700 hover:bg-orange-100"
                              title="Navigate to restaurant"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                          {order.restaurant.address}, {order.restaurant.city}
                        </p>
                      </div>

                      <div className="p-3 bg-green-50/70 rounded-xl border border-green-100">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-bold text-gray-900 flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-green-600" />
                            Dropoff: {order.customerName || 'Customer'}
                          </p>
                          <div className="flex items-center gap-2">
                            {order.customerPhone && (
                              <a
                                href={`tel:${order.customerPhone}`}
                                className="p-1.5 bg-white rounded-lg border border-green-200 text-green-700 hover:bg-green-100"
                                title="Call customer"
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <a
                              href={dropoffMapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 bg-white rounded-lg border border-green-200 text-green-700 hover:bg-green-100"
                              title="Navigate to customer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">{dropoffText}</p>
                        {order.deliveryInstructions && (
                          <p className="text-xs text-green-800 mt-1 italic">
                            Note: &ldquo;{order.deliveryInstructions}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Items summary */}
                    <div className="text-xs text-gray-500">
                      {order.items.map((i) => `${i.quantity}x ${i.name}`).join(' · ')}
                    </div>

                    {/* Progression CTA */}
                    <div className="pt-2 flex gap-2">
                      {(order.status === 'CONFIRMED' ||
                        order.status === 'PREPARING' ||
                        order.status === 'READY_FOR_PICKUP') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdvanceStatus(order.id, 'PICKED_UP')}
                          className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                          Confirm Pickup from Kitchen
                        </button>
                      )}
                      {order.status === 'PICKED_UP' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdvanceStatus(order.id, 'ON_THE_WAY')}
                          className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                          Start Delivery (On the Way)
                        </button>
                      )}
                      {(order.status === 'PICKED_UP' || order.status === 'ON_THE_WAY') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAdvanceStatus(order.id, 'DELIVERED')}
                          className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {isBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Available Pickups Queue */}
        <section>
          <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Navigation className="w-5 h-5 text-green-600" />
            Available Delivery Requests ({availableOrders.length})
          </h2>

          {availableOrders.length === 0 ? (
            <div className="bg-white border border-gray-100 rounded-2xl p-10 text-center text-gray-500">
              <Bike className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p>No unassigned delivery orders right now. Checking every 15 seconds...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {availableOrders.map((order) => {
                const isBusy = busyOrderId === order.id;
                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-gray-700">
                          #{order.orderNumber}
                        </span>
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                            order.status === 'READY_FOR_PICKUP'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {order.status === 'READY_FOR_PICKUP' ? 'Ready Now' : order.status}
                        </span>
                      </div>

                      <h3 className="font-bold text-gray-900">{order.restaurant.name}</h3>
                      <p className="text-xs text-gray-500">
                        {order.restaurant.address}, {order.restaurant.city}
                      </p>

                      <div className="pt-2 border-t border-gray-100 text-xs text-gray-600 space-y-1">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                          <span className="truncate">
                            Dropoff: {order.deliveryAddress || order.deliveryCity}
                          </span>
                        </p>
                        <div className="flex items-center justify-between pt-1">
                          <span>
                            {order.itemCount} item{order.itemCount > 1 ? 's' : ''}
                            {order.distanceKm !== null ? ` · ${order.distanceKm.toFixed(1)} km` : ''}
                          </span>
                          <span className="font-bold text-green-700">
                            Fee ₺{order.deliveryFee.toFixed(0)}
                            {order.tip > 0 ? ` + ₺${order.tip.toFixed(0)} tip` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAcceptOrder(order.id)}
                      className="w-full py-2.5 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Bike className="w-4 h-4" />
                      )}
                      Accept Delivery
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
