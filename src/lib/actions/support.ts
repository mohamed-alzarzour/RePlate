'use server';

import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { auth } from '@/lib/auth';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { revalidatePath } from 'next/cache';

// Schema for creating a ticket
const createTicketSchema = z.object({
  subject: z.string().min(1, 'Subject is required'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
  orderId: z.string().optional().or(z.literal('')),
});

export type TicketFormState = {
  success: boolean;
  error?: string;
  errors?: Record<string, string[]>;
};

// Create a new support ticket
export async function createTicketAction(
  prevState: TicketFormState,
  formData: FormData
): Promise<TicketFormState> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: 'You must be logged in to create a ticket' };
    }

    const subject = formData.get('subject') as string;
    const message = formData.get('message') as string;
    const orderIdRaw = formData.get('orderId') as string;
    const orderId = orderIdRaw === 'none' ? undefined : orderIdRaw;

    const validated = createTicketSchema.safeParse({
      subject,
      message,
      orderId,
    });

    if (!validated.success) {
      return {
        success: false,
        error: 'Please fix the errors below',
        errors: validated.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    // Get user's region for admin routing
    const userAddress = await prisma.address.findFirst({
      where: { userId: session.user.id },
      select: { city: true },
    });

    // Create ticket
    const ticket = await prisma.supportTicket.create({
      data: {
        userId: session.user.id,
        subject: validated.data.subject,
        status: TicketStatus.OPEN,
        priority: TicketPriority.MEDIUM,
        orderId: validated.data.orderId || undefined,
        region: userAddress?.city || null,
        messages: {
          create: {
            senderId: session.user.id,
            content: validated.data.message,
            isFromAdmin: false,
          },
        },
      },
    });

    revalidatePath('/profile/support');
    return { success: true };

  } catch (error) {
    console.error('Create ticket error:', error);
    return { success: false, error: 'Failed to create support ticket' };
  }
}

// Fetch user's tickets
export async function getUserTickets() {
  const session = await auth();
  if (!session?.user?.id) return [];

  return prisma.supportTicket.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      order: {
        select: { orderNumber: true },
      },
      _count: {
        select: { messages: true },
      },
    },
  });
}

// Alias for backward compatibility
export const createSupportTicket = createTicketAction;
