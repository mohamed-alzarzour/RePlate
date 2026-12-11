// Support Ticket Detail API - Enforces strict channel separation (CUSTOMER_SUPPORT vs ADMIN_INTERNAL)
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketChannel, TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  canAdminAccessCity,
  GLOBAL_READ_ONLY_ERROR,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import { notifyAreaAdminsOfNewTicket } from '@/lib/services/support-routing';

const postMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message content is required').max(2000),
});

const patchTicketSchema = z.object({
  action: z.enum(['triage_region', 'reassign_internal']).optional(),
  region: z.string().trim().min(1).max(100).optional(),
  targetAdminId: z.string().trim().min(1).optional(),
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
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
            role: true,
            employeeNumber: true,
            adminTier: true,
            adminScopeRegion: true,
            adminJurisdiction: true,
          },
        },
        targetAdmin: {
          select: {
            id: true,
            name: true,
            email: true,
            isActive: true,
            role: true,
            employeeNumber: true,
            adminTier: true,
            adminScopeRegion: true,
            jobTitle: true,
          },
        },
        handledByAdmin: {
          select: {
            id: true,
            name: true,
            email: true,
            employeeNumber: true,
            adminTier: true,
          },
        },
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

    let canReply = false;
    let canManageStatus = false;

    if (ticket.channel === TicketChannel.ADMIN_INTERNAL) {
      if (session.user.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      const { ctx } = authRes;
      const isParticipant = ticket.userId === ctx.adminId || ticket.targetAdminId === ctx.adminId;
      const targetDeparted = Boolean(
        ticket.targetAdmin && (!ticket.targetAdmin.isActive || ticket.targetAdmin.role !== 'ADMIN')
      );
      if (!isParticipant && !ctx.isGlobal) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      canReply = isParticipant || (ctx.isGlobal && targetDeparted);
      canManageStatus = isParticipant || (ctx.isGlobal && targetDeparted);
    } else if (session.user.role === 'ADMIN') {
      const authRes = await requireAdmin();
      if (!authRes.ok || !canAdminAccessCity(authRes.ctx, ticket.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      // Global Super Admin has read-only oversight on CUSTOMER_SUPPORT tickets
      canReply = !authRes.ctx.isGlobal;
      canManageStatus = !authRes.ctx.isGlobal;
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    } else {
      canReply = true;
      canManageStatus = false;
    }

    let restaurant: { id: string; name: string; city: string } | null = null;
    if (ticket.restaurantId && typeof prisma.restaurant?.findUnique === 'function') {
      restaurant = await prisma.restaurant.findUnique({
        where: { id: ticket.restaurantId },
        select: { id: true, name: true, city: true },
      });
    }

    return NextResponse.json({
      ticket: {
        ...ticket,
        restaurant,
      },
      permissions: {
        canReply,
        canManageStatus,
        readOnly: !canReply,
      },
    });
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
      select: {
        id: true,
        userId: true,
        channel: true,
        targetAdminId: true,
        region: true,
        status: true,
        subject: true,
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    const isAdmin = session.user.role === 'ADMIN';
    let actingAdminId: string | null = null;
    let notifyUserId: string | null = null;
    let nextStatus: TicketStatus = TicketStatus.IN_PROGRESS;
    let notifyUrl = '/profile/support';
    let notifyTitle = 'New Support Reply';

    if (ticket.channel === TicketChannel.ADMIN_INTERNAL) {
      if (!isAdmin) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const authRes = await requireAdmin();
      if (!authRes.ok) {
        return NextResponse.json({ error: authRes.error }, { status: authRes.status });
      }
      const { ctx } = authRes;
      // Strictly ONLY the sender admin or the specifically addressed target admin may reply
      const isSender = ticket.userId === ctx.adminId;
      const isRecipient = ticket.targetAdminId === ctx.adminId;
      if (!isSender && !isRecipient) {
        return NextResponse.json(
          { error: 'Only the sender and the specifically addressed administrator may reply to this ticket' },
          { status: 403 }
        );
      }
      actingAdminId = ctx.adminId;
      notifyUserId = isRecipient ? ticket.userId : ticket.targetAdminId;
      notifyUrl = `/admin/support?ticket=${id}`;
      notifyTitle = 'Admin Support Reply';
      nextStatus = isRecipient ? TicketStatus.IN_PROGRESS : TicketStatus.OPEN;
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
      actingAdminId = authRes.ctx.adminId;
      notifyUserId = ticket.userId;
      nextStatus = TicketStatus.WAITING_CUSTOMER;
    } else if (ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    } else {
      nextStatus = TicketStatus.IN_PROGRESS;
    }

    if (ticket.status === 'CLOSED') {
      return NextResponse.json(
        { error: 'Cannot reply to a closed ticket. Reopen it first.' },
        { status: 400 }
      );
    }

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
          status: nextStatus,
          updatedAt: new Date(),
          ...(ticket.channel === TicketChannel.CUSTOMER_SUPPORT && actingAdminId
            ? { handledByAdminId: actingAdminId }
            : {}),
        },
      });

      if (notifyUserId) {
        await tx.notification.create({
          data: {
            userId: notifyUserId,
            type: 'SYSTEM',
            title: notifyTitle,
            message: `New reply on "${ticket.subject}".`,
            region: ticket.region,
            data: { ticketId: id, channel: ticket.channel, url: notifyUrl },
          },
        });
      }

      return created;
    });

    if (isAdmin && actingAdminId) {
      const excerpt =
        parsed.data.content.length > 140
          ? `${parsed.data.content.slice(0, 140)}…`
          : parsed.data.content;
      await createAuditLog({
        action: 'TICKET_MESSAGE_SENT',
        adminId: actingAdminId,
        targetId: id,
        targetType: 'TICKET',
        details: buildRichAuditDetails({
          summary: `Replied to ${ticket.channel === 'ADMIN_INTERNAL' ? 'direct admin ticket' : 'customer support ticket'} "${ticket.subject}": "${excerpt}"`,
          entityName: ticket.subject,
          city: ticket.region ?? null,
          metadata: { channel: ticket.channel, newStatus: nextStatus },
        }),
        ipAddress: getClientIP(request),
      });
    }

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
      select: {
        id: true,
        userId: true,
        channel: true,
        targetAdminId: true,
        region: true,
        subject: true,
        status: true,
        priority: true,
        user: { select: { name: true, role: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    // Global Super Admin Deadlock-Breaking Override #1: Triage unrouted/misrouted customer ticket to a city
    if (parsed.data.action === 'triage_region') {
      if (!ctx.isGlobal) {
        return NextResponse.json(
          { error: 'Only Global Super Administrators can triage ticket regions' },
          { status: 403 }
        );
      }
      if (existing.channel !== TicketChannel.CUSTOMER_SUPPORT) {
        return NextResponse.json(
          { error: 'Region triage applies only to customer/partner/courier support tickets' },
          { status: 400 }
        );
      }
      const nextRegion = parsed.data.region?.trim();
      if (!nextRegion) {
        return NextResponse.json({ error: 'Target city/region is required for triage' }, { status: 400 });
      }

      const triaged = await prisma.supportTicket.update({
        where: { id },
        data: { region: nextRegion, status: existing.status === 'CLOSED' ? 'OPEN' : existing.status },
      });

      await notifyAreaAdminsOfNewTicket({
        ticketId: id,
        subject: existing.subject,
        region: nextRegion,
        senderName: existing.user?.name || 'User',
        senderRole: existing.user?.role || 'CUSTOMER',
      });

      await createAuditLog({
        action: 'TICKET_TRIAGED',
        adminId: ctx.adminId,
        adminScopeRegion: nextRegion,
        targetId: id,
        targetType: 'TICKET',
        details: buildRichAuditDetails({
          summary: `Triaged support ticket "${existing.subject}" from ${existing.region || 'Unassigned'} to city ${nextRegion}`,
          entityName: existing.subject,
          city: nextRegion,
          changes: [
            { field: 'region', label: 'Routed City', from: existing.region || null, to: nextRegion },
          ],
          metadata: { channel: existing.channel },
        }),
        ipAddress: getClientIP(request),
      });

      return NextResponse.json({ success: true, ticket: triaged });
    }

    // Global Super Admin Deadlock-Breaking Override #2: Reassign ADMIN_INTERNAL escalation whose recipient departed
    if (parsed.data.action === 'reassign_internal') {
      if (!ctx.isGlobal) {
        return NextResponse.json(
          { error: 'Only Global Super Administrators can reassign internal admin tickets' },
          { status: 403 }
        );
      }
      if (existing.channel !== TicketChannel.ADMIN_INTERNAL) {
        return NextResponse.json(
          { error: 'Internal reassignment applies only to ADMIN_INTERNAL tickets' },
          { status: 400 }
        );
      }
      const nextTargetId = parsed.data.targetAdminId?.trim();
      if (!nextTargetId) {
        return NextResponse.json({ error: 'Target admin ID is required' }, { status: 400 });
      }

      const nextTarget = await prisma.user.findUnique({
        where: { id: nextTargetId },
        select: { id: true, name: true, role: true, isActive: true },
      });
      if (!nextTarget || nextTarget.role !== 'ADMIN' || !nextTarget.isActive) {
        return NextResponse.json(
          { error: 'Target recipient must be an active administrator' },
          { status: 400 }
        );
      }

      const reassigned = await prisma.supportTicket.update({
        where: { id },
        data: { targetAdminId: nextTarget.id },
      });

      if (prisma.notification && typeof prisma.notification.create === 'function') {
        await prisma.notification.create({
          data: {
            userId: nextTarget.id,
            type: 'SYSTEM',
            title: 'Admin Escalation Reassigned to You',
            message: `Global Governance reassigned admin ticket "${existing.subject}" to you.`,
            data: { ticketId: id, channel: 'ADMIN_INTERNAL', url: `/admin/support?ticket=${id}` },
          },
        });
      }

      await createAuditLog({
        action: 'TICKET_TRIAGED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'TICKET',
        details: buildRichAuditDetails({
          summary: `Reassigned internal admin ticket "${existing.subject}" to ${nextTarget.name}`,
          entityName: existing.subject,
          changes: [
            {
              field: 'targetAdminId',
              label: 'Assigned Recipient',
              from: existing.targetAdminId,
              to: nextTarget.id,
            },
          ],
          metadata: { channel: existing.channel, newRecipientName: nextTarget.name },
        }),
        ipAddress: getClientIP(request),
      });

      return NextResponse.json({ success: true, ticket: reassigned });
    }

    if (existing.channel === TicketChannel.ADMIN_INTERNAL) {
      const isParticipant =
        existing.userId === ctx.adminId || existing.targetAdminId === ctx.adminId;
      if (!isParticipant) {
        return NextResponse.json(
          { error: 'Only the sender and the specifically addressed administrator may update this ticket' },
          { status: 403 }
        );
      }
    } else {
      if (ctx.isGlobal) {
        return NextResponse.json({ error: GLOBAL_READ_ONLY_ERROR }, { status: 403 });
      }
      if (!canAdminAccessCity(ctx, existing.region)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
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
    if (existing.channel === TicketChannel.CUSTOMER_SUPPORT) {
      updateData.handledByAdmin = { connect: { id: ctx.adminId } };
    }

    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: updateData,
    });

    if (status || priority) {
      const auditAction =
        status === 'RESOLVED'
          ? 'TICKET_RESOLVED'
          : status === 'CLOSED'
            ? 'TICKET_CLOSED'
            : 'TICKET_ASSIGNED';
      const ticketChanges = [
        ...(status && status !== existing.status
          ? [{ field: 'status', label: 'Ticket Status', from: existing.status, to: status }]
          : []),
        ...(priority && priority !== existing.priority
          ? [{ field: 'priority', label: 'Priority', from: existing.priority, to: priority }]
          : []),
      ];
      await createAuditLog({
        action: auditAction,
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'TICKET',
        details: buildRichAuditDetails({
          summary: `Updated ${existing.channel === 'ADMIN_INTERNAL' ? 'admin' : 'customer'} ticket "${ticket.subject}"${status ? ` status to ${status}` : ''}${priority ? ` (priority ${priority})` : ''}`,
          entityName: ticket.subject,
          city: existing.region ?? null,
          changes: ticketChanges,
          metadata: {
            channel: existing.channel,
            newStatus: status ?? ticket.status,
            priority: priority ?? ticket.priority,
          },
        }),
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
