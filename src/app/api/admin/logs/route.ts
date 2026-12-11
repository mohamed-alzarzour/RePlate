// Admin Audit Logs API - Pyramid-scoped (GLOBAL -> REGION -> CITY) read-only viewer
import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, expandCityMatchers } from '@/lib/admin-auth';
import {
  getEffectiveAdminCities,
  getVisibleAdminsForFilter,
  getVisibleLogAdminIds,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import {
  DEFAULT_LOG_PAGE_SIZE,
  buildDayBuckets,
  buildPaginationMeta,
  parseLogQueryParams,
  resolveLogDateWindow,
} from '@/lib/log-pagination';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const parsedQuery = parseLogQueryParams(searchParams, {
      defaultLimit: DEFAULT_LOG_PAGE_SIZE,
    });
    const { page, limit } = parsedQuery;

    const action = searchParams.get('action')?.trim() || undefined;
    const targetType = searchParams.get('targetType')?.trim() || undefined;
    const q = parsedQuery.q || undefined;
    const adminIdParam = searchParams.get('adminId')?.trim() || undefined;
    const dateWindow = resolveLogDateWindow(parsedQuery);

    // Fetch admin hierarchy nodes (including inactive admins) to enforce 3-tier pyramid log visibility
    const rawAdmins =
      (await prisma.user.findMany({
        where: { role: 'ADMIN' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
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
    const rawRegionCities =
      callerTier === 'REGION'
        ? [
            ...getEffectiveAdminCities(callerNode, allAdmins, 'region'),
            ...(callerNode.adminScopeRegion ? [callerNode.adminScopeRegion] : []),
          ]
        : [];
    const regionHistoryMatchers =
      rawRegionCities.length > 0
        ? typeof expandCityMatchers === 'function'
          ? expandCityMatchers(rawRegionCities)
          : Array.from(new Set(rawRegionCities))
        : [];

    // Strictly reject explicit requests for another admin's logs outside caller's pyramid scope
    if (adminIdParam && allowedAdminIds !== null && !allowedAdminIds.includes(adminIdParam)) {
      if (callerTier !== 'REGION' || regionHistoryMatchers.length === 0) {
        return NextResponse.json(
          { error: 'You are not authorized to view audit logs for this administrator' },
          { status: 403 }
        );
      }
      // For Regional Admins, allow inspecting a revoked former subordinate strictly scoped to their region logs
      const isCurrentActiveAdmin = allAdmins.some((a) => a.id === adminIdParam);
      if (isCurrentActiveAdmin) {
        return NextResponse.json(
          { error: 'You are not authorized to view audit logs for this administrator' },
          { status: 403 }
        );
      }
    }

    const scopeClauses: Prisma.AuditLogWhereInput[] = [];
    if (adminIdParam) {
      if (
        callerTier === 'REGION' &&
        allowedAdminIds !== null &&
        !allowedAdminIds.includes(adminIdParam)
      ) {
        scopeClauses.push({
          adminId: adminIdParam,
          OR: regionHistoryMatchers.map((m) => ({
            adminScopeRegion: { equals: m, mode: 'insensitive' as const },
          })),
        });
      } else {
        scopeClauses.push({ adminId: adminIdParam });
      }
    } else if (allowedAdminIds !== null) {
      if (callerTier === 'REGION' && regionHistoryMatchers.length > 0) {
        // Preserve historical audit logs of revoked subordinate City Admins via AuditLog.adminScopeRegion
        scopeClauses.push({
          OR: [
            { adminId: { in: allowedAdminIds } },
            ...regionHistoryMatchers.map((m) => ({
              adminScopeRegion: { equals: m, mode: 'insensitive' as const },
            })),
          ],
        });
      } else {
        scopeClauses.push({ adminId: { in: allowedAdminIds } });
      }
    }

    const where: Prisma.AuditLogWhereInput =
      scopeClauses.length === 1 ? { ...scopeClauses[0] } : scopeClauses.length > 1 ? { AND: scopeClauses } : {};

    if (action) where.action = action;
    if (targetType) where.targetType = targetType;

    if (q) {
      const searchOr: Prisma.AuditLogWhereInput = {
        OR: [
          { action: { contains: q, mode: 'insensitive' } },
          { targetId: { contains: q, mode: 'insensitive' } },
          { targetType: { contains: q, mode: 'insensitive' } },
          { admin: { name: { contains: q, mode: 'insensitive' } } },
          { admin: { email: { contains: q, mode: 'insensitive' } } },
        ],
      };
      if (where.OR) {
        where.AND = [...(Array.isArray(where.AND) ? where.AND : []), { OR: where.OR }, searchOr];
        delete where.OR;
      } else {
        where.OR = searchOr.OR;
      }
    }

    const whereWithoutDate: Prisma.AuditLogWhereInput = { ...where };

    if (dateWindow.gte || dateWindow.lte) {
      where.createdAt = {
        ...(dateWindow.gte ? { gte: dateWindow.gte } : {}),
        ...(dateWindow.lte ? { lte: dateWindow.lte } : {}),
      };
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
              role: true,
              isActive: true,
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

    // Compute Day-by-Day history buckets across matching scope (after primary query so test mocks stay deterministic)
    let availableDays = buildDayBuckets(
      (logs || []).map((l) => l.createdAt),
      limit
    );
    try {
      const dayRows = await prisma.auditLog.findMany({
        where: whereWithoutDate,
        select: { createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 2000,
      });
      if (Array.isArray(dayRows) && dayRows.length > 0) {
        availableDays = buildDayBuckets(
          dayRows.map((r) => r.createdAt),
          limit
        );
      }
    } catch {
      // Fallback already built from current page logs
    }

    const visibleAdmins = getVisibleAdminsForFilter(callerNode, allAdmins);
    const visibleAdminMap = new Map(
      visibleAdmins.map((a) => [
        a.id,
        {
          id: a.id,
          name: a.name,
          email: a.email,
          employeeNumber: a.employeeNumber ?? null,
          tier: a.effectiveTier,
          adminScopeRegion: a.adminScopeRegion ?? null,
          adminJurisdiction: a.adminJurisdiction ?? [],
          isActive: a.isActive !== false,
          isRevoked: false,
        },
      ])
    );

    // Include historical revoked admins encountered in scoped logs so filters never lose former staff
    for (const log of logs) {
      const adm = log.admin as
        | {
            id: string;
            name: string;
            email: string;
            role?: string;
            isActive?: boolean;
            employeeNumber?: string | null;
            adminTier?: string | null;
            adminScopeRegion?: string | null;
            adminJurisdiction?: string[];
          }
        | undefined;
      if (adm && !visibleAdminMap.has(adm.id)) {
        visibleAdminMap.set(adm.id, {
          id: adm.id,
          name: adm.name,
          email: adm.email,
          employeeNumber: adm.employeeNumber ?? null,
          tier: resolveAdminTier(adm),
          adminScopeRegion: adm.adminScopeRegion ?? null,
          adminJurisdiction: adm.adminJurisdiction ?? [],
          isActive: adm.isActive !== false,
          isRevoked: adm.role !== 'ADMIN',
        });
      }
    }

    const pagination = buildPaginationMeta(page, limit, total);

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
      visibleAdmins: Array.from(visibleAdminMap.values()),
      pagination,
      availableDays,
      activeDate: dateWindow.activeDate,
      activeRange: dateWindow.activeRange,
    });
  } catch (error) {
    console.error('[AuditLogs GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 });
  }
}
