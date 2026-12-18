import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  normalizePhoneNumber,
  isValidPhoneNumber,
  isSmsProviderConfigured,
  sendPhoneOtpSms,
} from '@/lib/sms';

describe('SMS OTP service', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    delete process.env.TWILIO_FROM_NUMBER;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('normalizes phone numbers by stripping spaces, hyphens, and parentheses', () => {
    expect(normalizePhoneNumber(' +90 (532) 123-45 67 ')).toBe('+905321234567');
    expect(normalizePhoneNumber('0532 123 4567')).toBe('05321234567');
  });

  it('validates Turkish and international E.164 phone formats', () => {
    expect(isValidPhoneNumber('+90 532 123 4567')).toBe(true);
    expect(isValidPhoneNumber('05321234567')).toBe(true);
    expect(isValidPhoneNumber('+14155552671')).toBe(true);
    expect(isValidPhoneNumber('12345')).toBe(false);
    expect(isValidPhoneNumber('not-a-phone')).toBe(false);
  });

  it('uses Demo SMS Mode when Twilio env vars are not set', async () => {
    expect(isSmsProviderConfigured()).toBe(false);
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const res = await sendPhoneOtpSms('+90 532 123 4567', '482910');
    expect(res).toEqual({
      success: true,
      provider: 'demo',
      demoMode: true,
      demoCode: '482910',
    });
    expect(infoSpy).toHaveBeenCalledOnce();
  });

  it('detects Twilio configuration when all three env vars are present', () => {
    process.env.TWILIO_ACCOUNT_SID = 'AC123';
    process.env.TWILIO_AUTH_TOKEN = 'secret';
    process.env.TWILIO_FROM_NUMBER = '+15005550006';
    expect(isSmsProviderConfigured()).toBe(true);
  });
});
