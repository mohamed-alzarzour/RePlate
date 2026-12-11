// Admin API Route: PATCH /api/admin/courier-requests/[id]
// City & Regional Admins approve or reject courier City-Change and Quit/Resignation requests.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const reviewCourierRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reviewNote: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const { id: requestId } = await params;
    const body = await request.json();
    const parsed = reviewCourierRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review action' },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const reviewNote = (parsed.data.reviewNote || '').trim();

    if (action === 'REJECT' && reviewNote.length < 3) {
      return NextResponse.json(
        { error: 'Please provide a clear reason when rejecting a courier request.' },
        { status: 400 }
      );
    }

    const courierReq = await prisma.courierRequest.findUnique({
      where: { id: requestId },
      include: {
        courier: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            courierProfile: {
              select: { city: true, vehicleType: true, licensePlate: true },
            },
          },
        },
      },
    });

    if (!courierReq) {
      return NextResponse.json({ error: 'Courier request not found' }, { status: 404 });
    }

    if (courierReq.status !== 'PENDING') {
      return NextResponse.json(
        { error: `This request has already been ${courierReq.status.toLowerCase()}.` },
        { status: 400 }
      );
    }

    const relevantCities = [
      courierReq.currentCity,
      courierReq.requestedCity,
      courierReq.courier.courierProfile?.city,
    ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0);

    const hasAccess =
      relevantCities.length > 0 && relevantCities.some((city) => canAdminAccessCity(ctx, city));

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Forbidden — This courier request is outside your administrative area' },
        { status: 403 }
      );
    }

    const now = new Date();
    const clientIp = getClientIP(request);

    // REJECT branch
    if (action === 'REJECT') {
      await prisma.$transaction(async (tx) => {
        await tx.courierRequest.update({
          where: { id: requestId },
          data: {
            status: 'REJECTED',
            reviewNote,
            reviewedByAdminId: ctx.adminId,
            reviewedAt: now,
          },
        });

        await tx.notification.create({
          data: {
            userId: courierReq.courierId,
            type: 'SYSTEM',
            title:
              courierReq.type === 'CITY_CHANGE'
                ? 'Operating Area Change Request Declined'
                : 'Courier Resignation Request Declined',
            message:
              courierReq.type === 'CITY_CHANGE'
                ? `Your request to transfer to ${courierReq.requestedCity} was declined: ${reviewNote}`
                : `Your request to leave the courier role was declined: ${reviewNote}`,
            region: courierReq.currentCity || undefined,
            data: { courierRequestId: requestId, url: '/courier' },
          },
        });
      });

      await createAuditLog({
        action:
          courierReq.type === 'CITY_CHANGE'
            ? 'COURIER_CITY_CHANGE_REJECTED'
            : 'COURIER_RESIGNATION_REJECTED',
        adminId: ctx.adminId,
        targetId: requestId,
        targetType: 'COURIER_REQUEST',
        details: buildRichAuditDetails({
          summary:
            courierReq.type === 'CITY_CHANGE'
              ? `Rejected area transfer for ${courierReq.courier.name} (${courierReq.currentCity || 'Unset'} → ${courierReq.requestedCity})`
              : `Rejected resignation request from ${courierReq.courier.name} (${courierReq.currentCity || 'Courier'})`,
          entityName: courierReq.courier.name,
          city: courierReq.currentCity || courierReq.requestedCity,
          reason: reviewNote,
          metadata: {
            courierId: courierReq.courierId,
            type: courierReq.type,
            currentCity: courierReq.currentCity,
            requestedCity: courierReq.requestedCity,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        status: 'REJECTED',
        message: 'Courier request rejected.',
      });
    }

    // APPROVE CITY_CHANGE
    if (courierReq.type === 'CITY_CHANGE') {
      const targetCity = (courierReq.requestedCity || '').trim();
      if (!targetCity) {
        return NextResponse.json(
          { error: 'Requested city is missing on this transfer request.' },
          { status: 400 }
        );
      }

      const activeDeliveries = await prisma.order.count({
        where: {
          courierId: courierReq.courierId,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'] },
        },
      });
      if (activeDeliveries > 0) {
        return NextResponse.json(
          {
            error:
              'Cannot approve city transfer while the courier still has active deliveries. Wait for completion or reassign those orders first.',
          },
          { status: 409 }
        );
      }

      const note = reviewNote || `Operating area transfer to ${targetCity} approved.`;

      await prisma.$transaction(async (tx) => {
        await tx.courierProfile.upsert({
          where: { userId: courierReq.courierId },
          create: {
            userId: courierReq.courierId,
            city: targetCity,
            isAvailable: false,
            vehicleType: courierReq.courier.courierProfile?.vehicleType || 'MOTORCYCLE',
            licensePlate: courierReq.courier.courierProfile?.licensePlate || null,
          },
          update: {
            city: targetCity,
          },
        });

        await tx.courierRequest.update({
          where: { id: requestId },
          data: {
            status: 'APPROVED',
            reviewNote: note,
            reviewedByAdminId: ctx.adminId,
            reviewedAt: now,
          },
        });

        await tx.notification.create({
          data: {
            userId: courierReq.courierId,
            type: 'SYSTEM',
            title: `Operating Area Updated to ${targetCity}`,
            message: `Your operating area transfer from ${courierReq.currentCity || 'previous area'} to ${targetCity} has been approved! You can now receive deliveries in ${targetCity}.`,
            region: targetCity,
            data: { courierRequestId: requestId, url: '/courier' },
          },
        });
      });

      await createAuditLog({
        action: 'COURIER_CITY_CHANGE_APPROVED',
        adminId: ctx.adminId,
        targetId: requestId,
        targetType: 'COURIER_REQUEST',
        details: buildRichAuditDetails({
          summary: `Approved operating area transfer for ${courierReq.courier.name}: ${courierReq.currentCity || 'Unset'} → ${targetCity}`,
          entityName: courierReq.courier.name,
          city: targetCity,
          reason: reviewNote || null,
          changes: [
            {
              field: 'city',
              label: 'Operating City',
              from: courierReq.currentCity || 'Unset',
              to: targetCity,
            },
          ],
          metadata: {
            courierId: courierReq.courierId,
            courierEmail: courierReq.courier.email,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        status: 'APPROVED',
        message: `Courier operating area updated to ${targetCity}.`,
      });
    }

    // APPROVE QUIT_COURIER (Voluntary Resignation)
    const inTransitCount = await prisma.order.count({
      where: {
        courierId: courierReq.courierId,
        status: { in: ['PICKED_UP', 'ON_THE_WAY'] },
      },
    });
    if (inTransitCount > 0) {
      return NextResponse.json(
        {
          error:
            'Cannot approve resignation while the courier has picked-up orders in transit. Resolve active deliveries first.',
        },
        { status: 409 }
      );
    }

    const note =
      reviewNote || 'Your voluntary resignation from the courier fleet has been approved.';

    const outcome = await prisma.$transaction(async (tx) => {
      // Release any pre-pickup orders safely back into the available queue
      const prePickupOrders = await tx.order.findMany({
        where: {
          courierId: courierReq.courierId,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        select: { id: true, status: true },
      });

      for (const ord of prePickupOrders) {
        await tx.order.update({
          where: { id: ord.id },
          data: {
            courierId: null,
            courierAssignedAt: null,
            statusHistory: {
              create: {
                status: ord.status,
                note: 'Courier resigned before pickup — order returned to available queue',
                changedBy: ctx.adminId,
              },
            },
          },
        });
      }

      await tx.user.update({
        where: { id: courierReq.courierId },
        data: { role: 'CUSTOMER' },
      });

      if (courierReq.courier.courierProfile) {
        await tx.courierProfile.update({
          where: { userId: courierReq.courierId },
          data: { isAvailable: false },
        });
      }

      // Mark latest courier application as RESIGNED (distinct from disciplinary SUSPENDED)
      const latestApp = await tx.courierApplication.findFirst({
        where: { userId: courierReq.courierId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (latestApp) {
        await tx.courierApplication.update({
          where: { id: latestApp.id },
          data: {
            status: 'RESIGNED',
            reviewNote: note,
            reviewedByAdminId: ctx.adminId,
            reviewedAt: now,
          },
        });
      }

      await tx.courierRequest.update({
        where: { id: requestId },
        data: {
          status: 'APPROVED',
          reviewNote: note,
          reviewedByAdminId: ctx.adminId,
          reviewedAt: now,
        },
      });

      await tx.notification.create({
        data: {
          userId: courierReq.courierId,
          type: 'SYSTEM',
          title: 'Courier Resignation Approved',
          message: `Your request to leave the RePlate courier fleet has been approved. Your account has been returned to a standard Customer account (${note}).`,
          region: courierReq.currentCity || undefined,
          data: { courierRequestId: requestId, url: '/profile/become-courier' },
        },
      });

      return { releasedPrePickupOrders: prePickupOrders.length };
    });

    await createAuditLog({
      action: 'COURIER_RESIGNATION_APPROVED',
      adminId: ctx.adminId,
      targetId: requestId,
      targetType: 'COURIER_REQUEST',
      details: buildRichAuditDetails({
        summary: `Approved voluntary resignation for courier ${courierReq.courier.name} (${courierReq.currentCity || 'Courier'}) and returned account to CUSTOMER`,
        entityName: courierReq.courier.name,
        city: courierReq.currentCity,
        reason: reviewNote || courierReq.reason,
        changes: [
          { field: 'role', label: 'Account Role', from: 'COURIER', to: 'CUSTOMER' },
          { field: 'courierStatus', label: 'Courier Status', from: 'APPROVED', to: 'RESIGNED' },
        ],
        metadata: {
          courierId: courierReq.courierId,
          courierEmail: courierReq.courier.email,
          releasedPrePickupOrders: outcome.releasedPrePickupOrders,
        },
      }),
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      status: 'APPROVED',
      message: 'Courier resignation approved and account returned to Customer role.',
      releasedPrePickupOrders: outcome.releasedPrePickupOrders,
    });
  } catch (error) {
    console.error(
      '[AdminCourierRequests PATCH] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to process courier request' }, { status: 500 });
  }
}
