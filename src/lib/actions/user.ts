'use server';

import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { auth, signOut } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

// Schema for Profile Update
const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  phone: z.string().optional().or(z.literal('')),
});

export type ProfileFormState = {
  success: boolean;
  error?: string;
  message?: string;
};

// Update Profile Action
export async function updateProfileAction(
  prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: 'Not authenticated' };
    }

    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const phone = formData.get('phone') as string;

    const validated = profileSchema.safeParse({ name, email, phone });

    if (!validated.success) {
      return {
        success: false,
        error: validated.error.issues[0]?.message || 'Invalid input',
      };
    }

    // Check if email is taken by another user
    if (email !== session.user.email) {
      const existingUser = await prisma.user.findUnique({
        where: { email },
      });
      if (existingUser) {
        return { success: false, error: 'Email already in use' };
      }
    }

    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name: validated.data.name,
        email: validated.data.email,
        phone: validated.data.phone || null,
      },
    });

    revalidatePath('/profile');
    return { success: true, message: 'Profile updated successfully' };
  } catch (error) {
    console.error('Profile update error:', error);
    return { success: false, error: 'Failed to update profile' };
  }
}

// Delete Account Action
export async function deleteAccountAction(
  prevState: ProfileFormState
): Promise<ProfileFormState> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: 'Not authenticated' };
    }

    await prisma.user.delete({
      where: { id: session.user.id },
    });

    await signOut({ redirectTo: '/' });
    return { success: true };
  } catch (error) {
    console.error('Delete account error:', error);
    return { success: false, error: 'Failed to delete account' };
  }
}
