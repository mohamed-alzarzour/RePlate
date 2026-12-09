// Admin Audit Logs API - Pyramid-scoped (GLOBAL -> REGION -> CITY) read-only viewer
import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin } from '@/lib/admin-auth';
import {
  getVisibleAdminsForFilter,
  getVisibleLogAdminIds,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '50', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50;

    const action = searchParams.get('action')?.trim() || undefined;
    const targetType = searchParams.get('targetType')?.trim() || undefined;
    const q = searchParams.get('q')?.trim() || undefined;
    const fromParam = searchParams.get('from')?.trim() || undefined;
    const toParam = searchParams.get('to')?.trim() || undefined;
    const adminIdParam = searchParams.get('adminId')?.trim() || undefined;

    // Fetch admin hierarchy nodes to enforce 3-tier pyramid log visibility
    const rawAdmins =
      (await prisma.user.findMany({
        where: { role: 'ADMIN' },
        select: {
          id: true,
          name: true,
          email: true,
          employeeNumber: true,
          adminTier: true,
          adminScopeRegion: true,
          supervisorId: true,
          adminJurisdiction: true,
        },
      })) || [];

    const allAdmins: AdminHierarchyNode[] = rawAdmins;
    const callerTier = resolveAdminTier({
      adminTier: ctx.adminTier,
      adminJurisdiction: ctx.adminJurisdiction,
      isGlobal: ctx.isGlobal,
    });

    const callerFromList = allAdmins.find((a) => a.id === ctx.adminId);
    const callerNode: AdminHierarchyNode = callerFromList ?? {
      id: ctx.adminId,
      name: 'Current Admin',
      email: '',
      adminTier: callerTier,
      adminScopeRegion: ctx.adminScopeRegion ?? null,
      supervisorId: ctx.supervisorId ?? null,
      adminJurisdiction: ctx.adminJurisdiction || [],
    };

    const allowedAdminIds = getVisibleLogAdminIds(callerNode, allAdmins);

    // Strictly reject explicit requests for another admin's logs outside caller's pyramid scope
    if (adminIdParam && allowedAdminIds !== null && !allowedAdminIds.includes(adminIdParam)) {
      return NextResponse.json(
        { error: 'You are not authorized to view audit logs for this administrator' },
        { status: 403 }
      );
    }

    const where: Prisma.AuditLogWhereInput = {};
    if (adminIdParam) {
      where.adminId = adminIdParam;
    } else if (allowedAdminIds !== null) {
      where.adminId = { in: allowedAdminIds };
    }

    if (action) where.action = action;
    if (targetType) where.targetType = targetType;

    if (fromParam || toParam) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (fromParam) {
        const d = new Date(fromParam);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(0, 0, 0, 0);
          createdAt.gte = d;
        }
      }
      if (toParam) {
        const d = new Date(toParam);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          createdAt.lte = d;
        }
      }
      if (createdAt.gte || createdAt.lte) {
        where.createdAt = createdAt;
      }
    }

    if (q) {
      where.OR = [
        { action: { contains: q, mode: 'insensitive' } },
        { targetId: { contains: q, mode: 'insensitive' } },
        { targetType: { contains: q, mode: 'insensitive' } },
        { admin: { name: { contains: q, mode: 'insensitive' } } },
        { admin: { email: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          admin: {
            select: {
              id: true,
              name: true,
              email: true,
              employeeNumber: true,
              adminTier: true,
              adminScopeRegion: true,
              adminJurisdiction: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    const visibleAdmins = getVisibleAdminsForFilter(callerNode, allAdmins);

    return NextResponse.json({
      logs,
      scope: {
        tier: callerTier,
        currentAdminId: ctx.adminId,
        scopeRegion: callerNode.adminScopeRegion ?? null,
        jurisdictions: callerNode.adminJurisdiction ?? [],
        subordinateCount:
          allowedAdminIds === null
            ? Math.max(0, allAdmins.length - 1)
            : Math.max(0, allowedAdminIds.length - 1),
      },
      visibleAdmins: visibleAdmins.map((a) => ({
        id: a.id,
        name: a.name,
        email: a.email,
        employeeNumber: a.employeeNumber ?? null,
        tier: a.effectiveTier,
        adminScopeRegion: a.adminScopeRegion ?? null,
        adminJurisdiction: a.adminJurisdiction ?? [],
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[AuditLogs GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 });
  }
}
