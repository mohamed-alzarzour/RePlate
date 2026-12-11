// API Route: GET /api/admin/support/recipients
// Returns the exact higher-tier Regional and/or Super Admins the calling admin may explicitly address.
import { NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin } from '@/lib/admin-auth';
import {
  getEligibleSupportRecipients,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

export async function GET() {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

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
      orderBy: { name: 'asc' },
    });

    const callerNode: AdminHierarchyNode = {
      id: ctx.adminId,
      name: '',
      email: '',
      adminTier: ctx.adminTier,
      adminScopeRegion: ctx.adminScopeRegion,
      supervisorId: ctx.supervisorId,
      adminJurisdiction: ctx.adminJurisdiction,
      isActive: true,
    };

    const { regionalAdmins, superAdmins, cityAdmins } = getEligibleSupportRecipients(callerNode, allAdmins);

    return NextResponse.json({
      callerTier: ctx.adminTier,
      regionalAdmins,
      superAdmins,
      cityAdmins,
    });
  } catch (error) {
    console.error(
      '[AdminSupportRecipients GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to load admin recipients' }, { status: 500 });
  }
}
