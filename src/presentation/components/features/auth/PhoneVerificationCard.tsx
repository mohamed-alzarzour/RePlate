'use client';

import { useState } from 'react';
import { Phone, ShieldCheck, Loader2, AlertTriangle, CheckCircle2, Sparkles } from 'lucide-react';

interface PhoneVerificationCardProps {
  phone?: string | null;
  phoneVerified: boolean;
  onVerified: (verifiedPhone: string) => void;
  title?: string;
  description?: string;
  compact?: boolean;
}

export function PhoneVerificationCard({
  phone,
  phoneVerified,
  onVerified,
  title = 'Verify your phone number',
  description = 'Phone verification is required before placing orders so restaurants and couriers can reach you.',
  compact = false,
}: PhoneVerificationCardProps) {
  const [phoneInput, setPhoneInput] = useState(phone || '');
  const [codeInput, setCodeInput] = useState('');
  const [step, setStep] = useState<'idle' | 'sent'>('idle');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [demoCode, setDemoCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (phoneVerified) {
    return null;
  }

  const handleSendOtp = async () => {
    setSending(true);
    setFeedback(null);
    setDemoCode(null);
    try {
      const res = await fetch('/api/auth/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneInput.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to send verification code.' });
        return;
      }

      if (data.alreadyVerified) {
        onVerified(data.phone || phoneInput.trim());
        return;
      }

      if (data.phone) {
        setPhoneInput(data.phone);
      }
      if (data.demoMode && data.demoCode) {
        setDemoCode(data.demoCode);
      }
      setStep('sent');
      setFeedback({
        type: 'success',
        text: data.message || 'Verification code sent.',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Network error while sending verification code.' });
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleaned = codeInput.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setFeedback({ type: 'error', text: 'Please enter the 6-digit verification code.' });
      return;
    }
    setVerifying(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/auth/phone/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Invalid verification code.' });
        return;
      }
      setFeedback({ type: 'success', text: 'Phone number verified!' });
      onVerified(data.phone || phoneInput.trim());
    } catch {
      setFeedback({ type: 'error', text: 'Network error while verifying code.' });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div
      className={`${
        compact ? 'p-3.5 rounded-xl' : 'p-4 rounded-2xl'
      } bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60`}
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 shrink-0">
          <Phone className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">{title}</p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-200/70 dark:bg-amber-900/70 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-3 h-3" />
              Required for Orders
            </span>
          </div>
          <p className="text-xs text-amber-800 dark:text-amber-200/85 mt-0.5">{description}</p>

          {/* Phone input + Send OTP button */}
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+90 5XX XXX XX XX"
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <button
              type="button"
              onClick={handleSendOtp}
              disabled={sending || !phoneInput.trim()}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              {sending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {step === 'sent' ? 'Resend Code' : 'Send Code'}
            </button>
          </div>

          {/* Demo SMS Mode code display */}
          {demoCode && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  <strong>Demo SMS Mode:</strong> Your verification code is{' '}
                  <code className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900 font-mono text-sm font-bold tracking-widest text-emerald-950 dark:text-emerald-100">
                    {demoCode}
                  </code>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCodeInput(demoCode)}
                className="text-xs font-bold text-emerald-700 dark:text-emerald-300 underline hover:text-emerald-900 dark:hover:text-emerald-100"
              >
                Auto-fill
              </button>
            </div>
          )}

          {/* OTP Verification Input */}
          {step === 'sent' && (
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
                className="flex-1 px-3 py-2 text-sm font-mono tracking-widest rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-gray-900 dark:text-slate-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              <button
                type="button"
                onClick={handleVerifyOtp}
                disabled={verifying || codeInput.length !== 6}
                className="px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                {verifying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5" />
                )}
                Verify Phone
              </button>
            </div>
          )}

          {feedback && (
            <p
              className={`mt-2 text-xs font-medium flex items-center gap-1.5 ${
                feedback.type === 'success'
                  ? 'text-green-700 dark:text-green-300'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              {feedback.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
