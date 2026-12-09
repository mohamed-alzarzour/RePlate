// Partner Nightly Rescue Pickup PIN Verifier Component
'use client';

import { useState, useEffect, useCallback } from 'react';
import { QrCode, CheckCircle2, AlertCircle, Loader2, Leaf, Clock } from 'lucide-react';

interface RescueClaimSummary {
  id: string;
  pickupCode: string;
  status: string;
  quantity: number;
  totalPrice: number;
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
        body: JSON.stringify({ pickupCode: pinInput.trim() }),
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

  const pendingClaims = claims.filter((c) => c.status === 'CONFIRMED' || c.status === 'PENDING');
  const pickedUpCount = claims.filter((c) => c.status === 'PICKED_UP').length;

  return (
    <div className="bg-gradient-to-r from-orange-50 via-amber-50 to-green-50 border border-orange-200 rounded-2xl p-5 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-orange-500 text-white rounded-xl shadow-sm flex-shrink-0">
            <QrCode className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-gray-900 flex items-center gap-2">
              Nightly Rescue Pickup Verification
              <span className="text-xs font-semibold px-2 py-0.5 bg-orange-100 text-orange-700 rounded-full">
                {pendingClaims.length} Pending · {pickedUpCount} Picked Up
              </span>
            </h3>
            <p className="text-xs text-gray-600 mt-0.5">
              Enter the customer&apos;s 6-digit PIN (e.g. <code className="font-mono">RP-482910</code> or{' '}
              <code className="font-mono">482910</code>) to hand off their rescued meal.
            </p>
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
                  <p className="text-gray-500 truncate">{claim.customerName}</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-50 text-green-700 font-semibold rounded-lg flex-shrink-0">
                  <Leaf className="w-3 h-3" />
                  ₺{claim.totalPrice.toFixed(0)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
