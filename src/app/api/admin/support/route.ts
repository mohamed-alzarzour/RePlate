// Support Tickets API - Role-aware Admin Support Hub (Targeted ADMIN_INTERNAL & Area-Scoped CUSTOMER_SUPPORT)
import { NextRequest, NextResponse } from 'next/server';
import { Prisma, TicketChannel, TicketPriority, TicketStatus } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  parseAdminScopeMode,
  expandCityMatchers,
  canAdminAccessCity,
  buildScopedCustomerTicketWhere,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';
import {
  getEffectiveAdminCities,
  isSubordinateCityAdmin,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import {
  resolveSupportTicketContext,
  notifyAreaAdminsOfNewTicket,
} from '@/lib/services/support-routing';

const VALID_STATUSES = new Set<string>(Object.values(TicketStatus));

const createTicketSchema = z.object({
  subject: z.string().trim().min(2, 'Subject must be at least 2 characters').max(200),
  message: z.string().trim().min(3, 'Message must be at least 3 characters').max(2000),
  orderId: z.string().trim().optional(),
  restaurantId: z.string().trim().optional(),
  city: z.string().trim().max(100).optional(),
  priority: z.nativeEnum(TicketPriority).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const rawChannel = searchParams.get('channel')?.trim().toUpperCase();
    // Super Admins default to their ADMIN_INTERNAL inbox; Regional/City Admins default to CUSTOMER_SUPPORT
    const channel: TicketChannel =
      rawChannel === 'ADMIN_INTERNAL'
        ? TicketChannel.ADMIN_INTERNAL
        : rawChannel === 'CUSTOMER_SUPPORT'
          ? TicketChannel.CUSTOMER_SUPPORT
          : ctx.isGlobal
            ? TicketChannel.ADMIN_INTERNAL
            : TicketChannel.CUSTOMER_SUPPORT;

    const rawBox = (searchParams.get('box') || '').trim().toLowerCase();
    const scopeMode = parseAdminScopeMode(searchParams.get('scope'));
    const rawStatus = searchParams.get('status')?.trim();
    const filterAdminId = searchParams.get('adminId')?.trim() || '';
    const cityParam = searchParams.get('city')?.trim() || '';
    const q = searchParams.get('q')?.trim() || '';

    const statusFilter: Prisma.SupportTicketWhereInput =
      rawStatus && rawStatus !== 'ALL' && VALID_STATUSES.has(rawStatus)
        ? { status: rawStatus as TicketStatus }
        : {};

    const searchFilter: Prisma.SupportTicketWhereInput = q
      ? {
          OR: [
            { subject: { contains: q, mode: 'insensitive' } },
            { region: { contains: q, mode: 'insensitive' } },
            { user: { name: { contains: q, mode: 'insensitive' } } },
            { user: { email: { contains: q, mode: 'insensitive' } } },
            { order: { orderNumber: { contains: q, mode: 'insensitive' } } },
          ],
        }
      : {};

    const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
    const rawLimit = Number.parseInt(searchParams.get('limit') || '30', 10);
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 30;

    let baseWhere: Prisma.SupportTicketWhereInput;
    let readOnly = false;
    let filterableAdmins: Array<{
      id: string;
      name: string;
      email: string;
      employeeNumber: string | null;
      adminTier: string;
      adminScopeRegion: string | null;
      adminJurisdiction: string[];
      isActive?: boolean;
    }> = [];

    if (channel === TicketChannel.ADMIN_INTERNAL) {
      if (ctx.isGlobal) {
        const box = rawBox === 'all' ? 'all' : rawBox === 'sent' ? 'sent' : 'inbox';
        baseWhere =
          box === 'all'
            ? { channel: TicketChannel.ADMIN_INTERNAL }
            : box === 'sent'
              ? { channel: TicketChannel.ADMIN_INTERNAL, userId: ctx.adminId }
              : { channel: TicketChannel.ADMIN_INTERNAL, targetAdminId: ctx.adminId };
        if (box === 'all') {
          readOnly = false;
        }
      } else if (ctx.adminTier === 'REGION') {
        const box = rawBox === 'sent' ? 'sent' : 'inbox';
        baseWhere =
          box === 'sent'
            ? { channel: TicketChannel.ADMIN_INTERNAL, userId: ctx.adminId }
            : { channel: TicketChannel.ADMIN_INTERNAL, targetAdminId: ctx.adminId };
      } else {
        // CITY admin supports both incoming supervisor tickets (inbox) and outgoing escalations (sent)
        const box = rawBox === 'inbox' ? 'inbox' : 'sent';
        baseWhere =
          box === 'inbox'
            ? { channel: TicketChannel.ADMIN_INTERNAL, targetAdminId: ctx.adminId }
            : { channel: TicketChannel.ADMIN_INTERNAL, userId: ctx.adminId };
      }
    } else {
      // CUSTOMER_SUPPORT channel
      if (ctx.isGlobal) {
        // Global Super Admin: strictly read-only oversight (can search/filter by specific active or inactive admin or city)
        readOnly = true;
        const allAdmins = await prisma.user.findMany({
          where: { role: 'ADMIN' },
          select: {
            id: true,
            name: true,
            email: true,
            employeeNumber: true,
            isActive: true,
            adminTier: true,
            adminScopeRegion: true,
            supervisorId: true,
            adminJurisdiction: true,
          },
          orderBy: { name: 'asc' },
        });

        filterableAdmins = allAdmins
          .filter((a) => resolveAdminTier(a) !== 'GLOBAL')
          .map((a) => ({
            id: a.id,
            name: a.name,
            email: a.email,
            employeeNumber: a.employeeNumber,
            adminTier: resolveAdminTier(a),
            adminScopeRegion: a.adminScopeRegion,
            adminJurisdiction: a.adminJurisdiction,
            isActive: a.isActive !== false,
          }));

        let adminFilterClause: Prisma.SupportTicketWhereInput = {};
        if (filterAdminId) {
          const targetAdmin = allAdmins.find((a) => a.id === filterAdminId);
          if (targetAdmin) {
            const targetNode: AdminHierarchyNode = {
              id: targetAdmin.id,
              name: targetAdmin.name,
              email: targetAdmin.email,
              adminTier: targetAdmin.adminTier,
              adminScopeRegion: targetAdmin.adminScopeRegion,
              supervisorId: targetAdmin.supervisorId,
              adminJurisdiction: targetAdmin.adminJurisdiction,
            };
            const targetCities = expandCityMatchers(
              getEffectiveAdminCities(targetNode, allAdmins, 'region')
            );
            adminFilterClause = {
              OR: [
                { handledByAdminId: targetAdmin.id },
                ...targetCities.map((city) => ({
                  region: { equals: city, mode: 'insensitive' as const },
                })),
              ],
            };
          } else {
            adminFilterClause = { id: '__unknown_admin__' };
          }
        }

        const cityFilterClause: Prisma.SupportTicketWhereInput = cityParam
          ? {
              OR: expandCityMatchers([cityParam]).map((c) => ({
                region: { equals: c, mode: 'insensitive' as const },
              })),
            }
          : {};

        baseWhere = andWhere(
          { channel: TicketChannel.CUSTOMER_SUPPORT },
          adminFilterClause,
          cityFilterClause
        ) as Prisma.SupportTicketWhereInput;
      } else {
        // REGION / CITY admin: strictly their area-scoped customer tickets
        const scopedWhere = buildScopedCustomerTicketWhere(ctx, scopeMode);
        const cityFilterClause: Prisma.SupportTicketWhereInput =
          cityParam && canAdminAccessCity(ctx, cityParam, scopeMode)
            ? {
                OR: expandCityMatchers([cityParam]).map((c) => ({
                  region: { equals: c, mode: 'insensitive' as const },
                })),
              }
            : {};

        let subordinateFilterClause: Prisma.SupportTicketWhereInput = {};
        if (ctx.adminTier === 'REGION') {
          const allAdmins = await prisma.user.findMany({
            where: { role: 'ADMIN' },
            select: {
              id: true,
              name: true,
              email: true,
              employeeNumber: true,
              isActive: true,
              adminTier: true,
              adminScopeRegion: true,
              supervisorId: true,
              adminJurisdiction: true,
            },
            orderBy: { name: 'asc' },
          });
          const callerNode: AdminHierarchyNode = {
            id: ctx.adminId,
            name: 'Regional Admin',
            email: '',
            adminTier: 'REGION',
            adminScopeRegion: ctx.adminScopeRegion ?? null,
            supervisorId: ctx.supervisorId ?? null,
            adminJurisdiction: ctx.adminJurisdiction || [],
          };
          const subordinates = allAdmins.filter(
            (a) => a.id === ctx.adminId || isSubordinateCityAdmin(callerNode, a)
          );
          filterableAdmins = subordinates.map((a) => ({
            id: a.id,
            name: a.name,
            email: a.email,
            employeeNumber: a.employeeNumber,
            adminTier: resolveAdminTier(a),
            adminScopeRegion: a.adminScopeRegion,
            adminJurisdiction: a.adminJurisdiction,
            isActive: a.isActive !== false,
          }));

          if (filterAdminId) {
            const targetSub = subordinates.find((a) => a.id === filterAdminId);
            if (targetSub) {
              const targetCities = expandCityMatchers(
                getEffectiveAdminCities(targetSub as AdminHierarchyNode, allAdmins, 'direct')
              );
              subordinateFilterClause = {
                OR: [
                  { handledByAdminId: targetSub.id },
                  ...targetCities.map((city) => ({
                    region: { equals: city, mode: 'insensitive' as const },
                  })),
                ],
              };
            } else {
              subordinateFilterClause = { id: '__unknown_admin__' };
            }
          }
        }

        baseWhere = andWhere(
          scopedWhere,
          cityFilterClause,
          subordinateFilterClause
        ) as Prisma.SupportTicketWhereInput;
      }
    }

    const where = andWhere(
      baseWhere,
      statusFilter,
      searchFilter
    ) as Prisma.SupportTicketWhereInput;

    const [tickets, total] = await Promise.all([
      prisma.supportTicket.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatar: true,
              role: true,
              employeeNumber: true,
              adminTier: true,
              adminScopeRegion: true,
              adminJurisdiction: true,
            },
          },
          targetAdmin: {
            select: {
              id: true,
              name: true,
              email: true,
              employeeNumber: true,
              adminTier: true,
              adminScopeRegion: true,
              jobTitle: true,
            },
          },
          handledByAdmin: {
            select: {
              id: true,
              name: true,
              email: true,
              employeeNumber: true,
              adminTier: true,
            },
          },
          order: {
            select: { id: true, orderNumber: true, status: true },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.supportTicket.count({ where }),
    ]);

    const restaurantIds = Array.from(
      new Set(tickets.map((t) => t.restaurantId).filter((rid): rid is string => Boolean(rid)))
    );
    const restaurantMap = new Map<string, { id: string; name: string; city: string }>();
    if (restaurantIds.length > 0 && typeof prisma.restaurant?.findMany === 'function') {
      const rests = await prisma.restaurant.findMany({
        where: { id: { in: restaurantIds } },
        select: { id: true, name: true, city: true },
      });
      for (const r of rests) {
        restaurantMap.set(r.id, r);
      }
    }

    const enrichedTickets = tickets.map((t) => ({
      ...t,
      restaurant: t.restaurantId ? (restaurantMap.get(t.restaurantId) ?? null) : null,
    }));

    return NextResponse.json({
      tickets: enrichedTickets,
      channel,
      readOnly,
      adminTier: ctx.adminTier,
      adminId: ctx.adminId,
      directCities: ctx.adminJurisdiction,
      effectiveCities: ctx.effectiveCities,
      adminScopeRegion: ctx.adminScopeRegion,
      scopeMode,
      filterableAdmins,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('[AdminSupport GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch tickets' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = createTicketSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid ticket data' },
        { status: 400 }
      );
    }

    const routing = await resolveSupportTicketContext({
      userId: session.user.id,
      userRole: session.user.role || 'CUSTOMER',
      orderId: parsed.data.orderId,
      restaurantId: parsed.data.restaurantId,
      explicitCity: parsed.data.city,
      isAdmin: session.user.role === 'ADMIN',
    });

    if (!routing.ok) {
      return NextResponse.json({ error: routing.error }, { status: routing.status });
    }

    const effectivePriority =
      session.user.role === 'ADMIN' && parsed.data.priority
        ? parsed.data.priority
        : TicketPriority.MEDIUM;

    const ticket = await prisma.supportTicket.create({
      data: {
        userId: session.user.id,
        channel: TicketChannel.CUSTOMER_SUPPORT,
        subject: parsed.data.subject,
        priority: effectivePriority,
        status: TicketStatus.OPEN,
        orderId: routing.orderId,
        ...(routing.restaurantId ? { restaurantId: routing.restaurantId } : {}),
        region: routing.region,
        messages: {
          create: {
            senderId: session.user.id,
            content: parsed.data.message,
            isFromAdmin: session.user.role === 'ADMIN',
          },
        },
      },
      include: {
        messages: {
          include: {
            sender: { select: { id: true, name: true, avatar: true, role: true } },
          },
        },
      },
    });

    if (session.user.role !== 'ADMIN') {
      await notifyAreaAdminsOfNewTicket({
        ticketId: ticket.id,
        subject: parsed.data.subject,
        region: routing.region,
        senderName: session.user.name || 'User',
        senderRole: session.user.role || 'CUSTOMER',
      });
    }

    return NextResponse.json({ success: true, ticket }, { status: 201 });
  } catch (error) {
    console.error('[AdminSupport POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create ticket' }, { status: 500 });
  }
}
