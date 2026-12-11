// Server actions for authentication
'use server';
import 'server-only';

import { signIn, signOut } from '@/lib/auth';
import { AuthError } from 'next-auth';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { headers } from 'next/headers';
import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendWelcomeEmail } from '@/lib/email';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  generateSecureToken,
  hashToken,
  normalizeEmail,
  strongPasswordSchema,
} from '@/lib/security';
import { getPlatformSettings } from '@/lib/system-settings';

const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().email('Invalid email address'),
    phoneNumber: z
      .string()
      .trim()
      .min(10, 'Phone number is required')
      .regex(/^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/, 'Please enter a valid phone number'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    role: z.enum(['CUSTOMER', 'RESTAURANT_OWNER', 'COURIER']),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export type LoginFormState = {
  success: boolean;
  error?: string;
  suspended?: boolean;
};

export type RegisterFormState = {
  success: boolean;
  error?: string;
  errors?: Record<string, string[]>;
};

async function getActionClientIp(): Promise<string> {
  try {
    const hdrs = await headers();
    const cfIp = hdrs.get('cf-connecting-ip');
    if (cfIp) return cfIp.trim();
    const realIp = hdrs.get('x-real-ip');
    if (realIp) return realIp.trim();
    const forwarded = hdrs.get('x-forwarded-for');
    if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
  } catch {
    // Ignore outside request context
  }
  return 'unknown';
}

function sanitizeCallbackUrl(raw: FormDataEntryValue | null): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

export async function loginAction(
  prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  void prevState;
  try {
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ key: `auth:login:${ip}`, limit: 10, windowMs: 60_000 });
    if (!rl.allowed) {
      return { success: false, error: 'Too many login attempts. Please try again in a minute.' };
    }

    const emailRaw = formData.get('email');
    const password = formData.get('password');
    const callbackUrl = sanitizeCallbackUrl(formData.get('callbackUrl'));

    const validated = loginSchema.safeParse({ email: emailRaw, password });
    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues[0]?.message || 'Invalid input',
      };
    }

    const email = normalizeEmail(validated.data.email);

    // Only disclose suspension status AFTER validating the password (prevents unauthenticated email enumeration)
    // Also auto-reinstate expired temporary bans seamlessly so users are never stuck banned past expiry.
    const candidate = await prisma.user.findUnique({
      where: { email },
      select: { isActive: true, banExpiresAt: true, banReason: true, passwordHash: true },
    });
    if (candidate && !candidate.isActive) {
      const now = new Date();
      if (candidate.banExpiresAt && candidate.banExpiresAt <= now) {
        await prisma.user.update({
          where: { email },
          data: {
            isActive: true,
            bannedAt: null,
            banExpiresAt: null,
            banReason: null,
            bannedByAdminId: null,
          },
        });
      } else {
        const matchesPassword = await bcrypt.compare(validated.data.password, candidate.passwordHash);
        if (matchesPassword) {
          const settings = await getPlatformSettings();
          const contactParts = [
            settings.supportEmail,
            settings.supportPhone ? `or ${settings.supportPhone}` : '',
          ]
            .filter(Boolean)
            .join(' ');
          const durationText = candidate.banExpiresAt
            ? `temporarily suspended until ${candidate.banExpiresAt.toLocaleString()}`
            : 'permanently suspended';
          const reasonText = candidate.banReason ? ` Reason: ${candidate.banReason}.` : '';
          return {
            success: false,
            suspended: true,
            error: `Your account is ${durationText}.${reasonText} Please contact ${contactParts} for assistance.`,
          };
        }
      }
    }

    await signIn('credentials', {
      email,
      password: validated.data.password,
      redirectTo: callbackUrl,
    });

    return { success: true };
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case 'CredentialsSignin':
          return { success: false, error: 'Invalid email or password' };
        default:
          return { success: false, error: 'Unable to sign in right now. Please try again.' };
      }
    }
    // Next.js redirect error must be rethrown
    throw error;
  }
}

export async function registerAction(
  prevState: RegisterFormState,
  formData: FormData
): Promise<RegisterFormState> {
  void prevState;
  try {
    const ip = await getActionClientIp();
    const rl = await checkRateLimit({ key: `auth:register:${ip}`, limit: 5, windowMs: 60_000 });
    if (!rl.allowed) {
      return {
        success: false,
        error: 'Too many registration attempts. Please try again shortly.',
      };
    }

    const platformSettings = await getPlatformSettings();
    if (platformSettings.maintenanceMode || !platformSettings.registrationsEnabled) {
      return {
        success: false,
        error: platformSettings.maintenanceMode
          ? platformSettings.maintenanceMessage
          : 'New account registrations are temporarily paused. Please try again later.',
      };
    }

    const validated = registerSchema.safeParse({
      name: formData.get('name'),
      email: formData.get('email'),
      phoneNumber: formData.get('phoneNumber'),
      password: formData.get('password'),
      confirmPassword: formData.get('confirmPassword'),
      role: formData.get('role') || 'CUSTOMER',
    });

    if (!validated.success) {
      return {
        success: false,
        error: 'Please fix the errors below',
        errors: validated.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const email = normalizeEmail(validated.data.email);
    const { name, phoneNumber, password, role } = validated.data;

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      return {
        success: false,
        error: 'An account with this email already exists',
      };
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const rawVerifyToken = generateSecureToken(32);
    const hashedVerifyToken = hashToken(rawVerifyToken);
    const tokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await prisma.$transaction(async (tx) => {
      await tx.user.create({
        data: {
          name,
          email,
          phone: phoneNumber,
          passwordHash,
          role: role as UserRole,
          ...(role === 'COURIER'
            ? {
                courierProfile: {
                  create: {
                    vehicleType: 'MOTORCYCLE',
                    isAvailable: false,
                  },
                },
              }
            : {}),
        },
      });

      await tx.verificationToken.create({
        data: {
          identifier: `verify_email:${email}`,
          token: hashedVerifyToken,
          expires: tokenExpiry,
        },
      });
    });

    sendWelcomeEmail(email, name, rawVerifyToken).catch((err) => {
      console.error('[Register] Welcome email failed:', err instanceof Error ? err.message : 'Error');
    });

    const redirectTo =
      role === 'RESTAURANT_OWNER'
        ? '/restaurant/dashboard'
        : role === 'COURIER'
          ? '/courier'
          : '/';

    await signIn('credentials', {
      email,
      password,
      redirectTo,
    });

    return { success: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { success: false, error: 'An account with this email already exists' };
    }
    if (error instanceof AuthError) {
      return { success: false, error: 'Failed to sign in after creating account' };
    }
    throw error;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: '/' });
}
