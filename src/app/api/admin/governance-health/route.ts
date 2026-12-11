// Governance Health Radar (Global Super Admin) & City-by-City Operational SLA Health (Regional + Global)
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin } from '@/lib/admin-auth';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';

export interface UncoveredCitySummary {
  city: string;
  pendingRestaurants: number;
  pendingCourierApps: number;
  openTickets: number;
  activeOrders: number;
  totalRestaurants: number;
}

export interface CitySlaRow {
  city: string;
  stuckOrdersOver45m: number;
  unassignedDeliveries: number;
  overdueTicketsOver2h: number;
  pendingRestaurantApprovals: number;
  pendingCourierApps: number;
  onlineCouriers: number;
  isCovered: boolean;
  assignedAdminsCount: number;
}

export async function GET(_request?: NextRequest) {
  void _request;
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    if (ctx.adminTier !== 'GLOBAL' && ctx.adminTier !== 'REGION') {
      return NextResponse.json(
        { error: 'Governance health radar is restricted to Global and Regional administrators.' },
        { status: 403 }
      );
    }

    const now = Date.now();
    const fortyFiveMinsAgo = new Date(now - 45 * 60 * 1000);
    const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000);

    const [
      allAdmins,
      restaurants,
      pendingCourierApps,
      openCustomerTickets,
      openInternalTickets,
      activeOrders,
      openModRequests,
      onlineCouriers,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'ADMIN' },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          adminTier: true,
          adminScopeRegion: true,
          supervisorId: true,
          adminJurisdiction: true,
        },
      }),
      prisma.restaurant.findMany({
        where: { isActive: true },
        select: { id: true, name: true, city: true, isApproved: true, isActive: true },
      }),
      prisma.courierApplication.findMany({
        where: { status: { in: ['PENDING', 'MORE_INFO_REQUESTED', 'SUSPENDED'] } },
        select: { id: true, city: true, status: true },
      }),
      prisma.supportTicket.findMany({
        where: {
          channel: 'CUSTOMER_SUPPORT',
          status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] },
        },
        select: {
          id: true,
          subject: true,
          status: true,
          priority: true,
          region: true,
          handledByAdminId: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 250,
      }),
      prisma.supportTicket.findMany({
        where: {
          channel: 'ADMIN_INTERNAL',
          status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] },
        },
        select: {
          id: true,
          subject: true,
          status: true,
          priority: true,
          targetAdminId: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 150,
      }),
      prisma.order.findMany({
        where: {
          status: { in: ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
        select: {
          id: true,
          status: true,
          deliveryType: true,
          courierId: true,
          createdAt: true,
          restaurant: { select: { city: true } },
        },
        take: 500,
      }),
      prisma.modificationRequest.findMany({
        where: { status: { in: ['PENDING', 'CHANGES_REQUESTED'] } },
        select: {
          id: true,
          type: true,
          status: true,
          targetCity: true,
          assignedAdminId: true,
          createdAt: true,
          restaurant: { select: { id: true, name: true, city: true } },
        },
        take: 250,
      }),
      prisma.courierProfile.findMany({
        where: { isAvailable: true, city: { not: null } },
        select: { city: true, isAvailable: true },
      }),
    ]);

    const adminById = new Map(allAdmins.map((a) => [a.id, a]));
    const activeAdmins = allAdmins.filter((a) => a.isActive);
    const activeOperationalAdmins = activeAdmins.filter((a) => resolveAdminTier(a) !== 'GLOBAL');

    // Compute city coverage across all active non-Global admins
    const coverageMap = new Map<string, Set<string>>(); // normalizedCity -> Set<adminId>
    const adminEffectiveCitiesMap = new Map<string, string[]>();

    for (const admin of activeOperationalAdmins) {
      const effCities = getEffectiveAdminCities(
        admin as AdminHierarchyNode,
        activeAdmins as AdminHierarchyNode[],
        'region'
      );
      adminEffectiveCitiesMap.set(admin.id, effCities);
      for (const c of effCities) {
        const key = normalizeCityName(c);
        if (!key) continue;
        if (!coverageMap.has(key)) coverageMap.set(key, new Set());
        coverageMap.get(key)!.add(admin.id);
      }
    }

    const isCityInCallerScope = (city: string | null | undefined): boolean => {
      if (ctx.isGlobal) return true;
      if (!city) return false;
      return ctx.effectiveCities.some((c) => areCitiesMatching(c, city));
    };

    // Track canonical display city names across all operational activity
    const cityDisplayName = new Map<string, string>();
    const registerCity = (raw: string | null | undefined): string | null => {
      const trimmed = (raw || '').trim();
      const key = normalizeCityName(trimmed);
      if (!key) return null;
      if (!cityDisplayName.has(key)) cityDisplayName.set(key, trimmed);
      return key;
    };

    const cityBuckets = new Map<
      string,
      {
        pendingRestaurants: number;
        totalRestaurants: number;
        pendingCourierApps: number;
        openTickets: number;
        overdueTicketsOver2h: number;
        activeOrders: number;
        stuckOrdersOver45m: number;
        unassignedDeliveries: number;
        onlineCouriers: number;
      }
    >();

    const getBucket = (rawCity: string | null | undefined) => {
      const key = registerCity(rawCity);
      if (!key) return null;
      if (!cityBuckets.has(key)) {
        cityBuckets.set(key, {
          pendingRestaurants: 0,
          totalRestaurants: 0,
          pendingCourierApps: 0,
          openTickets: 0,
          overdueTicketsOver2h: 0,
          activeOrders: 0,
          stuckOrdersOver45m: 0,
          unassignedDeliveries: 0,
          onlineCouriers: 0,
        });
      }
      return cityBuckets.get(key)!;
    };

    // Ensure every city in Regional Admin's scope appears in the SLA table even with 0 issues
    if (!ctx.isGlobal) {
      for (const c of ctx.effectiveCities) {
        getBucket(c);
      }
    }

    for (const r of restaurants) {
      if (!isCityInCallerScope(r.city)) continue;
      const b = getBucket(r.city);
      if (!b) continue;
      b.totalRestaurants += 1;
      if (!r.isApproved) b.pendingRestaurants += 1;
    }

    for (const app of pendingCourierApps) {
      if (!isCityInCallerScope(app.city)) continue;
      const b = getBucket(app.city);
      if (!b) continue;
      b.pendingCourierApps += 1;
    }

    const nullRegionTickets: Array<{
      id: string;
      subject: string;
      status: string;
      priority: string;
      createdAt: Date;
      user: { id: string; name: string; email: string; role: string };
    }> = [];

    const orphanedTickets: Array<{
      id: string;
      channel: 'CUSTOMER_SUPPORT' | 'ADMIN_INTERNAL';
      subject: string;
      status: string;
      priority: string;
      region: string | null;
      assignedAdminId: string | null;
      assignedAdminName: string | null;
      createdAt: Date;
      reason: string;
    }> = [];

    for (const t of openCustomerTickets) {
      const trimmedRegion = (t.region || '').trim();
      if (!trimmedRegion) {
        if (ctx.isGlobal) {
          nullRegionTickets.push({
            id: t.id,
            subject: t.subject,
            status: t.status,
            priority: t.priority,
            createdAt: t.createdAt,
            user: t.user,
          });
        }
      } else if (isCityInCallerScope(trimmedRegion)) {
        const b = getBucket(trimmedRegion);
        if (b) {
          b.openTickets += 1;
          if (t.createdAt < twoHoursAgo && (t.status === 'OPEN' || t.status === 'IN_PROGRESS')) {
            b.overdueTicketsOver2h += 1;
          }
        }
      }

      if (t.status === 'IN_PROGRESS' && t.handledByAdminId) {
        const handler = adminById.get(t.handledByAdminId);
        const isOrphan = !handler || !handler.isActive || handler.role !== 'ADMIN';
        if (isOrphan && (ctx.isGlobal || isCityInCallerScope(trimmedRegion))) {
          orphanedTickets.push({
            id: t.id,
            channel: 'CUSTOMER_SUPPORT',
            subject: t.subject,
            status: t.status,
            priority: t.priority,
            region: t.region,
            assignedAdminId: t.handledByAdminId,
            assignedAdminName: handler?.name ?? 'Revoked / Unknown Admin',
            createdAt: t.createdAt,
            reason: 'Assigned handler admin is deactivated or revoked',
          });
        }
      }
    }

    if (ctx.isGlobal) {
      for (const it of openInternalTickets) {
        if (!it.targetAdminId) continue;
        const target = adminById.get(it.targetAdminId);
        if (!target || !target.isActive || target.role !== 'ADMIN') {
          orphanedTickets.push({
            id: it.id,
            channel: 'ADMIN_INTERNAL',
            subject: it.subject,
            status: it.status,
            priority: it.priority,
            region: null,
            assignedAdminId: it.targetAdminId,
            assignedAdminName: target?.name ?? 'Revoked / Unknown Admin',
            createdAt: it.createdAt,
            reason: 'Addressed supervisor admin is deactivated or revoked',
          });
        }
      }
    }

    for (const o of activeOrders) {
      const city = o.restaurant?.city;
      if (!isCityInCallerScope(city)) continue;
      const b = getBucket(city);
      if (!b) continue;
      b.activeOrders += 1;
      if (o.createdAt < fortyFiveMinsAgo) {
        b.stuckOrdersOver45m += 1;
      }
      if (
        o.deliveryType === 'DELIVERY' &&
        !o.courierId &&
        (o.status === 'CONFIRMED' || o.status === 'PREPARING' || o.status === 'READY_FOR_PICKUP')
      ) {
        b.unassignedDeliveries += 1;
      }
    }

    for (const cp of onlineCouriers) {
      if (!isCityInCallerScope(cp.city)) continue;
      const b = getBucket(cp.city);
      if (b) b.onlineCouriers += 1;
    }

    const orphanedModRequests: Array<{
      id: string;
      type: string;
      status: string;
      targetCity: string;
      restaurantName: string;
      assignedAdminId: string;
      assignedAdminName: string;
      createdAt: Date;
    }> = [];

    for (const mr of openModRequests) {
      if (!mr.assignedAdminId) continue;
      const city = mr.targetCity || mr.restaurant.city;
      if (!isCityInCallerScope(city)) continue;
      const assignee = adminById.get(mr.assignedAdminId);
      if (!assignee || !assignee.isActive || assignee.role !== 'ADMIN') {
        orphanedModRequests.push({
          id: mr.id,
          type: mr.type,
          status: mr.status,
          targetCity: city,
          restaurantName: mr.restaurant.name,
          assignedAdminId: mr.assignedAdminId,
          assignedAdminName: assignee?.name ?? 'Revoked / Unknown Admin',
          createdAt: mr.createdAt,
        });
      }
    }

    // Broken Regional / City Hierarchy anomalies (Global only)
    const brokenRegionalAdmins: Array<{
      id: string;
      name: string;
      email: string;
      adminTier: string;
      adminScopeRegion: string | null;
      issue: string;
    }> = [];

    if (ctx.isGlobal) {
      for (const admin of activeOperationalAdmins) {
        const tier = resolveAdminTier(admin);
        if (tier === 'REGION') {
          const eff = adminEffectiveCitiesMap.get(admin.id) || [];
          if (eff.length === 0) {
            brokenRegionalAdmins.push({
              id: admin.id,
              name: admin.name,
              email: admin.email,
              adminTier: 'REGION',
              adminScopeRegion: admin.adminScopeRegion,
              issue: `Regional Admin "${admin.adminScopeRegion || 'Unset'}" currently resolves to 0 cities`,
            });
          }
        } else if (tier === 'CITY' && admin.supervisorId) {
          const sup = adminById.get(admin.supervisorId);
          if (!sup || !sup.isActive || sup.role !== 'ADMIN') {
            brokenRegionalAdmins.push({
              id: admin.id,
              name: admin.name,
              email: admin.email,
              adminTier: 'CITY',
              adminScopeRegion: admin.adminScopeRegion,
              issue: 'Supervisor points to an inactive or revoked administrator',
            });
          }
        }
      }
    }

    const uncoveredCities: UncoveredCitySummary[] = [];
    const citySlaHealth: CitySlaRow[] = [];

    for (const [key, b] of cityBuckets.entries()) {
      const displayCity = cityDisplayName.get(key) || key;
      const assignedAdminsCount = coverageMap.get(key)?.size ?? 0;
      const isCovered = assignedAdminsCount > 0;

      const hasPendingOrLiveWork =
        b.pendingRestaurants > 0 ||
        b.pendingCourierApps > 0 ||
        b.openTickets > 0 ||
        b.activeOrders > 0;

      if (!isCovered && hasPendingOrLiveWork) {
        uncoveredCities.push({
          city: displayCity,
          pendingRestaurants: b.pendingRestaurants,
          pendingCourierApps: b.pendingCourierApps,
          openTickets: b.openTickets,
          activeOrders: b.activeOrders,
          totalRestaurants: b.totalRestaurants,
        });
      }

      citySlaHealth.push({
        city: displayCity,
        stuckOrdersOver45m: b.stuckOrdersOver45m,
        unassignedDeliveries: b.unassignedDeliveries,
        overdueTicketsOver2h: b.overdueTicketsOver2h,
        pendingRestaurantApprovals: b.pendingRestaurants,
        pendingCourierApps: b.pendingCourierApps,
        onlineCouriers: b.onlineCouriers,
        isCovered,
        assignedAdminsCount,
      });
    }

    uncoveredCities.sort(
      (a, b) =>
        b.pendingRestaurants +
        b.pendingCourierApps +
        b.openTickets +
        b.activeOrders -
        (a.pendingRestaurants + a.pendingCourierApps + a.openTickets + a.activeOrders)
    );

    citySlaHealth.sort((a, b) => {
      const scoreA =
        a.stuckOrdersOver45m * 5 +
        a.overdueTicketsOver2h * 4 +
        a.unassignedDeliveries * 3 +
        a.pendingRestaurantApprovals * 2 +
        a.pendingCourierApps +
        (a.isCovered ? 0 : 10);
      const scoreB =
        b.stuckOrdersOver45m * 5 +
        b.overdueTicketsOver2h * 4 +
        b.unassignedDeliveries * 3 +
        b.pendingRestaurantApprovals * 2 +
        b.pendingCourierApps +
        (b.isCovered ? 0 : 10);
      return scoreB - scoreA || a.city.localeCompare(b.city);
    });

    const summary = {
      uncoveredCityCount: uncoveredCities.length,
      nullRegionTicketCount: nullRegionTickets.length,
      orphanedModRequestCount: orphanedModRequests.length,
      orphanedTicketCount: orphanedTickets.length,
      brokenHierarchyCount: brokenRegionalAdmins.length,
      totalIssues:
        uncoveredCities.length +
        nullRegionTickets.length +
        orphanedModRequests.length +
        orphanedTickets.length +
        brokenRegionalAdmins.length,
    };

    return NextResponse.json({
      adminTier: ctx.adminTier,
      summary,
      uncoveredCities,
      nullRegionTickets,
      orphanedModRequests,
      orphanedTickets,
      brokenRegionalAdmins,
      citySlaHealth: citySlaHealth.slice(0, 40),
    });
  } catch (error) {
    console.error(
      '[GovernanceHealth GET] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to load governance health radar' }, { status: 500 });
  }
}
