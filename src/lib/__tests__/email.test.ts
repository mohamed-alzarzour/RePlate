import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';

describe('email service lazy initialization', () => {
  const originalKey = process.env.RESEND_API_KEY;

  beforeEach(() => {
    vi.resetModules();
    delete process.env.RESEND_API_KEY;
  });

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.RESEND_API_KEY = originalKey;
    } else {
      delete process.env.RESEND_API_KEY;
    }
  });

  it('does not throw at module import time when RESEND_API_KEY is missing', async () => {
    const emailModule = await import('@/lib/email');
    const result = await emailModule.sendEmail({
      to: 'test@example.com',
      subject: 'Hello',
      template: React.createElement('div', null, 'Test'),
    });

    expect(result).toEqual({
      success: false,
      error: 'Email service not configured',
    });
  });
});
