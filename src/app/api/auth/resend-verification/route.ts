// API Route: POST /api/auth/resend-verification - Resend email verification link
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import { generateSecureToken, hashToken } from '@/lib/security';
import { sendWelcomeEmail } from '@/lib/email';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(request, session.user.id);
    const rl = await checkRateLimit({
      key: `auth:resend-verify:${session.user.id}:${ip}`,
      limit: 3,
      windowMs: 15 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Please wait before requesting another verification email.' },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, pendingEmail: true, name: true, emailVerified: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (user.pendingEmail) {
      const rawToken = generateSecureToken(32);
      const hashedToken = hashToken(rawToken);
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await prisma.user.update({
        where: { id: session.user.id },
        data: { pendingEmailToken: hashedToken, pendingEmailExpires: expires },
      });
      await sendWelcomeEmail(user.pendingEmail, user.name, rawToken);
      return NextResponse.json({
        success: true,
        message: `Verification link re-sent to ${user.pendingEmail}. Please check your inbox.`,
      });
    }

    if (user.emailVerified) {
      return NextResponse.json({ success: true, message: 'Email is already verified.' });
    }

    const rawToken = generateSecureToken(32);
    const hashedToken = hashToken(rawToken);
    const identifier = `verify_email:${user.email}`;
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.$transaction(async (tx) => {
      await tx.verificationToken.deleteMany({ where: { identifier } });
      await tx.verificationToken.create({
        data: { identifier, token: hashedToken, expires },
      });
    });

    await sendWelcomeEmail(user.email, user.name, rawToken);

    return NextResponse.json({
      success: true,
      message: 'Verification email sent. Please check your inbox.',
    });
  } catch (error) {
    console.error('[ResendVerification] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to send verification email' }, { status: 500 });
  }
}
