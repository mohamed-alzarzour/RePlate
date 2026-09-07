import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: true, adminJurisdiction: true }
    });

    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const adminJurisdiction = user.adminJurisdiction || [];
    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { adminJurisdiction: true }
    });
    const allCoveredRegions = Array.from(new Set(allAdmins.flatMap(a => a.adminJurisdiction)));

    const regionFilter = adminJurisdiction.length > 0 ? {
      OR: [
        { targetCity: { in: adminJurisdiction } },
        { targetCity: { notIn: allCoveredRegions } }
      ]
    } : {};

    // Admins see requests that are either unassigned or assigned to them, AND within their region
    const requests = await prisma.modificationRequest.findMany({
      where: { 
        status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        ...regionFilter,
        OR: [
          { assignedAdminId: null },
          { assignedAdminId: session.user.id }
        ]
      },
      include: {
        restaurant: {
          select: { name: true, owner: { select: { email: true } } }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return NextResponse.json({ requests });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}
