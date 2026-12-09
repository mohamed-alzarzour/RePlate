// Public payment capabilities endpoint (exposes ONLY publishable key, never secret keys)
import { NextResponse } from 'next/server';
import { paymentService } from '@/lib/payment';

export async function GET() {
  const stripeEnabled = paymentService.isPublishableConfigured();
  return NextResponse.json({
    stripeEnabled,
    publishableKey: stripeEnabled ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || null : null,
    supportedMethods: stripeEnabled ? ['CREDIT_CARD', 'CASH'] : ['CASH'],
  });
}
