// API Route: GET / POST /api/auth/verify-email - Verify user email token
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { hashToken } from '@/lib/security';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';

const verifySchema = z.object({
  token: z.string().min(16, 'Invalid verification token'),
});

async function consumeVerificationToken(rawToken: string) {
  const hashed = hashToken(rawToken);
  const record = await prisma.verificationToken.findUnique({
    where: { token: hashed },
  });

  if (!record || !record.identifier.startsWith('verify_email:')) {
    return { ok: false as const, error: 'Invalid or expired verification link', status: 400 };
  }

  if (new Date() > record.expires) {
    await prisma.verificationToken.delete({ where: { token: hashed } }).catch(() => undefined);
    return { ok: false as const, error: 'Verification link has expired', status: 400 };
  }

  const email = record.identifier.slice('verify_email:'.length);

  await prisma.$transaction(async (tx) => {
    const deleted = await tx.verificationToken.deleteMany({ where: { token: hashed } });
    if (deleted.count === 0) {
      throw new Error('TOKEN_USED');
    }
    await tx.user.update({
      where: { email },
      data: { emailVerified: true },
    });
  });

  return { ok: true as const };
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;

  if (!token) {
    return NextResponse.redirect(new URL('/profile?verified=invalid', appUrl));
  }

  try {
    const result = await consumeVerificationToken(token);
    if (!result.ok) {
      return NextResponse.redirect(new URL('/profile?verified=expired', appUrl));
    }
    return NextResponse.redirect(new URL('/profile?verified=success', appUrl));
  } catch {
    return NextResponse.redirect(new URL('/profile?verified=error', appUrl));
  }
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIdentifier(request);
    const rl = await checkRateLimit({ key: `auth:verify:${ip}`, limit: 15, windowMs: 15 * 60_000 });
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid verification token' }, { status: 400 });
    }

    const result = await consumeVerificationToken(parsed.data.token);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ success: true, message: 'Email verified successfully' });
  } catch (error) {
    console.error('[VerifyEmail] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to verify email' }, { status: 500 });
  }
}
