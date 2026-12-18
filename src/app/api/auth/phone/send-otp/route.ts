// API Route: POST /api/auth/phone/send-otp
// Generates a 6-digit phone verification OTP, persists its SHA-256 hash, and delivers via Twilio or Demo Mode.
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import { hashToken } from '@/lib/security';
import { isValidPhoneNumber, normalizePhoneNumber, sendPhoneOtpSms } from '@/lib/sms';

const OTP_TTL_SECONDS = 10 * 60; // 10 minutes

const sendOtpSchema = z.object({
  phone: z.string().trim().max(30).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(req, session.user.id);
    const rl = await checkRateLimit({
      key: `auth:phone-otp-send:${session.user.id}:${ip}`,
      limit: 5,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many OTP requests. Please wait a few minutes before trying again.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid phone number payload' }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, phone: true, phoneVerified: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Account not found or inactive' }, { status: 404 });
    }

    const requestedPhone = parsed.data.phone ? normalizePhoneNumber(parsed.data.phone) : null;
    const targetPhone = requestedPhone || (user.phone ? normalizePhoneNumber(user.phone) : null);

    if (!targetPhone || !isValidPhoneNumber(targetPhone)) {
      return NextResponse.json(
        { error: 'Please enter a valid phone number (e.g. +90 5XX XXX XX XX).' },
        { status: 400 }
      );
    }

    // If the user supplied a new phone number, save it and reset verification until confirmed
    const existingNormalized = user.phone ? normalizePhoneNumber(user.phone) : null;
    if (requestedPhone && requestedPhone !== existingNormalized) {
      await prisma.user.update({
        where: { id: user.id },
        data: { phone: requestedPhone, phoneVerified: false },
      });
    } else if (user.phoneVerified && (!requestedPhone || requestedPhone === existingNormalized)) {
      return NextResponse.json({
        success: true,
        alreadyVerified: true,
        phone: targetPhone,
        message: 'Your phone number is already verified.',
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const identifier = `verify_phone:${user.id}`;
    const hashedOtp = hashToken(`${user.id}:${targetPhone}:${otpCode}`);
    const expires = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

    await prisma.$transaction([
      prisma.verificationToken.deleteMany({ where: { identifier } }),
      prisma.verificationToken.create({
        data: {
          identifier,
          token: hashedOtp,
          expires,
        },
      }),
    ]);

    const smsResult = await sendPhoneOtpSms(targetPhone, otpCode);
    if (!smsResult.success) {
      return NextResponse.json(
        { error: smsResult.error || 'Failed to send verification code.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      phone: targetPhone,
      demoMode: smsResult.demoMode,
      ...(smsResult.demoMode ? { demoCode: smsResult.demoCode } : {}),
      expiresInSeconds: OTP_TTL_SECONDS,
      message: smsResult.demoMode
        ? 'Demo SMS Mode active: use the 6-digit code displayed below to verify your phone.'
        : 'A 6-digit verification code has been sent to your phone via SMS.',
    });
  } catch (error) {
    console.error('[Phone Send OTP] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to send verification code' }, { status: 500 });
  }
}
