// Courier Portal Settings & Admin-Approval Requests Panel (Vehicle, GPS Location, Locked Area Transfer & Quit Request)
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  MapPin,
  Lock,
  Navigation,
  Bike,
  LogOut,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  X,
  Crosshair,
  ShieldAlert,
  ArrowRight,
  Undo2,
} from 'lucide-react';
import { ALL_PRESET_WORLD_CITIES } from '@/lib/world-cities';

interface CourierRequestItem {
  id: string;
  type: 'CITY_CHANGE' | 'QUIT_COURIER';
  currentCity: string | null;
  requestedCity: string | null;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedByAdmin?: { id: string; name: string; employeeNumber: string | null } | null;
  createdAt: string;
}

interface CourierSettingsPanelProps {
  profile: {
    city?: string | null;
    isAvailable: boolean;
    vehicleType: 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING';
    licensePlate?: string | null;
    currentLatitude: number | null;
    currentLongitude: number | null;
    totalDeliveries: number;
    rating: number;
  } | null;
  activeDeliveryCount: number;
  isTrackingGps: boolean;
  onToggleLiveGps: () => void;
  onProfileUpdated: () => Promise<void> | void;
  onPendingRequestCountChange?: (count: number) => void;
}

const VEHICLE_OPTIONS: Array<{
  value: 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING';
  label: string;
}> = [
  { value: 'MOTORCYCLE', label: '🛵 Motorcycle / Scooter' },
  { value: 'BICYCLE', label: '🚲 Bicycle / E-Bike' },
  { value: 'CAR', label: '🚗 Car' },
  { value: 'WALKING', label: '🚶 On Foot' },
];

const STATUS_STYLE: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REJECTED: 'bg-red-100 text-red-700 border-red-200',
  CANCELLED: 'bg-gray-100 text-gray-600 border-gray-200',
};

