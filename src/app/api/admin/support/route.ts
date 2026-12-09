// Support Tickets API - Admin list (jurisdiction-scoped) & authenticated creation
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, buildScopedTicketWhere } from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';

const VALID_STATUSES = new Set<string>(Object.values(TicketStatus));

const createTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Subject must be at least 3 characters').max(200),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(2000),
  orderId: z.string().trim().optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get('status')?.trim();
    const statusFilter: Prisma.SupportTicketWhereInput =
      rawStatus && rawStatus !== 'ALL' && VALID_STATUSES.has(rawStatus)
        ? { status: rawStatus as TicketStatus }
        : {};

    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '20', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 20;

    const where = andWhere(statusFilter, buildScopedTicketWhere(ctx));

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: {
            select: { id: true, name: true, email: true, avatar: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    return NextResponse.json({
      tickets,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[AdminSupport GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch tickets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid ticket data' },
        { status: 400 }
      );
    }

    let verifiedOrderId: string | undefined;
    if (parsed.data.orderId) {
      const order = await prisma.order.findFirst({
        where: { id: parsed.data.orderId, customerId: session.user.id },
        select: { id: true },
      });
      if (!order) {
        return NextResponse.json({ error: 'Order not found on your account' }, { status: 400 });
      }
      verifiedOrderId = order.id;
    }

    const address = await prisma.address.findFirst({
      where: { userId: session.user.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      select: { city: true },
    });

    // Only admins can explicitly override ticket priority above MEDIUM
    const effectivePriority =
      session.user.role === 'ADMIN' && parsed.data.priority
        ? parsed.data.priority
        : TicketPriority.MEDIUM;

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: session.user.id,
        subject: parsed.data.subject,
        priority: effectivePriority,
        status: TicketStatus.OPEN,
        orderId: verifiedOrderId,
        region: address?.city ?? null,
        messages: {
          create: {
            senderId: session.user.id,
            content: parsed.data.message,
            isFromAdmin: session.user.role === 'ADMIN',
          },
        },
      },
      include: {
        messages: {
          include: {
            sender: { select: { id: true, name: true, avatar: true, role: true } },
          },
        },
      },
    });

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error('[AdminSupport POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create ticket' }, { status: 500 });
  }
}
