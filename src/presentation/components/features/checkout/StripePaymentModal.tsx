// Real Stripe Elements Embedded Card Payment Modal
'use client';

import { useState, useMemo } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, X, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { formatMoney } from '@/lib/currency';

const stripePromiseCache = new Map<string, Promise<Stripe | null>>();

function getStripePromise(publishableKey: string): Promise<Stripe | null> {
  let cached = stripePromiseCache.get(publishableKey);
  if (!cached) {
    cached = loadStripe(publishableKey);
    stripePromiseCache.set(publishableKey, cached);
  }
  return cached;
}

interface InnerPaymentFormProps {
  totalAmount: number;
  currency?: string;
  orderNumbers: string[];
  returnUrl: string;
  onSuccess: () => void;
  onCancelOrder: () => Promise<void>;
}

function StripePaymentForm({
  totalAmount,
  currency = 'TRY',
  orderNumbers,
  returnUrl,
  onSuccess,
  onCancelOrder,
}: InnerPaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: returnUrl,
        },
        redirect: 'if_required',
      });

      if (error) {
        setErrorMessage(error.message || 'Your card could not be processed. Please try again.');
        return;
      }

      if (
        paymentIntent &&
        (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')
      ) {
        onSuccess();
      } else {
        setErrorMessage('Payment requires additional confirmation. Please try again.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected payment error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      await onCancelOrder();
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="bg-green-50 border border-green-100 rounded-xl p-3.5 flex items-center justify-between">
        <div>
          <p className="text-xs text-green-700 font-medium">
            {orderNumbers.length > 1
              ? `${orderNumbers.length} Orders`
              : `Order #${orderNumbers[0] || ''}`}
          </p>
          <p className="text-xs text-gray-500">Secured by Stripe PCI-DSS Level 1</p>
        </div>
        <p className="text-xl font-extrabold text-green-700">
          {formatMoney(totalAmount, currency)}
        </p>
      </div>

      <PaymentElement options={{ layout: 'tabs' }} />

      {errorMessage && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="flex flex-col gap-2.5 pt-1">
        <button
          type="submit"
          disabled={!stripe || !elements || isSubmitting || isCancelling}
          className="w-full py-3.5 px-5 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              Confirming Payment...
            </>
          ) : (
            <>
              <Lock className="w-4 h-4" />
              Pay {formatMoney(totalAmount, currency)}
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isSubmitting || isCancelling}
          onClick={handleCancel}
          className="w-full py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-xl transition-colors disabled:opacity-50"
        >
          {isCancelling ? 'Cancelling & releasing items...' : 'Cancel and return to basket'}
        </button>
      </div>

      <p className="text-[11px] text-gray-400 text-center flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
        Card details never touch RePlate servers — encrypted end-to-end by Stripe.
      </p>
    </form>
  );
}

interface StripePaymentModalProps {
  isOpen: boolean;
  publishableKey: string;
  clientSecret: string;
  totalAmount: number;
  currency?: string;
  orderNumbers: string[];
  onSuccess: () => void;
  onCancelOrder: () => Promise<void>;
}

export function StripePaymentModal({
  isOpen,
  publishableKey,
  clientSecret,
  totalAmount,
  currency = 'TRY',
  orderNumbers,
  onSuccess,
  onCancelOrder,
}: StripePaymentModalProps) {
  const stripePromise = useMemo(() => getStripePromise(publishableKey), [publishableKey]);
  const returnUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/cart?payment_complete=true`
      : '/cart?payment_complete=true';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-green-600" />
                <h2 className="text-lg font-bold text-gray-900">Complete Card Payment</h2>
              </div>
              <button
                type="button"
                aria-label="Cancel card payment"
                onClick={onCancelOrder}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div className="p-5">
              <Elements
                stripe={stripePromise}
                options={{
                  clientSecret,
                  appearance: {
                    theme: 'stripe',
                    variables: {
                      colorPrimary: '#16a34a',
                      borderRadius: '12px',
                    },
                  },
                }}
              >
                <StripePaymentForm
                  totalAmount={totalAmount}
                  currency={currency}
                  orderNumbers={orderNumbers}
                  returnUrl={returnUrl}
                  onSuccess={onSuccess}
                  onCancelOrder={onCancelOrder}
                />
              </Elements>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
