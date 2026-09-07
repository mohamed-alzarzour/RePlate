// Server actions for authentication
'use server';
import 'server-only';

import { signIn, signOut } from '@/lib/auth';
import { AuthError } from 'next-auth';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { sendWelcomeEmail } from '@/lib/email';
import { UserRole } from '@prisma/client';

// Validation schemas
const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phoneNumber: z.string()
    .min(10, 'Phone number is required')
    .regex(/^(\+?90|0)?[5][0-9]{9}$|^\+?[1-9]\d{9,14}$/, 'Please enter a valid phone number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string(),
  role: z.enum(['CUSTOMER', 'RESTAURANT_OWNER']),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export type LoginFormState = {
  success: boolean;
  error?: string;
};

export type RegisterFormState = {
  success: boolean;
  error?: string;
  errors?: Record<string, string[]>;
};

// Login action
export async function loginAction(
  prevState: LoginFormState,
  formData: FormData
): Promise<LoginFormState> {
  try {
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    // Validate
    const validated = loginSchema.safeParse({ email, password });
    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues[0]?.message || 'Invalid input',
      };
    }

    // Sign in
    await signIn('credentials', {
      email,
      password,
      redirectTo: '/',
    });

    return { success: true };
  } catch (error) {
    if (error instanceof AuthError) {
      switch (error.type) {
        case 'CredentialsSignin':
          return { success: false, error: 'Invalid email or password' };
        default:
          return { success: false, error: 'Something went wrong' };
      }
    }
    // If redirect happens, this error is thrown but it's expected
    throw error;
  }
}

// Register action
export async function registerAction(
  prevState: RegisterFormState,
  formData: FormData
): Promise<RegisterFormState> {
  try {
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const phoneNumber = formData.get('phoneNumber') as string;
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirmPassword') as string;
    const role = formData.get('role') as string;

    // Validate
    const validated = registerSchema.safeParse({
      name,
      email,
      phoneNumber,
      password,
      confirmPassword,
      role,
    });

    if (!validated.success) {
      return {
        success: false,
        error: 'Please fix the errors below',
        errors: validated.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return {
        success: false,
        error: 'An account with this email already exists',
      };
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user in database
    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: validated.data.phoneNumber,
        passwordHash,
        role: validated.data.role as UserRole,
      },
    });

    // Send welcome email (async, don't block registration)
    sendWelcomeEmail(email, name).catch(err => {
      console.error('[Register] Failed to send welcome email:', err);
    });

    console.log('User created:', { id: user.id, name, email, role });

    // Sign in the new user
    await signIn('credentials', {
      email,
      password,
      redirectTo: '/',
    });

    return { success: true };
  } catch (error) {
    if (error instanceof AuthError) {
      return { success: false, error: 'Failed to create account' };
    }
    // Redirect error is expected
    throw error;
  }
}

// Logout action
export async function logoutAction() {
  await signOut({ redirectTo: '/' });
}
