// API Route: GET / POST / DELETE /api/courier/requests
// Couriers submit admin-approval requests to change their operating area/city or resign from the courier role.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { areCitiesMatching } from '@/lib/city-match';
import {
  getEffectiveAdminCities,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const submitRequestSchema = z.object({
  type: z.enum(['CITY_CHANGE', 'QUIT_COURIER']),
  requestedCity: z.string().trim().max(100).optional().nullable(),
  reason: z
    .string()
    .trim()
    .min(5, 'Please provide a clear reason (at least 5 characters).')
    .max(1000, 'Reason must be under 1000 characters.'),
});

async function notifyAreaAdmins(params: {
  cities: string[];
  title: string;
  message: string;
  requestId: string;
  type: 'CITY_CHANGE' | 'QUIT_COURIER';
}) {
  const targetCities = params.cities.filter((c) => c.trim().length > 0);
  if (targetCities.length === 0) return;

  const allAdmins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: {
      id: true,
      name: true,
      email: true,
      adminTier: true,
      adminScopeRegion: true,
      supervisorId: true,
      adminJurisdiction: true,
      isActive: true,
    },
  });

  const nodes: AdminHierarchyNode[] = allAdmins.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    adminTier: a.adminTier,
    adminScopeRegion: a.adminScopeRegion,
    supervisorId: a.supervisorId,
    adminJurisdiction: a.adminJurisdiction,
    isActive: a.isActive,
  }));

  const recipientIds = nodes
    .filter((adm) => {
      const tier = resolveAdminTier(adm);
      if (tier === 'GLOBAL') return false;
      const effectiveCities = getEffectiveAdminCities(adm, nodes, 'region');
      return targetCities.some((city) =>
        effectiveCities.some((ec) => areCitiesMatching(ec, city))
      );
    })
    .map((a) => a.id);

  if (recipientIds.length === 0) return;

  await prisma.notification
    .createMany({
      data: recipientIds.map((adminId) => ({
        userId: adminId,
        type: 'SYSTEM',
        title: params.title,
        message: params.message,
        region: targetCities[0],
        data: {
          courierRequestId: params.requestId,
          requestType: params.type,
          url: '/admin/couriers?tab=requests',
        },
      })),
    })
    .catch(() => {});
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden — Courier role required' }, { status: 403 });
    }

    const [profile, activeDeliveries, requests] = await Promise.all([
      prisma.courierProfile.findUnique({
        where: { userId: session.user.id },
        select: {
          city: true,
          vehicleType: true,
          licensePlate: true,
          isAvailable: true,
          currentLatitude: true,
          currentLongitude: true,
          lastLocationAt: true,
          totalDeliveries: true,
          rating: true,
        },
      }),
      prisma.order.count({
        where: {
          courierId: session.user.id,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
      }),
      prisma.courierRequest.findMany({
        where: { courierId: session.user.id },
        include: {
          reviewedByAdmin: {
            select: { id: true, name: true, employeeNumber: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    return NextResponse.json({
      success: true,
      profile,
      activeDeliveries,
      requests: requests.map((r) => ({
        id: r.id,
        type: r.type,
        currentCity: r.currentCity,
        requestedCity: r.requestedCity,
        reason: r.reason,
        status: r.status,
        reviewNote: r.reviewNote,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        reviewedByAdmin: r.reviewedByAdmin,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('[CourierRequests GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load courier requests' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER') {
      return NextResponse.json(
        { error: 'Only active couriers can submit area change or resignation requests.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = submitRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid courier request payload' },
        { status: 400 }
      );
    }

    const { type, reason } = parsed.data;
    const requestedCity = (parsed.data.requestedCity || '').trim() || null;

    const profile = await prisma.courierProfile.findUnique({
      where: { userId: session.user.id },
      select: { city: true },
    });
    const currentCity = profile?.city?.trim() || null;

    if (type === 'CITY_CHANGE') {
      if (!requestedCity || requestedCity.length < 2) {
        return NextResponse.json(
          { error: 'Please choose the new operating city or area you want to move to.' },
          { status: 400 }
        );
      }
      if (currentCity && areCitiesMatching(currentCity, requestedCity)) {
        return NextResponse.json(
          { error: `You are already assigned to operate in ${currentCity}.` },
          { status: 400 }
        );
      }
    }

    if (type === 'QUIT_COURIER') {
      const inTransitCount = await prisma.order.count({
        where: {
          courierId: session.user.id,
          status: { in: ['PICKED_UP', 'ON_THE_WAY'] },
        },
      });
      if (inTransitCount > 0) {
        return NextResponse.json(
          {
            error:
              'Complete your active picked-up deliveries before requesting to leave the courier role.',
          },
          { status: 409 }
        );
      }
    }

    const existingPending = await prisma.courierRequest.findFirst({
      where: {
        courierId: session.user.id,
        type,
        status: 'PENDING',
      },
      select: { id: true },
    });

    if (existingPending) {
      return NextResponse.json(
        {
          error:
            type === 'CITY_CHANGE'
              ? 'You already have a pending Operating Area Change request awaiting admin approval.'
              : 'You already have a pending Resignation request awaiting admin approval.',
        },
        { status: 409 }
      );
    }

    const created = await prisma.courierRequest.create({
      data: {
        courierId: session.user.id,
        type,
        currentCity,
        requestedCity: type === 'CITY_CHANGE' ? requestedCity : null,
        reason,
        status: 'PENDING',
      },
    });

    const courierName = session.user.name || 'Courier';
    const citiesToNotify =
      type === 'CITY_CHANGE'
        ? Array.from(new Set([currentCity, requestedCity].filter((c): c is string => Boolean(c))))
        : currentCity
          ? [currentCity]
          : [];

    await notifyAreaAdmins({
      cities: citiesToNotify,
      title:
        type === 'CITY_CHANGE'
          ? `Courier Area Change Request: ${currentCity || 'Unset'} → ${requestedCity}`
          : `Courier Resignation Request — ${courierName}`,
      message:
        type === 'CITY_CHANGE'
          ? `${courierName} requested to move their operating area from ${currentCity || 'Unset'} to ${requestedCity}. Reason: ${reason}`
          : `${courierName} (${currentCity || 'Courier'}) requested to quit the courier role and return to a standard customer account. Reason: ${reason}`,
      requestId: created.id,
      type,
    });

    await recordPortalActivity({
      actorId: session.user.id,
      actorRole: 'COURIER',
      action: type === 'CITY_CHANGE' ? 'COURIER_CITY_CHANGE_REQUESTED' : 'COURIER_QUIT_REQUESTED',
      summary:
        type === 'CITY_CHANGE'
          ? `Requested operating city transfer from ${currentCity || 'Unset'} to ${requestedCity}: ${reason}`
          : `Submitted request to quit courier role: ${reason}`,
      city: currentCity,
      metadata: {
        requestId: created.id,
        type,
        currentCity,
        requestedCity,
        reason,
      },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json(
      {
        success: true,
        message:
          type === 'CITY_CHANGE'
            ? `Area change request (${currentCity || 'Current'} → ${requestedCity}) submitted for admin approval.`
            : 'Resignation request submitted for admin approval. Your courier access remains active until reviewed.',
        request: {
          ...created,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('[CourierRequests POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to submit courier request' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'COURIER') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requestId = request.nextUrl.searchParams.get('id')?.trim();
    if (!requestId) {
      return NextResponse.json({ error: 'Request ID is required' }, { status: 400 });
    }

    const existing = await prisma.courierRequest.findUnique({
      where: { id: requestId },
    });

    if (!existing || existing.courierId !== session.user.id) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    if (existing.status !== 'PENDING') {
      return NextResponse.json(
        { error: 'Only pending requests can be withdrawn.' },
        { status: 400 }
      );
    }

    await prisma.courierRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED' },
    });

    await recordPortalActivity({
      actorId: session.user.id,
      actorRole: 'COURIER',
      action: 'COURIER_REQUEST_WITHDRAWN',
      summary: `Withdrew pending ${existing.type === 'CITY_CHANGE' ? 'city change' : 'resignation'} request`,
      city: existing.currentCity,
      metadata: { requestId, type: existing.type },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, message: 'Request withdrawn.' });
  } catch (error) {
    console.error('[CourierRequests DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to withdraw request' }, { status: 500 });
  }
}
