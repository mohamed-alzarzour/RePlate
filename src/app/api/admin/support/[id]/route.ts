// Support Ticket Detail API - Get ticket and add messages
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';

// GET - Get single ticket with all messages
export async function GET(
  request: NextRequest,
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
          },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            ticket: false,
            sender: {
              select: {
                id: true,
                name: true,
                avatar: true,
                role: true,
              }
            }
          },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    // Check access - admin can see all, users can only see their own
    if (session.user.role !== 'ADMIN' && ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({ ticket });

  } catch (error) {
    console.error('Fetch ticket error:', error);
    return NextResponse.json({ error: 'Failed to fetch ticket' }, { status: 500 });
  }
}

// POST - Add message to ticket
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
    const { content } = body;

    if (!content) {
      return NextResponse.json({ error: 'Message content required' }, { status: 400 });
    }

    // Verify ticket exists and user has access
    const ticket = await prisma.supportTicket.findUnique({
      where: { id },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (session.user.role !== 'ADMIN' && ticket.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const isAdmin = session.user.role === 'ADMIN';

    // Create message and update ticket status
    const message = await prisma.ticketMessage.create({
      data: {
        ticketId: id,
        senderId: session.user.id,
        content,
        isFromAdmin: isAdmin,
      },
    });

    // Update ticket status based on who replied
    await prisma.supportTicket.update({
      where: { id },
      data: {
        status: isAdmin ? 'WAITING_CUSTOMER' : 'OPEN',
        updatedAt: new Date(),
      },
    });

    return NextResponse.json({ success: true, message });

  } catch (error) {
    console.error('Add message error:', error);
    return NextResponse.json({ error: 'Failed to add message' }, { status: 500 });
  }
}

// PATCH - Update ticket status
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { status, priority } = body;

    const updateData: Record<string, unknown> = {};
    if (status) updateData.status = status;
    if (priority) updateData.priority = priority;
    if (status === 'RESOLVED' || status === 'CLOSED') {
      updateData.closedAt = new Date();
    }

    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: updateData,
    });

    // Audit log for status changes
    if (status) {
      const auditAction = status === 'RESOLVED' ? 'TICKET_RESOLVED' : status === 'CLOSED' ? 'TICKET_CLOSED' : 'TICKET_ASSIGNED';
      await createAuditLog({
        action: auditAction,
        adminId: session.user.id,
        targetId: id,
        targetType: 'TICKET',
        details: { newStatus: status, subject: ticket.subject },
        ipAddress: getClientIP(request.headers),
      });
    }

    return NextResponse.json({ success: true, ticket });

  } catch (error) {
    console.error('Update ticket error:', error);
    return NextResponse.json({ error: 'Failed to update ticket' }, { status: 500 });
  }
}
