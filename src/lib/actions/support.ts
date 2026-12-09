'use server';
import 'server-only';

import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { auth } from '@/lib/auth';
import { TicketStatus, TicketPriority } from '@prisma/client';
import { revalidatePath } from 'next/cache';

const createTicketSchema = z.object({
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters').max(200, 'Subject is too long (max 200 characters)'),
  message: z.string().trim().min(3, 'Message must be at least 3 characters').max(2000, 'Message is too long (max 2000 characters)'),
  issueType: z.enum(['ACCOUNT', 'ORDER', 'PAYMENT', 'COUPON', 'OTHER']).optional(),
  orderId: z.string().trim().optional().or(z.literal('')),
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

    const validated = createTicketSchema.safeParse({ subject, message, issueType, orderId });
    if (!validated.success) {
      const firstIssue = validated.error.issues[0]?.message || 'Please check the ticket fields';
      return {
        success: false,
        error: firstIssue,
        errors: validated.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    // Security: verify orderId belongs to the authenticated user (prevents IDOR)
    let verifiedOrderId: string | undefined;
    if (validated.data.orderId) {
      const order = await prisma.order.findFirst({
        where: {
          id: validated.data.orderId,
          customerId: session.user.id,
        },
        select: { id: true },
      });
      if (!order) {
        return { success: false, error: 'Selected order was not found on your account' };
      }
      verifiedOrderId = order.id;
    }

    // Infer region from default active address, or owned restaurant for partners
    const userAddress = await prisma.address.findFirst({
      where: { userId: session.user.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: { city: true },
    });

    let region = userAddress?.city || null;
    if (!region) {
      const ownedRestaurant = await prisma.restaurant.findFirst({
        where: { ownerId: session.user.id },
        select: { city: true },
      });
      region = ownedRestaurant?.city || null;
    }

    const created = await prisma.supportTicket.create({
      data: {
        userId: session.user.id,
        subject: validated.data.subject,
        status: TicketStatus.OPEN,
        priority: TicketPriority.MEDIUM,
        orderId: verifiedOrderId,
        region,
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
