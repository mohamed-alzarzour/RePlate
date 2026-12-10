// API Route: POST /api/admin/support/internal
// Allows City or Regional Admins to open a targeted ADMIN_INTERNAL support ticket addressed
// specifically to a selected Regional Admin or Super Admin (never random routing).
import { NextRequest, NextResponse } from 'next/server';
import { TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin } from '@/lib/admin-auth';
import {
  canAdminTargetRecipient,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const createInternalTicketSchema = z.object({
  targetAdminId: z.string().trim().min(1, 'Please select a specific administrator to contact'),
  subject: z
    .string()
    .trim()
    .min(2, 'Subject must be at least 2 characters')
    .max(200, 'Subject must be 200 characters or fewer'),
  message: z
    .string()
    .trim()
    .min(3, 'Message must be at least 3 characters')
    .max(2000, 'Message must be 2000 characters or fewer'),
  priority: z.nativeEnum(TicketPriority).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    if (ctx.isGlobal) {
      return NextResponse.json(
        { error: 'Super Admins sit at the top of the support hierarchy and respond to incoming admin tickets.' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = createInternalTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid internal support ticket data' },
        { status: 400 }
      );
    }

    const { targetAdminId, subject, message, priority } = parsed.data;

    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN', isActive: true },
      select: {
        id: true,
        name: true,
        surname: true,
        email: true,
        employeeNumber: true,
        department: true,
        jobTitle: true,
        adminTier: true,
        adminScopeRegion: true,
        supervisorId: true,
        adminJurisdiction: true,
        isActive: true,
      },
    });

    const callerRecord = allAdmins.find((a) => a.id === ctx.adminId);
    const callerNode: AdminHierarchyNode = callerRecord ?? {
      id: ctx.adminId,
      name: 'Administrator',
      email: '',
      adminTier: ctx.adminTier,
      adminScopeRegion: ctx.adminScopeRegion,
      supervisorId: ctx.supervisorId,
      adminJurisdiction: ctx.adminJurisdiction,
      isActive: true,
    };

    const targetNode = allAdmins.find((a) => a.id === targetAdminId);
    if (!targetNode || !canAdminTargetRecipient(callerNode, targetNode, allAdmins)) {
      return NextResponse.json(
        { error: 'You are not authorized to send an internal support ticket to that administrator' },
        { status: 403 }
      );
    }

    const senderRegion =
      ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null;

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: ctx.adminId,
        targetAdminId: targetNode.id,
        channel: 'ADMIN_INTERNAL',
        subject,
        priority: priority ?? TicketPriority.MEDIUM,
        status: TicketStatus.OPEN,
        region: senderRegion,
        messages: {
          create: {
            senderId: ctx.adminId,
            content: message,
            isFromAdmin: true,
          },
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatar: true,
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
            employeeNumber: true,
            adminTier: true,
            adminScopeRegion: true,
            jobTitle: true,
          },
        },
        messages: {
          include: {
            sender: { select: { id: true, name: true, avatar: true, role: true } },
          },
        },
      },
    });

    await prisma.notification.create({
      data: {
        userId: targetNode.id,
        type: 'SYSTEM',
        title: 'Direct Admin Support Request',
        message: `${callerNode.name} (${ctx.adminTier === 'REGION' ? ctx.adminScopeRegion || 'Region' : ctx.adminJurisdiction.join(', ')}) sent you: "${subject}".`,
        region: senderRegion,
        data: {
          ticketId: ticket.id,
          channel: 'ADMIN_INTERNAL',
          url: `/admin/support?ticket=${ticket.id}`,
        },
      },
    });

    await createAuditLog({
      action: 'TICKET_ESCALATED',
      adminId: ctx.adminId,
      targetId: ticket.id,
      targetType: 'TICKET',
      details: buildRichAuditDetails({
        summary: `Sent direct admin support ticket "${subject}" to ${targetNode.name} (${targetNode.adminTier === 'GLOBAL' ? 'Super Admin' : 'Regional Admin'})`,
        entityName: subject,
        city: senderRegion,
        metadata: {
          channel: 'ADMIN_INTERNAL',
          targetAdminId: targetNode.id,
          targetAdminName: targetNode.name,
          priority: priority ?? TicketPriority.MEDIUM,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error(
      '[AdminInternalSupport POST] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to create admin support request' }, { status: 500 });
  }
}