export function CourierSettingsPanel({
  profile,
  activeDeliveryCount,
  isTrackingGps,
  onToggleLiveGps,
  onProfileUpdated,
  onPendingRequestCountChange,
}: CourierSettingsPanelProps) {
  // Vehicle & License Plate
  const [vehicleType, setVehicleType] = useState<'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING'>(
    profile?.vehicleType || 'MOTORCYCLE'
  );
  const [licensePlate, setLicensePlate] = useState(profile?.licensePlate || '');
  const [savingVehicle, setSavingVehicle] = useState(false);

  // GPS Coordinates (Browser GPS + Manual Override)
  const [latInput, setLatInput] = useState(
    profile?.currentLatitude !== null && profile?.currentLatitude !== undefined
      ? String(profile.currentLatitude)
      : ''
  );
  const [lngInput, setLngInput] = useState(
    profile?.currentLongitude !== null && profile?.currentLongitude !== undefined
      ? String(profile.currentLongitude)
      : ''
  );
  const [savingGps, setSavingGps] = useState(false);

  // Area / City Change Request (Requires Admin Approval)
  const [requestedCity, setRequestedCity] = useState('');
  const [cityReason, setCityReason] = useState('');
  const [submittingCityReq, setSubmittingCityReq] = useState(false);

  // Quit / Resign Request Modal (Requires Admin Approval)
  const [quitModalOpen, setQuitModalOpen] = useState(false);
  const [quitReason, setQuitReason] = useState('');
  const [submittingQuit, setSubmittingQuit] = useState(false);

  // Requests history
  const [requests, setRequests] = useState<CourierRequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/courier/requests', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        const list: CourierRequestItem[] = data.requests || [];
        setRequests(list);
        onPendingRequestCountChange?.(list.filter((r) => r.status === 'PENDING').length);
        if (data.profile) {
          setVehicleType(data.profile.vehicleType || 'MOTORCYCLE');
          setLicensePlate(data.profile.licensePlate || '');
          if (data.profile.currentLatitude !== null && data.profile.currentLatitude !== undefined) {
            setLatInput(String(data.profile.currentLatitude));
          }
          if (
            data.profile.currentLongitude !== null &&
            data.profile.currentLongitude !== undefined
          ) {
            setLngInput(String(data.profile.currentLongitude));
          }
        }
      }
    } catch {
      // Keep UI responsive
    } finally {
      setLoadingRequests(false);
    }
  }, [onPendingRequestCountChange]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/courier/requests', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (res.ok && data.success) {
          const list: CourierRequestItem[] = data.requests || [];
          setRequests(list);
          onPendingRequestCountChange?.(list.filter((r) => r.status === 'PENDING').length);
          if (data.profile) {
            setVehicleType(data.profile.vehicleType || 'MOTORCYCLE');
            setLicensePlate(data.profile.licensePlate || '');
            if (
              data.profile.currentLatitude !== null &&
              data.profile.currentLatitude !== undefined
            ) {
              setLatInput(String(data.profile.currentLatitude));
            }
            if (
              data.profile.currentLongitude !== null &&
              data.profile.currentLongitude !== undefined
            ) {
              setLngInput(String(data.profile.currentLongitude));
            }
          }
        }
      } finally {
        if (!cancelled) setLoadingRequests(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onPendingRequestCountChange]);

  const pendingCityRequest = requests.find(
    (r) => r.type === 'CITY_CHANGE' && r.status === 'PENDING'
  );
  const pendingQuitRequest = requests.find(
    (r) => r.type === 'QUIT_COURIER' && r.status === 'PENDING'
  );

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVehicle(true);
    setNotice(null);
    try {
      const res = await fetch('/api/courier/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleType,
          licensePlate: licensePlate.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update vehicle details');
      setNotice({ type: 'success', text: 'Vehicle and license plate updated.' });
      await onProfileUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update vehicle details',
      });
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleCaptureBrowserGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNotice({ type: 'error', text: 'Browser Geolocation is not supported on this device.' });
      return;
    }
    setSavingGps(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatInput(String(lat));
        setLngInput(String(lng));
        try {
          const res = await fetch('/api/courier/location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ latitude: lat, longitude: lng, manualLocationUpdate: true }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to broadcast GPS location');
          setNotice({
            type: 'success',
            text: `Live GPS position updated to ${lat.toFixed(5)}, ${lng.toFixed(5)}.`,
          });
          await onProfileUpdated();
        } catch (err) {
          setNotice({
            type: 'error',
            text: err instanceof Error ? err.message : 'Failed to broadcast GPS location',
          });
        } finally {
          setSavingGps(false);
        }
      },
      (err) => {
        setSavingGps(false);
        setNotice({ type: 'error', text: `Could not read GPS: ${err.message}` });
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const handleSaveManualGps = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      setNotice({ type: 'error', text: 'Enter valid latitude (-90..90) and longitude (-180..180).' });
      return;
    }
    setSavingGps(true);
    setNotice(null);
    try {
      const res = await fetch('/api/courier/location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: lat, longitude: lng, manualLocationUpdate: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update location coordinates');
      setNotice({
        type: 'success',
        text: `Courier GPS location updated to ${lat.toFixed(5)}, ${lng.toFixed(5)}.`,
      });
      await onProfileUpdated();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update location coordinates',
      });
    } finally {
      setSavingGps(false);
    }
  };

  const handleSubmitCityChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedCity.trim() || cityReason.trim().length < 5) return;
    setSubmittingCityReq(true);
    setNotice(null);
    try {
      const res = await fetch('/api/courier/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CITY_CHANGE',
          requestedCity: requestedCity.trim(),
          reason: cityReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit area change request');
      setNotice({ type: 'success', text: data.message });
      setRequestedCity('');
      setCityReason('');
      await loadRequests();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit area change request',
      });
    } finally {
      setSubmittingCityReq(false);
    }
  };

  const handleSubmitQuitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quitReason.trim().length < 5) return;
    setSubmittingQuit(true);
    setNotice(null);
    try {
      const res = await fetch('/api/courier/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'QUIT_COURIER',
          reason: quitReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit resignation request');
      setNotice({ type: 'success', text: data.message });
      setQuitModalOpen(false);
      setQuitReason('');
      await loadRequests();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit resignation request',
      });
    } finally {
      setSubmittingQuit(false);
    }
  };

  const handleWithdrawRequest = async (id: string) => {
    setWithdrawingId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/courier/requests?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to withdraw request');
      setNotice({ type: 'success', text: 'Pending request withdrawn.' });
      await loadRequests();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to withdraw request',
      });
    } finally {
      setWithdrawingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-600" />
            Courier Settings, Location &amp; Area Requests
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage your vehicle, broadcast your live GPS position, request an approved operating
            area transfer, or submit a formal resignation request to your area administrator.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Card 1: Locked Operating Area & Admin-Approved Transfer Request */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" />
                Approved Operating Area
              </h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Your operating city is locked by your administrator so orders stay strictly isolated
                to your approved service zone.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-bold whitespace-nowrap">
              <Lock className="w-3 h-3" />
              {profile?.city || 'Not Assigned'}
            </span>
          </div>

          {pendingCityRequest ? (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-2 text-xs text-amber-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-600" />
                  Area Transfer Pending Admin Approval
                </span>
                <button
                  type="button"
                  disabled={withdrawingId === pendingCityRequest.id}
                  onClick={() => void handleWithdrawRequest(pendingCityRequest.id)}
                  className="px-2.5 py-1 bg-white border border-amber-300 text-amber-800 rounded-lg text-[11px] font-semibold hover:bg-amber-100 inline-flex items-center gap-1"
                >
                  <Undo2 className="w-3 h-3" /> Withdraw
                </button>
              </div>
              <p className="font-semibold">
                {pendingCityRequest.currentCity || 'Current Area'} →{' '}
                {pendingCityRequest.requestedCity}
              </p>
              <p className="text-amber-800">Reason: {pendingCityRequest.reason}</p>
              <p className="text-[11px] text-amber-700">
                Your operating city remains <strong>{profile?.city || 'current'}</strong> until your
                area or regional admin approves this transfer.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmitCityChange} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Request Transfer to New City / Area *
                </label>
                <input
                  type="text"
                  list="courier-world-cities"
                  required
                  value={requestedCity}
                  onChange={(e) => setRequestedCity(e.target.value)}
                  placeholder="Select or type target city (e.g. Bolu, Istanbul, Tunis)..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <datalist id="courier-world-cities">
                  {ALL_PRESET_WORLD_CITIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Reason for Area Transfer (sent to Admin) *
                </label>
                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={cityReason}
                  onChange={(e) => setCityReason(e.target.value)}
                  placeholder="e.g. Relocating to Bolu for the semester and available to deliver there..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={
                  submittingCityReq || !requestedCity.trim() || cityReason.trim().length < 5
                }
                className="w-full py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {submittingCityReq ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Submit Area Change Request for Approval
              </button>
            </form>
          )}
        </div>

        {/* Card 2: Live GPS Location & Vehicle Settings */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Navigation className="w-4 h-4 text-emerald-600" />
                  Courier GPS Position
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Share your live GPS position with customers tracking active deliveries or set exact
                  coordinates.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={savingGps}
                  onClick={handleCaptureBrowserGps}
                  className="px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 rounded-xl text-xs font-bold inline-flex items-center gap-1"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Detect GPS
                </button>
                <button
                  type="button"
                  onClick={onToggleLiveGps}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                    isTrackingGps
                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {isTrackingGps ? 'Stop Live Stream' : 'Start Live Stream'}
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveManualGps} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-5">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={latInput}
                  onChange={(e) => setLatInput(e.target.value)}
                  placeholder="41.2061"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div className="col-span-5">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={lngInput}
                  onChange={(e) => setLngInput(e.target.value)}
                  placeholder="32.6204"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div className="col-span-2">
                <button
                  type="submit"
                  disabled={savingGps}
                  className="w-full py-2 bg-gray-900 text-white rounded-xl text-xs font-bold hover:bg-gray-800 disabled:opacity-50"
                >
                  {savingGps ? '...' : 'Save'}
                </button>
              </div>
            </form>
          </div>

          <form
            onSubmit={handleSaveVehicle}
            className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Bike className="w-4 h-4 text-indigo-600" />
              Vehicle &amp; Plate Details
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Delivery Vehicle
                </label>
                <select
                  value={vehicleType}
                  onChange={(e) =>
                    setVehicleType(e.target.value as 'BICYCLE' | 'MOTORCYCLE' | 'CAR' | 'WALKING')
                  }
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
                >
                  {VEHICLE_OPTIONS.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  License Plate (Motorcycle / Car)
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value.toUpperCase())}
                  placeholder="e.g. 78 REP 01"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingVehicle}
                className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {savingVehicle && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Vehicle Info
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Card 3: Leave / Quit Courier Role (Requires Admin Approval — Cannot Unilaterally Quit) */}
      <div className="bg-white rounded-2xl border border-red-200 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <h3 className="text-sm font-bold text-red-700 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" />
            Quit Courier Role (Admin Approval Required)
          </h3>
          <p className="text-xs text-gray-600">
            Couriers cannot quit immediately on their own so active orders, cash collections, and
            payouts are cleanly closed. Submit a resignation request and your area administrator
            will approve it and return your account to a standard Customer account.
          </p>
          {pendingQuitRequest && (
            <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Resignation Pending Review:</strong> &ldquo;{pendingQuitRequest.reason}
                &rdquo;
              </span>
              <button
                type="button"
                disabled={withdrawingId === pendingQuitRequest.id}
                onClick={() => void handleWithdrawRequest(pendingQuitRequest.id)}
                className="px-2.5 py-1 bg-white border border-amber-300 text-amber-800 rounded-lg text-[11px] font-semibold hover:bg-amber-100 inline-flex items-center gap-1"
              >
                <Undo2 className="w-3 h-3" /> Cancel Quit Request
              </button>
            </div>
          )}
        </div>

        {!pendingQuitRequest && (
          <button
            type="button"
            disabled={activeDeliveryCount > 0}
            onClick={() => {
              setQuitReason('');
              setQuitModalOpen(true);
            }}
            className="px-4 py-2.5 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            {activeDeliveryCount > 0
              ? `Finish ${activeDeliveryCount} Active Order(s) First`
              : 'Request to Quit Courier Role'}
          </button>
        )}
      </div>

      {/* Card 4: Request History */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-900">
            My Area Transfer &amp; Resignation Requests ({requests.length})
          </h3>
        </div>
        {loadingRequests ? (
          <div className="p-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
          </div>
        ) : requests.length === 0 ? (
          <p className="p-8 text-center text-xs text-gray-500">
            You haven&apos;t submitted any city change or resignation requests yet.
          </p>
        ) : (
          <div className="divide-y divide-gray-100">
            {requests.map((r) => (
              <div
                key={r.id}
                className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-gray-900 inline-flex items-center gap-1">
                      {r.type === 'CITY_CHANGE' ? (
                        <>
                          Area Change: {r.currentCity || 'Unset'}{' '}
                          <ArrowRight className="w-3.5 h-3.5 text-blue-600" /> {r.requestedCity}
                        </>
                      ) : (
                        'Quit / Leave Courier Role'
                      )}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                        STATUS_STYLE[r.status] || 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <p className="text-gray-600">Reason: {r.reason}</p>
                  {r.reviewNote && (
                    <p className="text-gray-700 font-medium">
                      Admin Note ({r.reviewedByAdmin?.name || 'Admin'}): {r.reviewNote}
                    </p>
                  )}
                  <p className="text-[11px] text-gray-400">
                    Submitted {new Date(r.createdAt).toLocaleString()}
                    {r.reviewedAt ? ` · Reviewed ${new Date(r.reviewedAt).toLocaleString()}` : ''}
                  </p>
                </div>
                {r.status === 'PENDING' && (
                  <button
                    type="button"
                    disabled={withdrawingId === r.id}
                    onClick={() => void handleWithdrawRequest(r.id)}
                    className="px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Withdraw
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quit / Resign Confirmation Modal */}
      {quitModalOpen && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !submittingQuit && setQuitModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-red-100 text-red-700 rounded-xl">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Request to Quit Courier</h3>
                  <p className="text-xs text-gray-500">Requires local admin review &amp; approval</p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingQuit}
                onClick={() => setQuitModalOpen(false)}
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleSubmitQuitRequest}>
              <div className="p-5 space-y-3 text-xs">
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                  Once your local admin approves your resignation, your account will cleanly revert
                  to a normal <strong>Customer</strong> account (not suspended — you can re-apply
                  later anytime).
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Why are you leaving the courier role? *
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={quitReason}
                    onChange={(e) => setQuitReason(e.target.value)}
                    placeholder="Explain briefly why you want to step down from delivering..."
                    className="w-full p-3 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-red-500 outline-none resize-none"
                  />
                </div>
              </div>
              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submittingQuit}
                  onClick={() => setQuitModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingQuit || quitReason.trim().length < 5}
                  className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {submittingQuit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  Submit Quit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
