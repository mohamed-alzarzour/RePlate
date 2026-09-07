import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const user = await prisma.user.findUnique({ where: { id: session.user.id } });
    
    if (user?.role !== 'ADMIN') {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const where: any = {};
    if (user.role === 'ADMIN') {
        where.adminId = user.id; // Only see own actions
    }

    const logs = await prisma.auditLog.findMany({
        where,
        include: {
            admin: {
                select: { name: true, email: true }
            }
        },
        orderBy: { createdAt: 'desc' },
        take: 100 // Limit for performance
    });

    return NextResponse.json({ logs });

  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch logs' }, { status: 500 });
  }
}
