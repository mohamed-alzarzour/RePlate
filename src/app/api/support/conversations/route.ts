// API Route: Support Conversations - Create and manage support chats
// Consolidated to use SupportTicket + TicketMessage (SupportConversation model removed)
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const createConversationSchema = z.object({
  issueType: z.enum(['ACCOUNT', 'ORDER', 'PAYMENT', 'COUPON', 'OTHER']),
  subject: z.string().min(1).max(200).optional(),
  initialMessage: z.string().min(1, 'Please describe your issue').max(2000),
  userId: z.string().optional(), // For admin starting chat with user
});

// GET - List support tickets (replaces old conversation listing)
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'OPEN';
    const isAdmin = session.user.role === 'ADMIN';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};
    
    if (isAdmin) {
      if (status !== 'ALL') {
        where.status = status;
      }
    } else {
      where.userId = session.user.id;
      if (status !== 'ALL') {
        where.status = status;
      }
    }

    const tickets = await prisma.supportTicket.findMany({
      where,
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
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        _count: {
          select: { messages: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    });

    // Map to conversation-like format for backward compatibility
    const conversations = tickets.map(t => ({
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
    console.error('Fetch conversations error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch conversations' },
      { status: 500 }
    );
  }
}

// POST - Create new support ticket with initial message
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

    const { issueType, subject, initialMessage, userId } = validated.data;
    const isAdmin = session.user.role === 'ADMIN';

    // Determine the user for this ticket
    const ticketUserId = isAdmin && userId ? userId : session.user.id;

    // Determine region from user's address or related order
    let region: string | null = null;
    const userAddress = await prisma.address.findFirst({
      where: { userId: ticketUserId },
      select: { city: true },
    });
    if (userAddress) {
      region = userAddress.city;
    } else {
      const userRestaurant = await prisma.restaurant.findFirst({
        where: { ownerId: ticketUserId },
        select: { city: true },
      });
      if (userRestaurant) {
        region = userRestaurant.city;
      }
    }

    // Create support ticket with initial message
    const ticket = await prisma.supportTicket.create({
      data: {
        userId: ticketUserId,
        subject: subject || `${issueType} Issue`,
        status: 'OPEN',
        priority: 'MEDIUM',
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
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return NextResponse.json({ 
      success: true, 
      ticket,
    }, { status: 201 });

  } catch (error) {
    console.error('Create conversation error:', error);
    return NextResponse.json(
      { error: 'Failed to create conversation' },
      { status: 500 }
    );
  }
}
