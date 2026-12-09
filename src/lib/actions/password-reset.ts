'use server';
import 'server-only';

import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendPasswordResetEmail } from '@/lib/email';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  generateSecureToken,
  hashToken,
  normalizeEmail,
  strongPasswordSchema,
} from '@/lib/security';

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
});

const resetPasswordSchema = z
  .object({
    token: z.string().min(16, 'Invalid reset token'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export type FormState = {
  success: boolean;
  message?: string;
  error?: string;
};

const GENERIC_RESET_MESSAGE =
  'If an account exists with this email, you will receive a password reset link shortly.';

async function getRequestIp(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
    return hdrs.get('x-real-ip') || 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function forgotPasswordAction(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  void prevState;
  try {
    const ip = await getRequestIp();
    const rl = await checkRateLimit({ key: `auth:forgot:${ip}`, limit: 5, windowMs: 15 * 60_000 });
    if (!rl.allowed) {
      return {
        success: false,
        error: 'Too many password reset requests. Please try again later.',
      };
    }

    const validated = forgotPasswordSchema.safeParse({ email: formData.get('email') });
    if (!validated.success) {
      return { success: false, error: 'Invalid email address' };
    }

    const email = normalizeEmail(validated.data.email);
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, isActive: true },
    });

    // Always return identical success message to prevent email enumeration
    if (!user || !user.isActive) {
      return { success: true, message: GENERIC_RESET_MESSAGE };
    }

    const rawToken = generateSecureToken(32);
    const hashedToken = hashToken(rawToken);
    const identifier = `reset_pw:${email}`;
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await prisma.$transaction(async (tx) => {
      await tx.verificationToken.deleteMany({ where: { identifier } });
      await tx.verificationToken.create({
        data: { identifier, token: hashedToken, expires },
      });
    });

    const result = await sendPasswordResetEmail(email, rawToken);
    if (!result.success) {
      console.error('[PasswordReset] Delivery failed:', result.error);
    }

    return { success: true, message: GENERIC_RESET_MESSAGE };
  } catch (error) {
    console.error('[PasswordReset] Error:', error instanceof Error ? error.message : 'Unknown');
    return { success: false, error: 'Something went wrong. Please try again.' };
  }
}

export async function resetPasswordAction(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  void prevState;
  try {
    const ip = await getRequestIp();
    const rl = await checkRateLimit({ key: `auth:reset:${ip}`, limit: 10, windowMs: 15 * 60_000 });
    if (!rl.allowed) {
      return { success: false, error: 'Too many attempts. Please try again later.' };
    }

    const validated = resetPasswordSchema.safeParse({
      token: formData.get('token'),
      password: formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
    });

    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues[0]?.message || 'Invalid input',
      };
    }

    const hashedToken = hashToken(validated.data.token);
    const verificationToken = await prisma.verificationToken.findUnique({
      where: { token: hashedToken },
    });

    if (!verificationToken || !verificationToken.identifier.startsWith('reset_pw:')) {
      return { success: false, error: 'Invalid or expired token' };
    }

    if (new Date() > verificationToken.expires) {
      await prisma.verificationToken.delete({ where: { token: hashedToken } }).catch(() => undefined);
      return { success: false, error: 'Token has expired. Please request a new one.' };
    }

    const email = verificationToken.identifier.slice('reset_pw:'.length);
    const passwordHash = await bcrypt.hash(validated.data.password, 12);

    await prisma.$transaction(async (tx) => {
      // Atomic single-use deletion + password update + JWT revocation
      const deleted = await tx.verificationToken.deleteMany({
        where: { token: hashedToken },
      });
      if (deleted.count === 0) {
        throw new Error('TOKEN_ALREADY_USED');
      }

      await tx.user.update({
        where: { email },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
        },
      });
    });

    return {
      success: true,
      message: 'Password reset successfully! You can now log in.',
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'TOKEN_ALREADY_USED') {
      return { success: false, error: 'Invalid or expired token' };
    }
    console.error('[ResetPassword] Error:', error instanceof Error ? error.message : 'Unknown');
    return { success: false, error: 'Failed to reset password. Please try again.' };
  }
}
