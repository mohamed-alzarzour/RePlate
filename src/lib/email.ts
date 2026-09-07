// Email Service - Centralized email sending using Resend
// https://resend.com/docs/send-with-nextjs

import 'server-only';
import { Resend } from 'resend';
import { ReactElement } from 'react';

// Initialize Resend client
const resend = new Resend(process.env.RESEND_API_KEY);

// From address - use your verified domain
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'RePlate <noreply@replate.com>';

// =============================================================================
// TYPES
// =============================================================================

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

// =============================================================================
// MAIN SEND EMAIL FUNCTION
// =============================================================================

/**
 * Send an email using a React Email template
 * @param options Email options including recipient, subject, and template
 * @returns Result with success status and email ID or error
 */
export async function sendEmail(options: SendEmailOptions): Promise<SendEmailResult> {
  const { to, subject, template, replyTo, cc, bcc } = options;

  // Check if Resend is configured
  if (!process.env.RESEND_API_KEY) {
    console.warn('[Email] RESEND_API_KEY not configured. Email not sent.');
    return { success: false, error: 'Email service not configured' };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject,
      react: template,
      replyTo,
      cc: cc ? (Array.isArray(cc) ? cc : [cc]) : undefined,
      bcc: bcc ? (Array.isArray(bcc) ? bcc : [bcc]) : undefined,
    });

    if (error) {
      console.error('[Email] Failed to send:', error);
      return { success: false, error: error.message };
    }

    console.log(`[Email] Sent successfully to ${to}. ID: ${data?.id}`);
    return { success: true, id: data?.id };

  } catch (error) {
    console.error('[Email] Error sending email:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send email',
    };
  }
}

// =============================================================================
// CONVENIENCE FUNCTIONS FOR SPECIFIC EMAIL TYPES
// =============================================================================

import { OrderConfirmationEmail } from '@/emails/OrderConfirmation';
import { WelcomeEmail } from '@/emails/Welcome';

/**
 * Send order confirmation email
 */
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
    total: number;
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

/**
 * Send welcome email to new users
 */
export async function sendWelcomeEmail(
  to: string,
  userName: string
): Promise<SendEmailResult> {
  return sendEmail({
    to,
    subject: 'Welcome to RePlate! 🍽️',
    template: WelcomeEmail({
      userName,
      email: to,
    }),
  });
}

/**
 * Send password reset email
 */
import { ResetPasswordEmail } from '@/emails/ResetPassword';

export async function sendPasswordResetEmail(
  to: string,
  token: string
): Promise<SendEmailResult> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const resetLink = `${baseUrl}/reset-password?token=${token}`;

  return sendEmail({
    to,
    subject: 'Reset your RePlate password',
    template: ResetPasswordEmail({
      email: to,
      resetLink,
    }),
  });
}

// =============================================================================
// BATCH SENDING (for notifications to multiple users)
// =============================================================================

/**
 * Send emails to multiple recipients in batch
 */
export async function sendBatchEmails(
  emails: SendEmailOptions[]
): Promise<SendEmailResult[]> {
  const results = await Promise.allSettled(
    emails.map(email => sendEmail(email))
  );

  return results.map(result => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return {
      success: false,
      error: result.reason?.message || 'Failed to send email',
    };
  });
}
