// API Route: GET /api/admin/users/[id] - Get detailed user information for admin
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { id: userId } = await params;

    // Get user with detailed information
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        role: true,
        emailVerified: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        // Get order history
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            createdAt: true,
            isRescueOrder: true,
            restaurant: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
        // Get addresses
        addresses: {
          take: 5,
          select: {
            id: true,
            label: true,
            street: true,
            city: true,
            isDefault: true,
          },
        },
        // Get recent support tickets
        supportTickets: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            subject: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Calculate stats
    const totalOrders = await prisma.order.count({
      where: { customerId: userId },
    });

    const orderStats = await prisma.order.aggregate({
      where: { 
        customerId: userId,
        paymentStatus: 'COMPLETED',
      },
      _sum: { total: true },
      _count: true,
    });

    return NextResponse.json({
      user: {
        ...user,
        stats: {
          totalOrders,
          completedOrders: orderStats._count,
          totalSpent: orderStats._sum.total || 0,
        },
      },
    });

  } catch (error) {
    console.error('Fetch user details error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch user details' },
      { status: 500 }
    );
  }
}
