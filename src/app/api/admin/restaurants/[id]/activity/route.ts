// Admin-Only API Route: GET /api/admin/restaurants/[id]/activity
// Returns comprehensive, paginated (20/page) & day-navigable Restaurant Partner activity logs
// combining PortalActivityLog + ModificationRequest history + Restaurant AuditLog entries.
// Strictly visible to City Admins (own cities), Regional Admins (their region), and Global Super Admins.
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, canAdminAccessCity } from '@/lib/admin-auth';
import {
  DEFAULT_LOG_PAGE_SIZE,
  paginateTimelineEntries,
  parseLogQueryParams,
} from '@/lib/log-pagination';

interface FieldChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
}

interface UnifiedRestaurantLogEntry {
  id: string;
  category: 'PARTNER_PORTAL' | 'MOD_REQUEST' | 'ADMIN_AUDIT';
  actorRole: string;
  action: string;
  summary: string;
  orderId: string | null;
  city: string | null;
  changes: FieldChange[];
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

function extractChanges(obj: Record<string, unknown> | null): FieldChange[] {
  if (!obj || !Array.isArray(obj.changes)) return [];
  return obj.changes
    .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
    .map((c) => ({
      field: String(c.field ?? 'field'),
      label: String(c.label ?? c.field ?? 'Field'),
      from: c.from ?? null,
      to: c.to ?? null,
    }));
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { id: restaurantId } = await params;
    const actionFilter = request.nextUrl.searchParams.get('action')?.trim() || '';
    const categoryFilter = (request.nextUrl.searchParams.get('category') || 'ALL')
      .trim()
      .toUpperCase();
    const logQuery = parseLogQueryParams(request.nextUrl.searchParams, {
      defaultLimit: DEFAULT_LOG_PAGE_SIZE,
    });

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true,
        name: true,
        city: true,
        slug: true,
        autoOpenEnabled: true,
        manualOpenDate: true,
        closedEarlyUntil: true,
        owner: { select: { id: true, name: true, email: true } },
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (!ctx.isGlobal && !canAdminAccessCity(ctx, restaurant.city)) {
      return NextResponse.json(
        { error: 'Forbidden — This restaurant operates outside your administrative area' },
        { status: 403 }
      );
    }

    const portalLogs = await prisma.portalActivityLog.findMany({
      where: {
        restaurantId,
        ...(actionFilter ? { action: actionFilter } : {}),
      },
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    const combined: UnifiedRestaurantLogEntry[] = (Array.isArray(portalLogs) ? portalLogs : []).map(
      (l) => {
        const detailObj =
          l.details && typeof l.details === 'object' && !Array.isArray(l.details)
            ? (l.details as Record<string, unknown>)
            : null;
        return {
          id: l.id,
          category: 'PARTNER_PORTAL',
          actorRole: l.actorRole,
          action: l.action,
          summary: l.summary,
          orderId: l.orderId,
          city: l.city,
          changes: extractChanges(detailObj),
          metadata: detailObj,
          ipAddress: typeof detailObj?.ipAddress === 'string' ? detailObj.ipAddress : null,
          createdAt: l.createdAt.toISOString(),
          actor: l.actor,
        };
      }
    );

    // Safely merge restaurant modification requests (including exact proposed/original diffs)
    const modDelegate = (
      prisma as unknown as {
        modificationRequest?: {
          findMany?: (args: {
            where: { restaurantId: string };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              type: string;
              status: string;
              data: unknown;
              originalData: unknown;
              adminNote: string | null;
              createdAt: Date;
              updatedAt: Date;
            }>
          >;
        };
      }
    ).modificationRequest;

    const rawMods =
      !actionFilter && modDelegate && typeof modDelegate.findMany === 'function'
        ? await modDelegate.findMany({
            where: { restaurantId },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : [];
    const mods = Array.isArray(rawMods) ? rawMods : [];
    const modIds = mods.map((m) => m.id);

    for (const mod of mods) {
      const dataObj =
        mod.data && typeof mod.data === 'object' && !Array.isArray(mod.data)
          ? (mod.data as Record<string, unknown>)
          : {};
      const origObj =
        mod.originalData && typeof mod.originalData === 'object' && !Array.isArray(mod.originalData)
          ? (mod.originalData as Record<string, unknown>)
          : {};
      const modChanges: FieldChange[] = Object.keys(dataObj)
        .slice(0, 8)
        .map((k) => ({
          field: k,
          label: k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
          from: origObj[k] ?? null,
          to: dataObj[k] ?? null,
        }));
      const fieldsText = Object.keys(dataObj).join(', ') || mod.type;
      combined.push({
        id: `mod-${mod.id}`,
        category: 'MOD_REQUEST',
        actorRole: 'RESTAURANT_OWNER',
        action: `MOD_REQUEST_${mod.status}`,
        summary: `${mod.type.replace(/_/g, ' ')} request (${mod.status}) — fields: ${fieldsText}${mod.adminNote ? ` · Admin note: "${mod.adminNote}"` : ''}`,
        orderId: null,
        city: restaurant.city,
        changes: modChanges,
        metadata: { modificationId: mod.id, type: mod.type, status: mod.status },
        ipAddress: null,
        createdAt: mod.updatedAt.toISOString(),
        actor: {
          id: restaurant.owner.id,
          name: restaurant.owner.name,
          email: restaurant.owner.email,
          role: 'RESTAURANT_OWNER',
        },
      });
    }

    // Safely merge admin audit logs targeting this restaurant or its modification requests
    const auditDelegate = (
      prisma as unknown as {
        auditLog?: {
          findMany?: (args: {
            where: Record<string, unknown>;
            include: { admin: { select: { id: true; name: true; email: true } } };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              action: string;
              details: unknown;
              ipAddress: string | null;
              createdAt: Date;
              admin: { id: string; name: string; email: string };
            }>
          >;
        };
      }
    ).auditLog;

    const rawAudits =
      !actionFilter && auditDelegate && typeof auditDelegate.findMany === 'function'
        ? await auditDelegate.findMany({
            where: {
              OR: [
                { targetId: restaurantId, targetType: 'RESTAURANT' },
                ...(modIds.length > 0
                  ? [{ targetId: { in: modIds }, targetType: 'MOD_REQUEST' }]
                  : []),
              ],
            },
            include: { admin: { select: { id: true, name: true, email: true } } },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : [];
    const audits = Array.isArray(rawAudits) ? rawAudits : [];

    for (const a of audits) {
      const detailObj =
        a.details && typeof a.details === 'object' && !Array.isArray(a.details)
          ? (a.details as Record<string, unknown>)
          : null;
      const summary =
        typeof detailObj?.summary === 'string' && detailObj.summary.trim().length > 0
          ? detailObj.summary.trim()
          : `${a.action.replace(/_/g, ' ')} performed by ${a.admin.name}`;
      const reason =
        typeof detailObj?.reason === 'string' && detailObj.reason.trim().length > 0
          ? ` · Note: ${detailObj.reason.trim()}`
          : '';
      combined.push({
        id: `audit-${a.id}`,
        category: 'ADMIN_AUDIT',
        actorRole: 'ADMIN',
        action: a.action,
        summary: `${summary}${reason}`,
        orderId: null,
        city: restaurant.city,
        changes: extractChanges(detailObj),
        metadata: detailObj,
        ipAddress: a.ipAddress,
        createdAt: a.createdAt.toISOString(),
        actor: {
          id: a.admin.id,
          name: a.admin.name,
          email: a.admin.email,
          role: 'ADMIN',
        },
      });
    }

    combined.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const categoryCounts = {
      ALL: combined.length,
      PARTNER_PORTAL: combined.filter((l) => l.category === 'PARTNER_PORTAL').length,
      MOD_REQUEST: combined.filter((l) => l.category === 'MOD_REQUEST').length,
      ADMIN_AUDIT: combined.filter((l) => l.category === 'ADMIN_AUDIT').length,
    };

    const categoryFiltered =
      categoryFilter === 'ALL'
        ? combined
        : combined.filter((l) => l.category === categoryFilter);

    const paginated = paginateTimelineEntries(categoryFiltered, {
      getTimestamp: (entry) => entry.createdAt,
      getSearchText: (entry) =>
        `${entry.action} ${entry.summary} ${entry.actor.name} ${entry.actor.email} ${entry.orderId || ''}`,
      query: logQuery,
    });

    return NextResponse.json({
      success: true,
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        city: restaurant.city,
        slug: restaurant.slug,
        autoOpenEnabled: restaurant.autoOpenEnabled,
        manualOpenDate: restaurant.manualOpenDate,
        closedEarlyUntil: restaurant.closedEarlyUntil
          ? restaurant.closedEarlyUntil.toISOString()
          : null,
        owner: restaurant.owner,
      },
      logs: paginated.items,
      pagination: paginated.pagination,
      availableDays: paginated.availableDays,
      categoryCounts,
      activeDate: paginated.window.activeDate,
      activeRange: paginated.window.activeRange,
    });
  } catch (error) {
    console.error(
      '[AdminRestaurantActivity GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json(
      { error: 'Failed to load restaurant partner activity logs' },
      { status: 500 }
    );
  }
}
