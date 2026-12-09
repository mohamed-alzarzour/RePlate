import { NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, buildScopedModRequestWhere } from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';

export async function GET() {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const regionFilter = buildScopedModRequestWhere(ctx);
    const assignmentFilter = ctx.isGlobal
      ? {}
      : {
          OR: [{ assignedAdminId: null }, { assignedAdminId: ctx.adminId }],
        };

    // Safely combine status, regionFilter, and assignmentFilter via AND so nested OR keys never overwrite each other
    const requests = await prisma.modificationRequest.findMany({
      where: andWhere(
        { status: { in: ['PENDING', 'CHANGES_REQUESTED'] } },
        regionFilter,
        assignmentFilter
      ),
      include: {
        restaurant: {
          select: { name: true, city: true, owner: { select: { email: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ requests });
  } catch (error) {
    console.error('[ModRequests GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}
