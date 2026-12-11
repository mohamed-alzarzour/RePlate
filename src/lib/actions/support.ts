'use server';
import 'server-only';

import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { auth } from '@/lib/auth';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import {
  resolveSupportTicketContext,
  notifyAreaAdminsOfNewTicket,
} from '@/lib/services/support-routing';

const createTicketSchema = z.object({
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters').max(200, 'Subject is too long (max 200 characters)'),
  message: z.string().trim().min(3, 'Message must be at least 3 characters').max(2000, 'Message is too long (max 2000 characters)'),
  issueType: z.enum(['ACCOUNT', 'ORDER', 'PAYMENT', 'COUPON', 'OTHER']).optional(),
  orderId: z.string().trim().optional().or(z.literal('')),
  restaurantId: z.string().trim().optional().or(z.literal('')),
  city: z.string().trim().max(100).optional().or(z.literal('')),
});

export type TicketFormState = {
  success: boolean;
  ticketId?: string;
  error?: string;
  errors?: Record<string, string[]>;
};

export async function createTicketAction(
  prevState: TicketFormState,
  formData: FormData
): Promise<TicketFormState> {
  void prevState;
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: 'You must be logged in to create a ticket' };
    }

    const subject = formData.get('subject');
    const message = formData.get('message');
    const issueTypeRaw = formData.get('issueType');
    const issueType = typeof issueTypeRaw === 'string' && issueTypeRaw.trim() ? issueTypeRaw.trim() : undefined;
    const orderIdRaw = formData.get('orderId');
    const orderId = orderIdRaw === 'none' || !orderIdRaw ? undefined : String(orderIdRaw);
    const restaurantIdRaw = formData.get('restaurantId');
    const restaurantId =
      restaurantIdRaw === 'none' || !restaurantIdRaw ? undefined : String(restaurantIdRaw);
    const cityRaw = formData.get('city');
    const city = typeof cityRaw === 'string' && cityRaw.trim() ? cityRaw.trim() : undefined;

    const validated = createTicketSchema.safeParse({
      subject,
      message,
      issueType,
      orderId,
      restaurantId,
      city,
    });
    if (!validated.success) {
      const firstIssue = validated.error.issues[0]?.message || 'Please check the ticket fields';
      return {
        success: false,
        error: firstIssue,
        errors: validated.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const routing = await resolveSupportTicketContext({
      userId: session.user.id,
      userRole: session.user.role || 'CUSTOMER',
      orderId: validated.data.orderId,
      restaurantId: validated.data.restaurantId,
      explicitCity: validated.data.city,
      isAdmin: session.user.role === 'ADMIN',
    });

    if (!routing.ok) {
      return { success: false, error: routing.error };
    }

    const created = await prisma.supportTicket.create({
      data: {
        userId: session.user.id,
        subject: validated.data.subject,
        status: TicketStatus.OPEN,
        priority: TicketPriority.MEDIUM,
        orderId: routing.orderId,
        ...(routing.restaurantId ? { restaurantId: routing.restaurantId } : {}),
        region: routing.region,
        messages: {
          create: {
            senderId: session.user.id,
            content: validated.data.message,
            isFromAdmin: false,
          },
        },
      },
    });

    await notifyAreaAdminsOfNewTicket({
      ticketId: created.id,
      subject: validated.data.subject,
      region: routing.region,
      senderName: session.user.name || 'User',
      senderRole: session.user.role || 'CUSTOMER',
    });

    revalidatePath('/profile/support');
    return { success: true, ticketId: created.id };
  } catch (error) {
    console.error('[Support] Create ticket error:', error instanceof Error ? error.message : 'Unknown');
    return { success: false, error: 'Failed to create support ticket' };
  }
}

export async function getUserTickets() {
  const session = await auth();
  if (!session?.user?.id) return [];

  return prisma.supportTicket.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: 'desc' },
    include: {
      order: { select: { orderNumber: true } },
      _count: { select: { messages: true } },
    },
  });
}

export const createSupportTicket = createTicketAction;
