// API Route: Support Conversations (backed by SupportTicket + TicketMessage)
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, buildScopedTicketWhere } from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';

const VALID_STATUSES = new Set<string>(Object.values(TicketStatus));

const ISSUE_TYPE_LABELS: Record<'ACCOUNT' | 'ORDER' | 'PAYMENT' | 'COUPON' | 'OTHER', string> = {
  ACCOUNT: 'Account Issue',
  ORDER: 'Order Issue',
  PAYMENT: 'Payment Issue',
  COUPON: 'Coupon Issue',
  OTHER: 'General Question',
};

const createConversationSchema = z.object({
  issueType: z.enum(['ACCOUNT', 'ORDER', 'PAYMENT', 'COUPON', 'OTHER']).default('OTHER'),
  subject: z
    .string()
    .trim()
    .max(200, 'Subject must be 200 characters or fewer')
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  initialMessage: z.string().trim().min(1, 'Please describe your issue').max(2000),
  orderId: z.string().trim().optional(),
  userId: z.string().trim().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get('status') || 'OPEN';
    const statusFilter: Prisma.SupportTicketWhereInput =
      rawStatus !== 'ALL' && VALID_STATUSES.has(rawStatus)
        ? { status: rawStatus as TicketStatus }
        : {};

    let where: Prisma.SupportTicketWhereInput = andWhere<Prisma.SupportTicketWhereInput>(
      statusFilter,
      { userId: session.user.id, channel: 'CUSTOMER_SUPPORT' }
    );

    if (session.user.role === 'ADMIN') {
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      where = andWhere<Prisma.SupportTicketWhereInput>(
        statusFilter,
        buildScopedTicketWhere(authRes.ctx)
      );
    }

    const tickets = await prisma.supportTicket.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });

    const conversations = tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      user: t.user,
      lastMessage: t.messages[0] || null,
      messageCount: t._count.messages,
    }));

    return NextResponse.json({ conversations });
  } catch (error) {
    console.error('[SupportConversations GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch conversations' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = createConversationSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { issueType, subject, initialMessage, orderId, userId } = validated.data;
    const isAdmin = session.user.role === 'ADMIN';
    let ticketUserId = session.user.id;

    if (isAdmin && userId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!targetUser) {
        return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
      }
      ticketUserId = targetUser.id;
    }

    let verifiedOrderId: string | undefined;
    if (orderId) {
      const order = await prisma.order.findFirst({
        where: { id: orderId, customerId: ticketUserId },
        select: { id: true },
      });
      if (!order) {
        return NextResponse.json({ error: 'Order not found on account' }, { status: 400 });
      }
      verifiedOrderId = order.id;
    }

    let region: string | null = null;
    const userAddress = await prisma.address.findFirst({
      where: { userId: ticketUserId, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: { city: true },
    });
    if (userAddress) {
      region = userAddress.city;
    } else {
      const userRestaurant = await prisma.restaurant.findFirst({
        where: { ownerId: ticketUserId },
        select: { city: true },
      });
      if (userRestaurant) region = userRestaurant.city;
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: ticketUserId,
        subject: subject || ISSUE_TYPE_LABELS[issueType] || 'Support Request',
        status: 'OPEN',
        priority: 'MEDIUM',
        orderId: verifiedOrderId,
        region,
        messages: {
          create: {
            senderId: session.user.id,
            content: initialMessage,
            isFromAdmin: isAdmin,
          },
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error('[SupportConversations POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create conversation' }, { status: 500 });
  }
}
