// SMS Service - Pluggable OTP delivery (Twilio in production, transparent Demo Mode when unconfigured)
import 'server-only';

export interface SendOtpResult {
  success: boolean;
  provider: 'twilio' | 'demo';
  demoMode: boolean;
  demoCode?: string;
  messageId?: string;
  error?: string;
}

const PHONE_REGEX = /^(\+?90|0)?5[0-9]{9}$|^\+?[1-9]\d{9,14}$/;

export function normalizePhoneNumber(raw: string): string {
  return raw.trim().replace(/[\s\-()]/g, '');
}

export function isValidPhoneNumber(raw: string): boolean {
  const normalized = normalizePhoneNumber(raw);
  return PHONE_REGEX.test(normalized);
}

export function isSmsProviderConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER
  );
}

export async function sendPhoneOtpSms(phone: string, code: string): Promise<SendOtpResult> {
  const normalized = normalizePhoneNumber(phone);
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;

  if (!sid || !authToken || !fromNumber) {
    console.info(`[SMS Demo] Phone OTP for ${normalized}: ${code}`);
    return {
      success: true,
      provider: 'demo',
      demoMode: true,
      demoCode: code,
    };
  }

  try {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`;
    const body = new URLSearchParams({
      To: normalized,
      From: fromNumber,
      Body: `Your RePlate verification code is ${code}. It expires in 10 minutes.`,
    });

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = (await response.json().catch(() => ({}))) as { sid?: string; message?: string };

    if (!response.ok) {
      console.error('[SMS Twilio] Failed to send OTP:', data.message || response.statusText);
      return {
        success: false,
        provider: 'twilio',
        demoMode: false,
        error: data.message || 'Failed to send verification SMS',
      };
    }

    return {
      success: true,
      provider: 'twilio',
      demoMode: false,
      messageId: data.sid,
    };
  } catch (error) {
    console.error('[SMS Twilio] Error:', error instanceof Error ? error.message : 'Unknown error');
    return {
      success: false,
      provider: 'twilio',
      demoMode: false,
      error: 'SMS service temporarily unavailable',
    };
  }
}
