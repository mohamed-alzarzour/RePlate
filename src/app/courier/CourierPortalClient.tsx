// Courier Live Delivery Portal & Delivery History Client Component
'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Bike,
  MapPin,
  Navigation,
  Phone,
  CheckCircle2,
  XCircle,
  Package,
  RefreshCw,
  Loader2,
  Radio,
  Star,
  Store,
  AlertCircle,
  Banknote,
  ExternalLink,
  History,
  Clock,
  ChevronDown,
  X,
  Undo2,
  Leaf,
  KeyRound,
  LifeBuoy,
  Settings,
  Lock,
} from 'lucide-react';
import { formatMoney } from '@/lib/currency';
import { CourierSettingsPanel } from './CourierSettingsPanel';

interface CourierOrder {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  currency?: string;
  tip: number;
  deliveryFee: number;
  isRescueOrder?: boolean;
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

interface CourierHistoryOrder {
  id: string;
  orderNumber: string;
  status: string;
  outcome: 'DELIVERED' | 'NOT_DELIVERED';
  total: number;
  deliveryFee: number;
  tip: number;
  paymentMethod: string;
  paymentStatus: string;
  deliveryAddress: string | null;
  deliveryApartment: string | null;
  deliveryCity: string | null;
  cancellationReason: string | null;
  createdAt: string;
  actualPickupTime: string | null;
  actualDeliveryTime: string | null;
  cancelledAt: string | null;
  customerName: string;
  customerPhone: string | null;
  itemCount: number;
  restaurant: {
    id: string;
    name: string;
    city: string;
    address: string;
  };
  items: Array<{ id: string; name: string; quantity: number }>;
  statusHistory: Array<{
    id: string;
    status: string;
    note: string | null;
    createdAt: string;
  }>;
}

interface HistorySummary {
  totalHistory: number;
  deliveredCount: number;
  notDeliveredCount: number;
  successRatePercent: number;
  totalEarningsTry: number;
  totalTipsTry: number;
}

interface CourierProfile {
  city?: string | null;
  isAvailable: boolean;
  vehicleType: 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING';
  licensePlate?: string | null;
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

const RELEASE_PRESETS = [
  'Unable to reach restaurant in time',
  'Vehicle issue before pickup',
  'Long kitchen wait / need to unassign',
  'Personal emergency before pickup',
];

const UNDELIVERABLE_PRESETS = [
  'Customer unreachable after multiple calls',
  'Incorrect or incomplete delivery address',
  'Customer refused order at door',
  'Vehicle accident / damaged order after pickup',
  'Building access blocked / no answer',
];

export function CourierPortalClient({ courierName }: CourierPortalClientProps) {
  const [activeTab, setActiveTab] = useState<'live' | 'history' | 'settings'>('live');
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [profile, setProfile] = useState<CourierProfile | null>(null);
  const [activeOrders, setActiveOrders] = useState<CourierOrder[]>([]);
  const [availableOrders, setAvailableOrders] = useState<CourierOrder[]>([]);
  const [completedToday, setCompletedToday] = useState(0);

  // Delivery history state
  const [historyFilter, setHistoryFilter] = useState<'all' | 'delivered' | 'not_delivered'>('all');
  const [historyOrders, setHistoryOrders] = useState<CourierHistoryOrder[]>([]);
  const [historySummary, setHistorySummary] = useState<HistorySummary>({
    totalHistory: 0,
    deliveredCount: 0,
    notDeliveredCount: 0,
    successRatePercent: 100,
    totalEarningsTry: 0,
    totalTipsTry: 0,
  });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  // Pre-pickup release modal, post-pickup not-delivered modal & Rescue PIN modal
  const [releaseModalOrder, setReleaseModalOrder] = useState<CourierOrder | null>(null);
  const [releaseReason, setReleaseReason] = useState('');
  const [failModalOrder, setFailModalOrder] = useState<CourierOrder | null>(null);
  const [failReason, setFailReason] = useState('');
  const [rescuePinModalOrder, setRescuePinModalOrder] = useState<CourierOrder | null>(null);
  const [rescuePinInput, setRescuePinInput] = useState('');
  const [rescuePinError, setRescuePinError] = useState<string | null>(null);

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
      const res = await fetch('/api/courier/available-orders', { cache: 'no-store' });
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

  const fetchHistory = useCallback(
    async (filterVal: 'all' | 'delivered' | 'not_delivered' = historyFilter) => {
      setHistoryLoading(true);
      try {
        const res = await fetch(`/api/courier/history?filter=${encodeURIComponent(filterVal)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data.success) {
          setHistoryOrders(data.orders || []);
          if (data.summary) setHistorySummary(data.summary);
        }
      } catch {
        // Non-fatal
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyFilter]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/courier/available-orders', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/courier/history?filter=all', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/api/courier/requests', { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([availData, histData, reqData]) => {
        if (!active) return;
        if (availData?.success) {
          setProfile(availData.profile);
          setActiveOrders(availData.activeOrders || []);
          setAvailableOrders(availData.availableOrders || []);
          setCompletedToday(availData.completedToday || 0);
          if (availData.profile?.currentLatitude && availData.profile?.currentLongitude) {
            setLastGpsCoords({
              lat: availData.profile.currentLatitude,
              lng: availData.profile.currentLongitude,
            });
          }
        }
        if (histData?.success) {
          setHistoryOrders(histData.orders || []);
          if (histData.summary) setHistorySummary(histData.summary);
        }
        if (reqData?.success && Array.isArray(reqData.requests)) {
          setPendingRequestCount(
            reqData.requests.filter((r: { status: string }) => r.status === 'PENDING').length
          );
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
    nextStatus: 'RELEASE' | 'PICKED_UP' | 'ON_THE_WAY' | 'DELIVERED' | 'CANCELLED',
    note?: string,
    handoffPin?: string
  ) => {
    setBusyOrderId(orderId);
    setFeedback(null);
    setRescuePinError(null);
    try {
      const res = await fetch(`/api/courier/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          ...(note ? { note } : {}),
          ...(handoffPin ? { handoffPin } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (handoffPin !== undefined && rescuePinModalOrder?.id === orderId) {
          setRescuePinError(data.error || 'Incorrect Rescue PIN.');
        } else {
          setFeedback({ type: 'error', text: data.error || 'Failed to update status.' });
        }
      } else {
        setFeedback({
          type: 'success',
          text:
            nextStatus === 'RELEASE'
              ? 'Assignment released! The order stays active and is available for other couriers.'
              : nextStatus === 'DELIVERED'
                ? 'Delivery completed! Recorded in your Delivery History.'
                : nextStatus === 'CANCELLED'
                  ? 'Order marked as Not Delivered and logged in Delivery History for City Admin review.'
                  : `Status updated to ${nextStatus.replace(/_/g, ' ').toLowerCase()}.`,
        });
        setReleaseModalOrder(null);
        setReleaseReason('');
        setFailModalOrder(null);
        setFailReason('');
        setRescuePinModalOrder(null);
        setRescuePinInput('');
        setRescuePinError(null);
      }
      await Promise.all([fetchOrders(true), fetchHistory(historyFilter)]);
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
                {profile?.city && <span>· {profile.city}</span>}
              </div>
              <h1 className="text-2xl md:text-3xl font-bold">Welcome, {courierName}</h1>
              <p className="text-blue-100 text-sm mt-1">
                Accept nearby deliveries, broadcast live GPS, and track delivered &amp; not-delivered history.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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

              {/* Locked Operating Area Badge — Transfer requires Admin Approval in Settings */}
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Operating area is locked — click to request an admin-approved area change"
                className="flex items-center gap-1.5 px-3 py-2.5 bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-xs font-semibold text-white transition-colors"
              >
                <Lock className="w-3.5 h-3.5 text-blue-100 shrink-0" />
                <span>{profile?.city || 'Area Unset'}</span>
                <span className="text-[10px] text-blue-200 underline ml-1">Change</span>
              </button>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6">
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Active Deliveries</p>
              <p className="text-2xl font-extrabold">{activeOrders.length}</p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Delivered Today</p>
              <p className="text-2xl font-extrabold">{completedToday}</p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Delivered (History)</p>
              <p className="text-2xl font-extrabold text-green-200">
                {historySummary.deliveredCount}
              </p>
            </div>
            <div className="bg-white/15 backdrop-blur-sm rounded-xl p-3.5">
              <p className="text-xs text-blue-100">Not Delivered</p>
              <p className="text-2xl font-extrabold text-red-200">
                {historySummary.notDeliveredCount}
              </p>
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

      {/* Portal Tabs */}
      <div className="bg-white border-b border-gray-200 sticky top-16 z-30">
        <div className="container mx-auto px-4 flex gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`px-3 sm:px-4 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold border-b-2 inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'live'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Package className="w-4 h-4 shrink-0" />
            Live Queue &amp; Active ({activeOrders.length + availableOrders.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              void fetchHistory(historyFilter);
            }}
            className={`px-3 sm:px-4 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold border-b-2 inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'history'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            Delivery History ({historySummary.totalHistory})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-3 sm:px-4 py-3 sm:py-3.5 text-xs sm:text-sm font-semibold border-b-2 inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'settings'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            Settings &amp; Requests
            {pendingRequestCount > 0 && (
              <span className="px-1.5 py-0.5 bg-amber-400 text-gray-900 rounded-full text-[10px] font-extrabold">
                {pendingRequestCount}
              </span>
            )}
          </button>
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

        {activeTab === 'live' ? (
          <>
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                              #{order.orderNumber}
                            </span>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                              {order.status.replace(/_/g, ' ')}
                            </span>
                            {order.isRescueOrder && (
                              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                                <Leaf className="w-3 h-3" /> Rescue · PIN Required
                              </span>
                            )}
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-extrabold text-gray-900">
                              {formatMoney(order.total, order.currency || 'TRY')}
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

                        <div className="text-xs text-gray-500">
                          {order.items.map((i) => `${i.quantity}x ${i.name}`).join(' · ')}
                        </div>

                        {/* Progression + Pre-Pickup Release / Post-Pickup Not Delivered CTA */}
                        <div className="pt-2 flex flex-wrap gap-2">
                          {(order.status === 'CONFIRMED' ||
                            order.status === 'PREPARING' ||
                            order.status === 'READY_FOR_PICKUP') && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAdvanceStatus(order.id, 'PICKED_UP')}
                                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2"
                              >
                                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                                Confirm Pickup
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setReleaseModalOrder(order);
                                  setReleaseReason('');
                                }}
                                className="px-3.5 py-3 bg-amber-50 text-amber-800 border border-amber-200 rounded-xl font-semibold text-xs hover:bg-amber-100 disabled:opacity-50 inline-flex items-center gap-1.5"
                              >
                                <Undo2 className="w-4 h-4" />
                                Release Order
                              </button>
                            </>
                          )}
                          {order.status === 'PICKED_UP' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdvanceStatus(order.id, 'ON_THE_WAY')}
                              className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                              {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                              On the Way
                            </button>
                          )}
                          {(order.status === 'PICKED_UP' || order.status === 'ON_THE_WAY') && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (order.isRescueOrder) {
                                    setRescuePinModalOrder(order);
                                    setRescuePinInput('');
                                    setRescuePinError(null);
                                  } else {
                                    void handleAdvanceStatus(order.id, 'DELIVERED');
                                  }
                                }}
                                className="flex-1 py-3 bg-green-600 text-white rounded-xl font-bold text-sm hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-2"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : order.isRescueOrder ? (
                                  <KeyRound className="w-4 h-4" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4" />
                                )}
                                {order.isRescueOrder ? 'Verify PIN & Deliver' : 'Mark Delivered'}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setFailModalOrder(order);
                                  setFailReason('');
                                }}
                                className="px-3.5 py-3 bg-red-50 text-red-700 border border-red-200 rounded-xl font-semibold text-xs hover:bg-red-100 disabled:opacity-50 inline-flex items-center gap-1.5"
                              >
                                <XCircle className="w-4 h-4" />
                                Not Delivered
                              </button>
                              <Link
                                href={`/profile/support?orderId=${encodeURIComponent(order.id)}`}
                                className="px-3 py-3 bg-gray-100 text-gray-700 border border-gray-200 rounded-xl font-semibold text-xs hover:bg-gray-200 inline-flex items-center gap-1"
                                title="Contact City Admin Support"
                              >
                                <LifeBuoy className="w-4 h-4" />
                                Help
                              </Link>
                            </>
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
                                {order.distanceKm !== null
                                  ? ` · ${order.distanceKm.toFixed(1)} km`
                                  : ''}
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
          </>
        ) : activeTab === 'history' ? (
          /* Delivery History Tab (Delivered vs Not Delivered) */
          <section className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-green-200 p-4">
                <p className="text-xs text-gray-500 font-medium">Delivered Orders</p>
                <p className="text-2xl font-extrabold text-green-700 mt-1">
                  {historySummary.deliveredCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-red-200 p-4">
                <p className="text-xs text-gray-500 font-medium">Not Delivered / Cancelled</p>
                <p className="text-2xl font-extrabold text-red-600 mt-1">
                  {historySummary.notDeliveredCount}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-blue-200 p-4">
                <p className="text-xs text-gray-500 font-medium">Completion Rate</p>
                <p className="text-2xl font-extrabold text-blue-700 mt-1">
                  {historySummary.successRatePercent}%
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-emerald-200 p-4">
                <p className="text-xs text-gray-500 font-medium">Delivery Earnings + Tips</p>
                <p className="text-2xl font-extrabold text-emerald-700 mt-1">
                  ₺{historySummary.totalEarningsTry.toFixed(2)}
                </p>
              </div>
            </div>

            {/* Filter Pills + Refresh */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all' as const, label: `All (${historySummary.totalHistory})` },
                  { id: 'delivered' as const, label: `Delivered (${historySummary.deliveredCount})` },
                  {
                    id: 'not_delivered' as const,
                    label: `Not Delivered (${historySummary.notDeliveredCount})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setHistoryFilter(tab.id);
                      void fetchHistory(tab.id);
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                      historyFilter === tab.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => fetchHistory(historyFilter)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh History
              </button>
            </div>

            {historyLoading ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-blue-600" />
              </div>
            ) : historyOrders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-12 text-center text-gray-500">
                <History className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="font-semibold text-gray-800">No orders in this history filter yet</p>
                <p className="text-xs text-gray-400 mt-1">
                  Completed deliveries and undelivered/cancelled orders will appear here with full timelines.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {historyOrders.map((order) => {
                  const isDelivered = order.outcome === 'DELIVERED';
                  const isExpanded = expandedHistoryId === order.id;
                  return (
                    <div
                      key={order.id}
                      className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${
                        isDelivered ? 'border-green-200' : 'border-red-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedHistoryId(isExpanded ? null : order.id)}
                        className="w-full p-4 text-left hover:bg-gray-50/70 transition-colors flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`p-2.5 rounded-xl shrink-0 ${
                              isDelivered
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {isDelivered ? (
                              <CheckCircle2 className="w-5 h-5" />
                            ) : (
                              <XCircle className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-gray-900">
                                #{order.orderNumber}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                  isDelivered
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {isDelivered ? 'DELIVERED' : `NOT DELIVERED (${order.status})`}
                              </span>
                              <span className="text-xs text-gray-500">
                                {order.restaurant.city}
                              </span>
                            </div>
                            <p className="text-sm font-bold text-gray-900 mt-1">
                              {order.restaurant.name} → {order.customerName}
                            </p>
                            <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                              <Clock className="w-3 h-3" />
                              {new Date(
                                order.actualDeliveryTime || order.cancelledAt || order.createdAt
                              ).toLocaleString()}
                            </p>
                            {!isDelivered && order.cancellationReason && (
                              <p className="text-xs text-red-700 font-medium mt-1">
                                Reason: {order.cancellationReason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="text-sm font-bold text-gray-900">
                              Order ₺{order.total.toFixed(2)}
                            </p>
                            {isDelivered ? (
                              <p className="text-xs font-semibold text-green-700">
                                Earned ₺{(order.deliveryFee + order.tip).toFixed(2)}
                              </p>
                            ) : (
                              <p className="text-xs text-red-600 font-medium">Not completed</p>
                            )}
                          </div>
                          <ChevronDown
                            className={`w-4 h-4 text-gray-400 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-5 pb-4 pt-3 border-t border-gray-100 bg-gray-50/60 space-y-3 text-xs">
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <p className="font-bold text-gray-700 mb-0.5">Pickup Restaurant</p>
                              <p className="text-gray-600">
                                {order.restaurant.name} — {order.restaurant.address},{' '}
                                {order.restaurant.city}
                              </p>
                            </div>
                            <div>
                              <p className="font-bold text-gray-700 mb-0.5">Customer Dropoff</p>
                              <p className="text-gray-600">
                                {order.customerName}
                                {order.customerPhone ? ` (${order.customerPhone})` : ''} —{' '}
                                {[order.deliveryAddress, order.deliveryApartment, order.deliveryCity]
                                  .filter(Boolean)
                                  .join(', ')}
                              </p>
                            </div>
                          </div>

                          <div>
                            <p className="font-bold text-gray-700 mb-1">Items ({order.itemCount})</p>
                            <p className="text-gray-600">
                              {order.items.map((i) => `${i.quantity}x ${i.name}`).join(' · ')}
                            </p>
                          </div>

                          {order.statusHistory.length > 0 && (
                            <div>
                              <p className="font-bold text-gray-700 mb-1.5">Delivery Timeline Log</p>
                              <div className="space-y-1.5">
                                {order.statusHistory.map((ev) => (
                                  <div
                                    key={ev.id}
                                    className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-100"
                                  >
                                    <div>
                                      <span className="font-bold text-gray-800">
                                        {ev.status.replace(/_/g, ' ')}
                                      </span>
                                      {ev.note && (
                                        <span className="text-gray-600 ml-2">— {ev.note}</span>
                                      )}
                                    </div>
                                    <span className="text-[11px] text-gray-400">
                                      {new Date(ev.createdAt).toLocaleString()}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <CourierSettingsPanel
            profile={profile}
            activeDeliveryCount={activeOrders.length}
            isTrackingGps={isTrackingGps}
            onToggleLiveGps={toggleLiveGps}
            onProfileUpdated={() => fetchOrders(true)}
            onPendingRequestCountChange={setPendingRequestCount}
          />
        )}
      </div>

      {/* Release Assignment Before Pickup Modal */}
      {releaseModalOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Release Order Assignment</h3>
                <p className="text-xs text-gray-500">Order #{releaseModalOrder.orderNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setReleaseModalOrder(null)}
                className="p-1 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                Because you have not picked up the food yet, releasing this assignment{' '}
                <strong>will NOT cancel the customer&apos;s order</strong>. It immediately returns to
                the queue so another courier can pick it up.
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RELEASE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReleaseReason(preset)}
                    className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                      releaseReason === preset
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={releaseReason}
                onChange={(e) => setReleaseReason(e.target.value)}
                placeholder="Briefly explain why you are releasing this pickup..."
                className="w-full p-3 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 outline-none resize-none"
              />
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReleaseModalOrder(null)}
                className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={releaseReason.trim().length < 3 || busyOrderId === releaseModalOrder.id}
                onClick={() =>
                  handleAdvanceStatus(releaseModalOrder.id, 'RELEASE', releaseReason.trim())
                }
                className="px-4 py-2 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busyOrderId === releaseModalOrder.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Release Back to Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Undeliverable / Not Delivered Modal (Post-Pickup Only) */}
      {failModalOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Report Not Delivered</h3>
                <p className="text-xs text-gray-500">Order #{failModalOrder.orderNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setFailModalOrder(null)}
                className="p-1 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-xs text-gray-600">
                Select or enter the reason why this order could not be delivered. This will be logged
                in your Delivery History and visible to city administrators.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {UNDELIVERABLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFailReason(preset)}
                    className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
                      failReason === preset
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
                placeholder="Describe why the delivery could not be completed..."
                className="w-full p-3 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-red-500 outline-none resize-none"
              />
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFailModalOrder(null)}
                className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={failReason.trim().length < 3 || busyOrderId === failModalOrder.id}
                onClick={() =>
                  handleAdvanceStatus(failModalOrder.id, 'CANCELLED', failReason.trim())
                }
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busyOrderId === failModalOrder.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Not Delivered
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enter Customer Rescue PIN Modal (Required for Nightly Rescue Delivery Handoff) */}
      {rescuePinModalOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Enter Customer Rescue PIN</h3>
                  <p className="text-xs text-gray-500">Order #{rescuePinModalOrder.orderNumber}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRescuePinModalOrder(null)}
                className="p-1 hover:bg-gray-100 rounded-lg"
                aria-label="Close PIN modal"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rescuePinInput.trim()) return;
                void handleAdvanceStatus(
                  rescuePinModalOrder.id,
                  'DELIVERED',
                  undefined,
                  rescuePinInput.trim()
                );
              }}
            >
              <div className="p-5 space-y-4">
                <p className="text-xs text-gray-600">
                  Ask <strong>{rescuePinModalOrder.customerName || 'the customer'}</strong> for
                  their 6-digit Nightly Rescue handoff PIN (e.g.{' '}
                  <code className="font-mono font-semibold">RP-482910</code> or{' '}
                  <code className="font-mono font-semibold">482910</code>). Delivery cannot be
                  completed without it.
                </p>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={12}
                  value={rescuePinInput}
                  onChange={(e) => setRescuePinInput(e.target.value.toUpperCase())}
                  placeholder="RP-482910"
                  className="w-full px-4 py-3 text-center text-xl font-mono font-extrabold tracking-widest border-2 border-emerald-200 rounded-xl focus:border-emerald-500 focus:outline-none"
                />
                {rescuePinError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{rescuePinError}</span>
                  </div>
                )}
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between gap-2 text-xs text-gray-600">
                  <span>Customer&apos;s phone died or PIN unavailable?</span>
                  <Link
                    href={`/profile/support?orderId=${encodeURIComponent(rescuePinModalOrder.id)}`}
                    className="font-bold text-blue-600 hover:underline whitespace-nowrap"
                  >
                    Contact City Admin
                  </Link>
                </div>
              </div>
              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRescuePinModalOrder(null)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!rescuePinInput.trim() || busyOrderId === rescuePinModalOrder.id}
                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {busyOrderId === rescuePinModalOrder.id && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  Verify PIN &amp; Complete Delivery
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
