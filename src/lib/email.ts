// Email Service - Centralized email sending using Resend (lazy-initialized)
import 'server-only';
import { Resend } from 'resend';
import type { ReactElement } from 'react';
import { OrderConfirmationEmail } from '@/emails/OrderConfirmation';
import { WelcomeEmail } from '@/emails/Welcome';
import { ResetPasswordEmail } from '@/emails/ResetPassword';

let resendClient: Resend | null = null;
let cachedKey: string | undefined;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!resendClient || cachedKey !== apiKey) {
    resendClient = new Resend(apiKey);
    cachedKey = apiKey;
  }
  return resendClient;
}

function getFromEmail(): string {
  return process.env.RESEND_FROM_EMAIL || 'RePlate <onboarding@resend.dev>';
}

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  template: ReactElement;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  error?: string;
}

export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const { to, subject, template, replyTo, cc, bcc } = options;

  const client = getResendClient();
  if (!client) {
    console.warn('[Email] RESEND_API_KEY not configured. Email not sent.');
    return { success: false, error: 'Email service not configured' };
  }

  try {
    const { data, error } = await client.emails.send({
      from: getFromEmail(),
      to: Array.isArray(to) ? to : [to],
      subject,
      react: template,
      replyTo,
      cc: cc ? (Array.isArray(cc) ? cc : [cc]) : undefined,
      bcc: bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : undefined,
    });

    if (error) {
      console.error('[Email] Failed to send:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (error) {
    console.error(
      '[Email] Error sending email:',
      error instanceof Error ? error.message : 'Unknown error'
    );
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send email',
    };
  }
}

export async function sendOrderConfirmationEmail(
  to: string,
  orderData: {
    customerName: string;
    orderNumber: string;
    orderId: string;
    restaurantName: string;
    items: { name: string; quantity: number; price: number }[];
    subtotal: number;
    deliveryFee: number;
    serviceFee?: number;
    tax?: number;
    tip?: number;
    discount?: number;
    total: number;
    currency?: string;
    handoffPin?: string | null;
    deliveryAddress: string;
    estimatedDelivery?: string;
  }
): Promise<SendEmailResult> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const trackingUrl = `${baseUrl}/tracking/${orderData.orderId}`;

  return sendEmail({
    to,
    subject: `Order Confirmed! ${orderData.orderNumber}`,
    template: OrderConfirmationEmail({
      ...orderData,
      estimatedDelivery: orderData.estimatedDelivery || '30-45 min',
      trackingUrl,
    }),
  });
}

export async function sendWelcomeEmail(
  to: string,
  userName: string,
  verificationToken?: string
): Promise<SendEmailResult> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const verificationUrl = verificationToken
    ? `${baseUrl}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`
    : undefined;

  return sendEmail({
    to,
    subject: verificationToken ? 'Welcome to RePlate — Verify Your Email' : 'Welcome to RePlate!',
    template: WelcomeEmail({
      userName,
      email: to,
      appUrl: baseUrl,
      verificationUrl,
    }),
  });
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<SendEmailResult> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const resetLink = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;

  return sendEmail({
    to,
    subject: 'Reset your RePlate password',
    template: ResetPasswordEmail({
      email: to,
      resetLink,
    }),
  });
}

export async function sendBatchEmails(emails: SendEmailOptions[]): Promise<SendEmailResult[]> {
  const results = await Promise.allSettled(emails.map((email) => sendEmail(email)));

  return results.map((result) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return {
      success: false,
      error: result.reason?.message || 'Failed to send email',
    };
  });
}
