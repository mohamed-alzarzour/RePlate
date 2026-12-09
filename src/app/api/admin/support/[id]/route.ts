// Support Ticket Detail API - Get ticket, post message (with sender included!), and update status
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, canAdminAccessCity } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';

const postMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message content is required').max(2000),
});

const patchTicketSchema = z.object({
  status: z.nativeEnum(TicketStatus).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, avatar: true } },
        order: { select: { id: true, orderNumber: true, status: true, total: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sender: { select: { id: true, name: true, avatar: true, role: true } },
          },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const authRes = await requireAdmin();
      if (!authRes.ok || !canAdminAccessCity(authRes.ctx, ticket.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ ticket });
  } catch (error) {
    console.error('[SupportDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch ticket' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = postMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Message content required' },
        { status: 400 }
      );
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
      select: { id: true, userId: true, region: true, status: true, subject: true },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    const isAdmin = session.user.role === 'ADMIN';
    if (isAdmin) {
      const authRes = await requireAdmin();
      if (!authRes.ok || !canAdminAccessCity(authRes.ctx, ticket.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (ticket.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Cannot reply to a closed ticket. Reopen it first.' },
        { status: 400 }
      );
    }

    // Create message WITH sender relation (prevents React crash on msg.sender.name!) and update ticket atomically
    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.ticketMessage.create({
        data: {
          ticketId: id,
          senderId: session.user.id,
          content: parsed.data.content,
          isFromAdmin: isAdmin,
        },
        include: {
          sender: { select: { id: true, name: true, avatar: true, role: true } },
        },
      });

      await tx.supportTicket.update({
        where: { id },
        data: {
          status: isAdmin ? TicketStatus.WAITING_CUSTOMER : TicketStatus.IN_PROGRESS,
          updatedAt: new Date(),
        },
      });

      if (isAdmin) {
        await tx.notification.create({
          data: {
            userId: ticket.userId,
            type: 'SYSTEM',
            title: 'New Support Reply',
            message: `Support replied to "${ticket.subject}".`,
            region: ticket.region,
            data: { ticketId: id, url: '/profile/support' },
          },
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, message });
  } catch (error) {
    console.error('[SupportDetail POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to add message' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { id } = await params;
    const body = await request.json();
    const parsed = patchTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid ticket update' },
        { status: 400 }
      );
    }

    const existing = await prisma.supportTicket.findUnique({
      where: { id },
      select: { id: true, region: true, subject: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }
    if (!canAdminAccessCity(ctx, existing.region)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { status, priority } = parsed.data;
    const updateData: Prisma.SupportTicketUpdateInput = {};
    if (status) {
      updateData.status = status;
      updateData.closedAt = status === 'RESOLVED' || status === 'CLOSED' ? new Date() : null;
    }
    if (priority) {
      updateData.priority = priority;
    }

    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: updateData,
    });

    if (status) {
      const auditAction =
        status === 'RESOLVED'
          ? 'TICKET_RESOLVED'
          : status === 'CLOSED'
            ? 'TICKET_CLOSED'
            : 'TICKET_ASSIGNED';
      await createAuditLog({
        action: auditAction,
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'TICKET',
        details: { newStatus: status, priority: priority ?? ticket.priority, subject: ticket.subject },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, ticket });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }
    console.error('[SupportDetail PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update ticket' }, { status: 500 });
  }
}
