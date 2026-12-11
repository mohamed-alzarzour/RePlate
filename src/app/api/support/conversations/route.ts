// API Route: Support Conversations (backed by SupportTicket + TicketMessage)
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
  buildScopedTicketWhere,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';
import {
  resolveSupportTicketContext,
  notifyAreaAdminsOfNewTicket,
} from '@/lib/services/support-routing';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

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
  restaurantId: z.string().trim().optional(),
  city: z.string().trim().max(100).optional(),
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

    const { issueType, subject, initialMessage, orderId, restaurantId, city, userId } = validated.data;
    const isAdmin = session.user.role === 'ADMIN';
    let adminCtx: Awaited<ReturnType<typeof requireAdmin>> | null = null;
    if (isAdmin) {
      adminCtx = await requireAdmin();
      if (!adminCtx.ok) {
        return NextResponse.json({ error: adminCtx.error }, { status: adminCtx.status });
      }
      const opGuard = requireOperationalAdmin(adminCtx.ctx);
      if (!opGuard.ok) {
        return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
      }
    }

    let ticketUserId = session.user.id;
    let ticketUserRole = session.user.role || 'CUSTOMER';

    if (isAdmin && userId) {
      const targetUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true },
      });
      if (!targetUser) {
        return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
      }
      ticketUserId = targetUser.id;
      ticketUserRole = targetUser.role || 'CUSTOMER';
    }

    const routing = await resolveSupportTicketContext({
      userId: ticketUserId,
      userRole: ticketUserRole,
      orderId,
      restaurantId,
      explicitCity: city,
      isAdmin,
    });

    if (!routing.ok) {
      return NextResponse.json({ error: routing.error }, { status: routing.status });
    }

    if (isAdmin && adminCtx?.ok && !canAdminAccessCity(adminCtx.ctx, routing.region)) {
      return NextResponse.json(
        { error: 'Forbidden — Cannot create customer support conversations outside your city jurisdiction' },
        { status: 403 }
      );
    }

    const ticketSubject = subject || ISSUE_TYPE_LABELS[issueType] || 'Support Request';

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: ticketUserId,
        subject: ticketSubject,
        status: 'OPEN',
        priority: 'MEDIUM',
        orderId: routing.orderId,
        ...(routing.restaurantId ? { restaurantId: routing.restaurantId } : {}),
        region: routing.region,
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

    if (!isAdmin) {
      await notifyAreaAdminsOfNewTicket({
        ticketId: ticket.id,
        subject: ticketSubject,
        region: routing.region,
        senderName: session.user.name || 'User',
        senderRole: ticketUserRole,
      });

      if (session.user.role === 'COURIER') {
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'COURIER',
          action: 'COURIER_SUPPORT_TICKET_OPENED',
          summary: `Opened support ticket "${ticketSubject}": ${initialMessage.slice(0, 140)}`,
          city: routing.region,
          orderId: routing.orderId ?? null,
          restaurantId: routing.restaurantId ?? null,
          metadata: { ticketId: ticket.id, issueType },
          ipAddress: getClientIP(request),
        });
      } else if (session.user.role === 'RESTAURANT_OWNER') {
        let targetRestaurantId = routing.restaurantId ?? null;
        if (!targetRestaurantId && typeof prisma.restaurant?.findFirst === 'function') {
          const owned = await prisma.restaurant.findFirst({
            where: { ownerId: session.user.id },
            select: { id: true },
          });
          targetRestaurantId = owned?.id ?? null;
        }
        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_SUPPORT_TICKET_OPENED',
          summary: `Opened support ticket "${ticketSubject}": ${initialMessage.slice(0, 140)}`,
          city: routing.region,
          orderId: routing.orderId ?? null,
          restaurantId: targetRestaurantId,
          metadata: { ticketId: ticket.id, issueType },
          ipAddress: getClientIP(request),
        });
      }
    }

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error('[SupportConversations POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create conversation' }, { status: 500 });
  }
}
