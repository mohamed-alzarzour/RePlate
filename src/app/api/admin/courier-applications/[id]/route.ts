// API Route: PATCH /api/admin/courier-applications/[id]
// Area Admin verification workflow: REQUEST_INFO (Q&A message), APPROVE (atomic promote to COURIER + CourierProfile), or REJECT.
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

const reviewSchema = z.object({
  action: z.enum(['REQUEST_INFO', 'APPROVE', 'REJECT', 'REPLY', 'REINSTATE']),
  note: z.string().trim().max(2000).optional(),
  message: z.string().trim().max(2000).optional(),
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

    // Global Super Admin is read-only oversight on operational courier onboarding
    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid review payload' },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const feedback = (parsed.data.message || parsed.data.note || '').trim();

    const application = await prisma.courierApplication.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    if (!application) {
      return NextResponse.json({ error: 'Courier application not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, application.city)) {
      return NextResponse.json(
        { error: 'This courier application belongs to a city outside your administrative area' },
        { status: 403 }
      );
    }

    const clientIp = getClientIP(request);

    // Direct admin reply on suspended appeal or active verification thread (does not alter status)
    if (action === 'REPLY') {
      if (application.status === 'APPROVED' || application.status === 'REJECTED') {
        return NextResponse.json(
          { error: `Cannot reply on a ${application.status.toLowerCase()} application` },
          { status: 400 }
        );
      }
      if (feedback.length < 2) {
        return NextResponse.json({ error: 'Please enter a message to send' }, { status: 400 });
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: feedback,
          },
        });

        await tx.notification.create({
          data: {
            userId: application.userId,
            type: 'SYSTEM',
            title:
              application.status === 'SUSPENDED'
                ? 'Area Admin Replied to Your Suspension Inquiry'
                : 'New Message on Your Courier Application',
            message: `${application.city} area admin replied: ${feedback.slice(0, 140)}`,
            region: application.city,
            data: { applicationId: id, url: '/profile/become-courier' },
          },
        });

        return tx.courierApplication.findUnique({ where: { id } });
      });

      return NextResponse.json({ success: true, application: updated });
    }

    // REINSTATE a suspended courier directly from their suspension thread
    if (action === 'REINSTATE') {
      if (application.status !== 'SUSPENDED') {
        return NextResponse.json(
          { error: 'Only suspended courier accounts can be reinstated' },
          { status: 400 }
        );
      }
      if (application.user.role === 'ADMIN') {
        return NextResponse.json(
          { error: 'Administrator accounts cannot be converted to couriers' },
          { status: 403 }
        );
      }

      const reinstateNote = feedback || 'Courier privileges reinstated after review.';
      const updated = await prisma.$transaction(async (tx) => {
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: `Courier access reinstated: ${reinstateNote}`,
          },
        });

        const app = await tx.courierApplication.update({
          where: { id },
          data: {
            status: 'APPROVED',
            reviewedByAdminId: ctx.adminId,
            reviewNote: reinstateNote,
            reviewedAt: new Date(),
          },
        });

        await tx.user.update({
          where: { id: application.userId },
          data: { role: 'COURIER' },
        });

        await tx.courierProfile.upsert({
          where: { userId: application.userId },
          create: {
            userId: application.userId,
            city: application.city,
            vehicleType: application.vehicleType,
            licensePlate: application.licensePlate,
            isAvailable: false,
          },
          update: {
            city: application.city,
            vehicleType: application.vehicleType,
            licensePlate: application.licensePlate,
            isAvailable: false,
          },
        });

        await tx.notification.create({
          data: {
            userId: application.userId,
            type: 'SYSTEM',
            title: 'Courier Access Reinstated!',
            message: `Your courier privileges for ${application.city} have been reinstated. You can open the Courier Portal now.`,
            region: application.city,
            data: { applicationId: id, url: '/courier' },
          },
        });

        return app;
      });

      await createAuditLog({
        action: 'COURIER_REINSTATED',
        adminId: ctx.adminId,
        targetId: application.userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: `Reinstated suspended courier ${application.user.name} (${application.user.email}) in ${application.city}`,
          entityName: application.user.name,
          city: application.city,
          reason: feedback || null,
          changes: [
            { field: 'status', label: 'Courier Status', from: 'SUSPENDED', to: 'APPROVED' },
            { field: 'role', label: 'Account Role', from: application.user.role, to: 'COURIER' },
          ],
          metadata: {
            email: application.user.email,
            applicationId: id,
            vehicleType: application.vehicleType,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, application: updated });
    }

    if (
      application.status === 'APPROVED' ||
      application.status === 'REJECTED' ||
      application.status === 'SUSPENDED'
    ) {
      return NextResponse.json(
        { error: `Application has already been ${application.status.toLowerCase()}` },
        { status: 400 }
      );
    }

    if (action === 'REQUEST_INFO') {
      if (feedback.length < 3) {
        return NextResponse.json(
          { error: 'Please write a message explaining what details or documents you need' },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: feedback,
          },
        });

        const app = await tx.courierApplication.update({
          where: { id },
          data: {
            status: 'MORE_INFO_REQUESTED',
            reviewedByAdminId: ctx.adminId,
            reviewNote: feedback,
          },
        });

        await tx.notification.create({
          data: {
            userId: application.userId,
            type: 'SYSTEM',
            title: 'Courier Application: More Details Needed',
            message: `Your area admin requested additional information for your ${application.city} courier application.`,
            region: application.city,
            data: { applicationId: id, url: '/profile/become-courier' },
          },
        });

        return app;
      });

      await createAuditLog({
        action: 'COURIER_APPLICATION_INFO_REQUESTED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'COURIER_APPLICATION',
        details: buildRichAuditDetails({
          summary: `Requested additional verification details from courier applicant ${application.user.name} (${application.city})`,
          entityName: application.user.name,
          city: application.city,
          reason: feedback,
          changes: [
            {
              field: 'status',
              label: 'Application Status',
              from: application.status,
              to: 'MORE_INFO_REQUESTED',
            },
          ],
          metadata: {
            email: application.user.email,
            vehicleType: application.vehicleType,
            licensePlate: application.licensePlate,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, application: updated });
    }

    if (action === 'REJECT') {
      if (feedback.length < 3) {
        return NextResponse.json(
          { error: 'Please provide a clear reason for rejecting this application' },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: `Application rejected: ${feedback}`,
          },
        });

        const app = await tx.courierApplication.update({
          where: { id },
          data: {
            status: 'REJECTED',
            reviewedByAdminId: ctx.adminId,
            reviewNote: feedback,
            reviewedAt: new Date(),
          },
        });

        await tx.notification.create({
          data: {
            userId: application.userId,
            type: 'SYSTEM',
            title: 'Courier Application Not Approved',
            message: `Your courier application for ${application.city} was not approved: ${feedback}`,
            region: application.city,
            data: { applicationId: id, url: '/profile/become-courier' },
          },
        });

        return app;
      });

      await createAuditLog({
        action: 'COURIER_APPLICATION_REJECTED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'COURIER_APPLICATION',
        details: buildRichAuditDetails({
          summary: `Rejected courier application for ${application.user.name} (${application.city})`,
          entityName: application.user.name,
          city: application.city,
          reason: feedback,
          changes: [
            { field: 'status', label: 'Application Status', from: application.status, to: 'REJECTED' },
          ],
          metadata: {
            email: application.user.email,
            vehicleType: application.vehicleType,
            licensePlate: application.licensePlate,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, application: updated });
    }

    // APPROVE — atomic promotion to COURIER + CourierProfile pre-configuration (no forced logout)
    if (application.user.role === 'ADMIN') {
      return NextResponse.json(
        { error: 'Administrator accounts cannot be converted to couriers' },
        { status: 403 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (feedback) {
        await tx.courierApplicationMessage.create({
          data: {
            applicationId: id,
            senderId: ctx.adminId,
            isFromAdmin: true,
            content: `Approved! ${feedback}`,
          },
        });
      }

      const app = await tx.courierApplication.update({
        where: { id },
        data: {
          status: 'APPROVED',
          reviewedByAdminId: ctx.adminId,
          reviewNote: feedback || 'Documents verified and approved.',
          reviewedAt: new Date(),
        },
      });

      await tx.user.update({
        where: { id: application.userId },
        data: { role: 'COURIER' },
      });

      await tx.courierProfile.upsert({
        where: { userId: application.userId },
        create: {
          userId: application.userId,
          city: application.city,
          vehicleType: application.vehicleType,
          licensePlate: application.licensePlate,
          isAvailable: false,
        },
        update: {
          city: application.city,
          vehicleType: application.vehicleType,
          licensePlate: application.licensePlate,
        },
      });

      await tx.notification.create({
        data: {
          userId: application.userId,
          type: 'SYSTEM',
          title: 'Welcome to the RePlate Courier Fleet!',
          message: `Your courier application for ${application.city} has been approved! Open the Courier Portal to start accepting deliveries.`,
          region: application.city,
          data: { applicationId: id, url: '/courier' },
        },
      });

      return app;
    });

    await createAuditLog({
      action: 'COURIER_APPLICATION_APPROVED',
      adminId: ctx.adminId,
      targetId: id,
      targetType: 'COURIER_APPLICATION',
      details: buildRichAuditDetails({
        summary: `Approved ${application.user.name} (${application.user.email}) as a ${application.vehicleType.toLowerCase()} courier in ${application.city}`,
        entityName: application.user.name,
        city: application.city,
        reason: feedback || null,
        changes: [
          { field: 'status', label: 'Application Status', from: application.status, to: 'APPROVED' },
          { field: 'role', label: 'Account Role', from: application.user.role, to: 'COURIER' },
        ],
        metadata: {
          email: application.user.email,
          vehicleType: application.vehicleType,
          licensePlate: application.licensePlate,
        },
      }),
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, application: updated });
  } catch (error) {
    console.error(
      '[AdminCourierApplications PATCH] Error:',
      error instanceof Error ? error.message : 'Unknown'
    );
    return NextResponse.json({ error: 'Failed to process courier application' }, { status: 500 });
  }
}
