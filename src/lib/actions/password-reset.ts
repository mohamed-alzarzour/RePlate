'use server';

import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendPasswordResetEmail } from '@/lib/email';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';

// Schema for request password reset
const forgotPasswordSchema = z.object({
  email: z.string().email('Invalid email address'),
});

// Schema for reset password
const resetPasswordSchema = z.object({
  token: z.string(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export type FormState = {
  success: boolean;
  message?: string;
  error?: string;
};

// Action to request a password reset
export async function forgotPasswordAction(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    const email = formData.get('email') as string;

    const validated = forgotPasswordSchema.safeParse({ email });
    if (!validated.success) {
      return { success: false, error: 'Invalid email address' };
    }

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { email },
    });

    // Always return success even if user doesn't exist (security)
    if (!user) {
      return { 
        success: true, 
        message: 'If an account exists with this email, you will receive a reset link shortly.' 
      };
    }

    // Generate secure token
    const token = randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 3600 * 1000); // 1 hour

    // Delete existing tokens for this identifier
    await prisma.verificationToken.deleteMany({
      where: { identifier: email },
    });

    // Save token
    await prisma.verificationToken.create({
      data: {
        identifier: email,
        token,
        expires,
      },
    });

    // Send email
    const result = await sendPasswordResetEmail(email, token);

    if (!result.success) {
      console.error('Failed to send reset email:', result.error);
      return { success: false, error: 'Failed to send reset email. Please try again.' };
    }

    return { 
      success: true, 
      message: 'If an account exists with this email, you will receive a reset link shortly.' 
    };

  } catch (error) {
    console.error('Forgot password error:', error);
    return { success: false, error: 'Something went wrong. Please try again.' };
  }
}

// Action to reset the password
export async function resetPasswordAction(
  prevState: FormState,
  formData: FormData
): Promise<FormState> {
  try {
    const token = formData.get('token') as string;
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirmPassword') as string;

    const validated = resetPasswordSchema.safeParse({ 
      token, 
      password, 
      confirmPassword 
    });

    if (!validated.success) {
      return { 
        success: false, 
        error: validated.error.issues[0]?.message || 'Invalid input' 
      };
    }

    // Verify token
    const verificationToken = await prisma.verificationToken.findUnique({
      where: { token },
    });

    if (!verificationToken) {
      return { success: false, error: 'Invalid or expired token' };
    }

    if (new Date() > verificationToken.expires) {
      // Delete expired token
      await prisma.verificationToken.delete({ where: { token } });
      return { success: false, error: 'Token has expired. Please request a new one.' };
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(password, 10);

    // Update user password
    await prisma.user.update({
      where: { email: verificationToken.identifier },
      data: { passwordHash },
    });

    // Delete used token
    await prisma.verificationToken.delete({
      where: { token },
    });

    return { 
      success: true, 
      message: 'Password reset successfully! You can now log in.' 
    };

  } catch (error) {
    console.error('Reset password error:', error);
    return { success: false, error: 'Failed to reset password. Please try again.' };
  }
}
