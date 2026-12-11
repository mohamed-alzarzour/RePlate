// API Route: Support Messages - Send and receive messages in a ticket
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  canAdminAccessCity,
  GLOBAL_READ_ONLY_ERROR,
} from '@/lib/admin-auth';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { ticketId } = await params;
    const isAdmin = session.user.role === 'ADMIN';

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sender: { select: { id: true, name: true, avatar: true, role: true } },
          },
        },
        user: { select: { id: true, name: true, email: true, avatar: true } },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (ticket.channel === 'ADMIN_INTERNAL') {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      const isParticipant =
        ticket.userId === authRes.ctx.adminId || ticket.targetAdminId === authRes.ctx.adminId;
      if (!isParticipant && !authRes.ctx.isGlobal) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (isAdmin) {
      const authRes = await requireAdmin();
      if (!authRes.ok || !canAdminAccessCity(authRes.ctx, ticket.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({
      ticket: {
        id: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        priority: ticket.priority,
        createdAt: ticket.createdAt,
        user: ticket.user,
      },
      messages: ticket.messages.map((msg) => ({
        id: msg.id,
        content: msg.content,
        isFromAdmin: msg.isFromAdmin,
        createdAt: msg.createdAt.toISOString(),
        sender: msg.sender,
      })),
    });
  } catch (error) {
    console.error('[SupportMessages GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { ticketId } = await params;
    const isAdmin = session.user.role === 'ADMIN';

    const body = await request.json();
    const validated = sendMessageSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      select: {
        id: true,
        userId: true,
        channel: true,
        targetAdminId: true,
        region: true,
        status: true,
        restaurantId: true,
        subject: true,
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (ticket.channel === 'ADMIN_INTERNAL') {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      const isParticipant =
        ticket.userId === authRes.ctx.adminId || ticket.targetAdminId === authRes.ctx.adminId;
      if (!isParticipant) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (isAdmin) {
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      if (authRes.ctx.isGlobal) {
        return NextResponse.json({ error: GLOBAL_READ_ONLY_ERROR }, { status: 403 });
      }
      if (!canAdminAccessCity(authRes.ctx, ticket.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (ticket.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'This ticket is closed and cannot receive new messages' },
        { status: 400 }
      );
    }

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.ticketMessage.create({
        data: {
          ticketId,
          senderId: session.user.id,
          content: validated.data.content,
          isFromAdmin: isAdmin,
        },
        include: {
          sender: { select: { id: true, name: true, avatar: true, role: true } },
        },
      });

      await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: isAdmin ? 'WAITING_CUSTOMER' : 'IN_PROGRESS',
          updatedAt: new Date(),
        },
      });

      return created;
    });

    if (!isAdmin && session.user.role === 'COURIER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'COURIER',
        action: 'COURIER_SUPPORT_MESSAGE_SENT',
        summary: `Replied on support ticket #${ticket.id.slice(-6)}: "${validated.data.content.slice(0, 140)}"`,
        city: ticket.region,
        metadata: { ticketId: ticket.id, messageId: message.id },
        ipAddress: getClientIP(request),
      });
    } else if (!isAdmin && session.user.role === 'RESTAURANT_OWNER') {
      let targetRestaurantId = ticket.restaurantId ?? null;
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
        action: 'PARTNER_SUPPORT_MESSAGE_SENT',
        summary: `Replied on support ticket "${ticket.subject || `#${ticket.id.slice(-6)}`}": "${validated.data.content.slice(0, 140)}"`,
        city: ticket.region,
        restaurantId: targetRestaurantId,
        metadata: { ticketId: ticket.id, messageId: message.id },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json(
      {
        success: true,
        message: {
          id: message.id,
          content: message.content,
          isFromAdmin: message.isFromAdmin,
          createdAt: message.createdAt.toISOString(),
          sender: message.sender,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[SupportMessages POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}
