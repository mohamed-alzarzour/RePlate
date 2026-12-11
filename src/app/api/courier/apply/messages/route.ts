// API Route: POST /api/courier/apply/messages
// Allows courier applicant to reply to area admin verification questions & attach updated documents.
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

const safeUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
    'Attachment URL must be a valid http(s) or relative path'
  )
  .transform((v) => (v && v.length > 0 ? v : null));

const replySchema = z.object({
  applicationId: z.string().trim().min(1),
  content: z.string().trim().min(2, 'Please enter a message').max(2000),
  attachmentUrl: safeUrl,
  licenseImageUrl: safeUrl,
  vehicleImageUrl: safeUrl,
  licenseNumber: z.string().trim().max(60).optional().nullable(),
  licensePlate: z.string().trim().max(30).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = replySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid message payload' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const app = await prisma.courierApplication.findUnique({
      where: { id: d.applicationId },
      include: { user: { select: { name: true, role: true } } },
    });

    if (!app || app.userId !== session.user.id) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    // Auto-detect legacy suspended courier whose app was still APPROVED while account was reverted from COURIER
    const isLegacySuspendedAppeal =
      app.status === 'APPROVED' && app.user.role !== 'COURIER';
    const isSuspendedAppeal = app.status === 'SUSPENDED' || isLegacySuspendedAppeal;

    if (app.status === 'REJECTED' || (app.status === 'APPROVED' && !isLegacySuspendedAppeal)) {
      return NextResponse.json(
        { error: 'This application has already been finalized.' },
        { status: 400 }
      );
    }

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.courierApplicationMessage.create({
        data: {
          applicationId: app.id,
          senderId: session.user.id,
          isFromAdmin: false,
          content: d.content,
          attachmentUrl: d.attachmentUrl ?? null,
        },
        include: { sender: { select: { id: true, name: true, role: true } } },
      });

      await tx.courierApplication.update({
        where: { id: app.id },
        data: {
          status: isSuspendedAppeal ? 'SUSPENDED' : 'PENDING',
          ...(d.licenseImageUrl !== undefined && d.licenseImageUrl !== null
            ? { licenseImageUrl: d.licenseImageUrl }
            : {}),
          ...(d.vehicleImageUrl !== undefined && d.vehicleImageUrl !== null
            ? { vehicleImageUrl: d.vehicleImageUrl }
            : {}),
          ...(d.licenseNumber ? { licenseNumber: d.licenseNumber } : {}),
          ...(d.licensePlate ? { licensePlate: d.licensePlate } : {}),
        },
      });

      return created;
    });

    // Notify reviewer or matching area admins
    const notifyAdminIds = new Set<string>();
    if (app.reviewedByAdminId) {
      notifyAdminIds.add(app.reviewedByAdminId);
    } else {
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
        },
      });
      for (const a of allAdmins) {
        if (resolveAdminTier(a) === 'GLOBAL') continue;
        const cities = getEffectiveAdminCities(a as AdminHierarchyNode, allAdmins, 'region');
        if (cities.some((c) => areCitiesMatching(c, app.city))) {
          notifyAdminIds.add(a.id);
        }
      }
    }

    if (notifyAdminIds.size > 0) {
      await prisma.notification.createMany({
        data: Array.from(notifyAdminIds).map((adminId) => ({
          userId: adminId,
          type: 'SYSTEM' as const,
          title: isSuspendedAppeal
            ? 'Suspended Courier Sent Appeal Message'
            : 'Courier Applicant Replied',
          message: isSuspendedAppeal
            ? `${app.user.name} (${app.city}) sent a suspension inquiry/appeal message.`
            : `${app.user.name} (${app.city}) replied with updated verification details.`,
          region: app.city,
          data: { applicationId: app.id, url: '/admin/couriers?tab=applications' },
        })),
      });
    }

    await recordPortalActivity({
      actorId: session.user.id,
      actorRole: 'COURIER',
      action: isSuspendedAppeal
        ? 'COURIER_APPEAL_MESSAGE_SENT'
        : 'COURIER_APPLICATION_REPLY_SENT',
      summary: isSuspendedAppeal
        ? `Sent suspension appeal message: "${d.content.slice(0, 140)}"`
        : `Replied on courier verification thread: "${d.content.slice(0, 140)}"`,
      city: app.city,
      metadata: { applicationId: app.id, hasAttachment: Boolean(d.attachmentUrl) },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, message }, { status: 201 });
  } catch (error) {
    console.error('[CourierApplyMessages POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to send reply' }, { status: 500 });
  }
}
