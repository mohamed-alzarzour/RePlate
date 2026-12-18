// API Route: POST /api/auth/phone/verify-otp
// Verifies the 6-digit phone OTP against the stored SHA-256 hash and marks user.phoneVerified = true.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import { hashToken } from '@/lib/security';
import { normalizePhoneNumber } from '@/lib/sms';

const verifyOtpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Verification code must be 6 digits'),
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(req, session.user.id);
    const rl = await checkRateLimit({
      key: `auth:phone-otp-verify:${session.user.id}:${ip}`,
      limit: 10,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many verification attempts. Please request a new code in a few minutes.' },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Please enter a valid 6-digit code.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, phone: true, phoneVerified: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Account not found or inactive' }, { status: 404 });
    }

    if (!user.phone) {
      return NextResponse.json(
        { error: 'No phone number is associated with your account. Request a code first.' },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizePhoneNumber(user.phone);
    const identifier = `verify_phone:${user.id}`;
    const expectedHash = hashToken(`${user.id}:${normalizedPhone}:${parsed.data.code}`);

    const record = await prisma.verificationToken.findFirst({
      where: {
        identifier,
        token: expectedHash,
      },
    });

    if (!record) {
      return NextResponse.json(
        { error: 'Invalid verification code. Please check the code and try again.' },
        { status: 400 }
      );
    }

    if (record.expires < new Date()) {
      await prisma.verificationToken.deleteMany({ where: { identifier } });
      return NextResponse.json(
        { error: 'Verification code has expired. Please request a new code.' },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { phoneVerified: true },
      }),
      prisma.verificationToken.deleteMany({ where: { identifier } }),
    ]);

    return NextResponse.json({
      success: true,
      phoneVerified: true,
      phone: normalizedPhone,
      message: 'Your phone number has been verified successfully.',
    });
  } catch (error) {
    console.error('[Phone Verify OTP] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to verify phone number' }, { status: 500 });
  }
}
