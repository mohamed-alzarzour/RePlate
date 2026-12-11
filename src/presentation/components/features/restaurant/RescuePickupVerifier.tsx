// Partner Nightly Rescue Pickup PIN Verifier Component (with Audited Manual Counter Override)
'use client';

import { useState, useEffect, useCallback } from 'react';
import { QrCode, CheckCircle2, AlertCircle, Loader2, Leaf, Clock, ShieldCheck } from 'lucide-react';
import { formatMoney } from '@/lib/currency';

interface RescueClaimSummary {
  id: string;
  pinMasked?: string;
  status: string;
  quantity: number;
  totalPrice: number;
  currency?: string;
  deliveryType?: 'DELIVERY' | 'PICKUP';
  orderNumber?: string | null;
  itemName: string;
  customerName: string;
  customerPhone: string | null;
  orderId: string | null;
  pickedUpAt: string | null;
  createdAt: string;
}

interface RescuePickupVerifierProps {
  restaurantId?: string;
}

export function RescuePickupVerifier({ restaurantId }: RescuePickupVerifierProps) {
  const [pinInput, setPinInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [showManualOverride, setShowManualOverride] = useState(false);
  const [overrideOrderNumber, setOverrideOrderNumber] = useState('');
  const [overridePhoneLast4, setOverridePhoneLast4] = useState('');
  const [overrideReason, setOverrideReason] = useState('Customer phone battery died at counter');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [claims, setClaims] = useState<RescueClaimSummary[]>([]);
  const [isLoadingClaims, setIsLoadingClaims] = useState(true);

  const loadClaims = useCallback(async () => {
    try {
      const url = restaurantId
        ? `/api/restaurant/rescue/verify-pickup?restaurantId=${encodeURIComponent(restaurantId)}`
        : '/api/restaurant/rescue/verify-pickup';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.claims)) {
          setClaims(data.claims);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingClaims(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    let active = true;
    const url = restaurantId
      ? `/api/restaurant/rescue/verify-pickup?restaurantId=${encodeURIComponent(restaurantId)}`
      : '/api/restaurant/rescue/verify-pickup';
    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && Array.isArray(data.claims)) {
          setClaims(data.claims);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingClaims(false);
      });

    return () => {
      active = false;
    };
  }, [restaurantId]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) return;

    setIsVerifying(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/restaurant/rescue/verify-pickup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupCode: pinInput.trim(),
          ...(restaurantId ? { restaurantId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Could not verify pickup PIN.' });
        return;
      }

      setFeedback({
        type: 'success',
        message: `${data.message} (${data.claim.customerName} · ${data.claim.pickupCode})`,
      });
      setPinInput('');
      await loadClaims();
    } catch {
      setFeedback({ type: 'error', message: 'Network error while verifying PIN.' });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManualOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/restaurant/rescue/verify-pickup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(restaurantId ? { restaurantId } : {}),
          manualOverride: {
            orderNumber: overrideOrderNumber.trim(),
            phoneLast4: overridePhoneLast4.trim(),
            reason: overrideReason.trim(),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Manual override failed.' });
        return;
      }
      setFeedback({ type: 'success', message: data.message });
      setOverrideOrderNumber('');
      setOverridePhoneLast4('');
      setShowManualOverride(false);
      await loadClaims();
    } catch {
      setFeedback({ type: 'error', message: 'Network error while completing manual override.' });
    } finally {
      setIsVerifying(false);
    }
  };

  const pendingClaims = claims.filter((c) => c.status === 'CONFIRMED');
  const pickedUpCount = claims.filter((c) => c.status === 'PICKED_UP').length;

  return (
    <div className="bg-gradient-to-r from-orange-50 via-amber-50 to-green-50 border border-orange-200 rounded-2xl p-5 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-orange-500 text-white rounded-xl shadow-sm flex-shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-gray-900 flex flex-wrap items-center gap-2">
              Nightly Rescue Pickup Verification
              <span className="text-xs font-semibold px-2.5 py-0.5 bg-orange-100 text-orange-700 rounded-full whitespace-nowrap">
                {pendingClaims.length} Pending · {pickedUpCount} Picked Up
              </span>
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">
              Enter the customer&apos;s 6-digit PIN (e.g. <code className="font-mono">RP-482910</code> or{' '}
              <code className="font-mono">482910</code>) to hand off their rescued meal.
            </p>
            <button
              type="button"
              onClick={() => setShowManualOverride((v) => !v)}
              className="mt-1 text-[11px] font-semibold text-orange-700 hover:text-orange-900 underline inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3 h-3" />
              {showManualOverride
                ? 'Hide manual counter override'
                : 'Customer phone dead? Manual counter override'}
            </button>
          </div>
        </div>

        <form onSubmit={handleVerify} className="flex gap-2 w-full lg:w-auto">
          <input
            type="text"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.toUpperCase())}
            placeholder="RP-482910"
            maxLength={12}
            className="flex-1 lg:w-44 px-3.5 py-2.5 bg-white border border-orange-200 rounded-xl font-mono text-sm font-bold tracking-wider focus:ring-2 focus:ring-orange-500 focus:border-transparent"
          />
          <button
            type="submit"
            disabled={isVerifying || !pinInput.trim()}
            className="px-5 py-2.5 bg-orange-600 text-white rounded-xl text-sm font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50 flex items-center gap-2 whitespace-nowrap"
          >
            {isVerifying ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            Verify PIN
          </button>
        </form>
      </div>

      {showManualOverride && (
        <form
          onSubmit={handleManualOverride}
          className="mt-4 p-4 bg-white/90 border border-orange-200 rounded-xl grid sm:grid-cols-4 gap-2.5 items-end"
        >
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Order Number</label>
            <input
              type="text"
              required
              value={overrideOrderNumber}
              onChange={(e) => setOverrideOrderNumber(e.target.value)}
              placeholder="RP-..."
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Customer Phone Last 4
            </label>
            <input
              type="text"
              required
              maxLength={4}
              pattern="\d{4}"
              value={overridePhoneLast4}
              onChange={(e) => setOverridePhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="1234"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Override Reason</label>
            <input
              type="text"
              required
              minLength={5}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={isVerifying}
            className="px-4 py-2 bg-gray-900 text-white rounded-lg text-xs font-bold hover:bg-gray-800 disabled:opacity-50"
          >
            Confirm Manual Handoff
          </button>
        </form>
      )}

      {feedback && (
        <div
          className={`mt-4 p-3 rounded-xl text-sm font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-green-100 text-green-800 border border-green-200'
              : 'bg-red-100 text-red-700 border border-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {!isLoadingClaims && pendingClaims.length > 0 && (
        <div className="mt-4 pt-3 border-t border-orange-200/70">
          <p className="text-xs font-semibold text-orange-800 mb-2 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Awaiting Counter Pickup (Last 24h)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {pendingClaims.slice(0, 6).map((claim) => (
              <div
                key={claim.id}
                className="bg-white/90 border border-orange-100 rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-gray-900 truncate">
                    {claim.quantity}x {claim.itemName}
                  </p>
                  <p className="text-gray-500 truncate">
                    {claim.customerName}
                    {claim.orderNumber ? ` · #${claim.orderNumber.slice(0, 10)}` : ''}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-50 text-green-700 font-semibold rounded-lg flex-shrink-0">
                  <Leaf className="w-3 h-3" />
                  {formatMoney(claim.totalPrice, claim.currency || 'TRY')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
