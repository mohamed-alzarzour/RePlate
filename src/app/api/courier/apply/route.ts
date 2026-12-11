// API Route: GET / POST /api/courier/apply
// Customer-initiated Hybrid "Become a Courier" application routed strictly to that city's area admins.
import { NextRequest, NextResponse } from 'next/server';
import { VehicleType } from '@prisma/client';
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

const safeImageUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
    'Document URL must be a valid http(s) or relative path'
  )
  .transform((v) => (v && v.length > 0 ? v : null));

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const applyCourierSchema = z.object({
  city: z.string().trim().min(2, 'Please specify the city you want to deliver in').max(100),
  phone: z.string().trim().min(7, 'Please provide a valid phone number').max(30),
  vehicleType: z.nativeEnum(VehicleType).default(VehicleType.MOTORCYCLE),
  licensePlate: optionalTrimmed(30),
  licenseNumber: optionalTrimmed(60),
  nationalIdNumber: optionalTrimmed(40),
  licenseImageUrl: safeImageUrl,
  vehicleImageUrl: safeImageUrl,
  notes: optionalTrimmed(1000),
});

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        courierProfile: {
          select: { city: true, vehicleType: true, licensePlate: true },
        },
        addresses: {
          where: { isActive: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
          take: 1,
          select: { city: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const application = await prisma.courierApplication.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: {
        reviewedByAdmin: {
          select: { id: true, name: true, employeeNumber: true, adminTier: true },
        },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: {
            sender: { select: { id: true, name: true, role: true } },
          },
        },
      },
    });

    return NextResponse.json({
      currentRole: user.role,
      userDefaults: {
        phone: user.phone || '',
        city: user.courierProfile?.city || user.addresses?.[0]?.city || '',
      },
      application,
    });
  } catch (error) {
    console.error('[CourierApply GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load courier application' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'Account unavailable' }, { status: 403 });
    }

    if (user.role === 'COURIER') {
      return NextResponse.json(
        { error: 'Your account is already approved as a courier.' },
        { status: 400 }
      );
    }

    if (user.role !== 'CUSTOMER') {
      return NextResponse.json(
        { error: 'Only customer accounts can apply to become a courier.' },
        { status: 403 }
      );
    }

    const existingActive = await prisma.courierApplication.findFirst({
      where: {
        userId: user.id,
        status: { in: ['PENDING', 'MORE_INFO_REQUESTED', 'SUSPENDED'] },
      },
      select: { id: true, status: true },
    });

    if (existingActive) {
      return NextResponse.json(
        {
          error:
            existingActive.status === 'SUSPENDED'
              ? 'Your courier access is currently suspended. Use the appeal chat on this page to contact your area admin.'
              : 'You already have an active courier application under review. Reply on your existing thread instead.',
        },
        { status: 409 }
      );
    }

    const body = await request.json();
    const parsed = applyCourierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid application data' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (
      (data.vehicleType === 'MOTORCYCLE' || data.vehicleType === 'CAR') &&
      !data.licensePlate
    ) {
      return NextResponse.json(
        { error: 'License plate is required for motorcycle and car deliveries.' },
        { status: 400 }
      );
    }

    const application = await prisma.courierApplication.create({
      data: {
        userId: user.id,
        city: data.city,
        phone: data.phone,
        vehicleType: data.vehicleType,
        licensePlate: data.licensePlate,
        licenseNumber: data.licenseNumber,
        nationalIdNumber: data.nationalIdNumber,
        licenseImageUrl: data.licenseImageUrl,
        vehicleImageUrl: data.vehicleImageUrl,
        notes: data.notes,
        status: 'PENDING',
        ...(data.notes
          ? {
              messages: {
                create: {
                  senderId: user.id,
                  isFromAdmin: false,
                  content: data.notes,
                },
              },
            }
          : {}),
      },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { id: true, name: true, role: true } } },
        },
      },
    });

    // Notify ONLY active City & Regional admins covering this city (NEVER Global Super Admins)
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

    const targetAreaAdmins = allAdmins.filter((a) => {
      const tier = resolveAdminTier(a);
      if (tier === 'GLOBAL') return false;
      const effectiveCities = getEffectiveAdminCities(a as AdminHierarchyNode, allAdmins, 'region');
      return effectiveCities.some((c) => areCitiesMatching(c, data.city));
    });

    if (targetAreaAdmins.length > 0) {
      await prisma.notification.createMany({
        data: targetAreaAdmins.map((admin) => ({
          userId: admin.id,
          type: 'SYSTEM' as const,
          title: 'New Courier Application',
          message: `${user.name} applied to become a ${data.vehicleType.toLowerCase()} courier in ${data.city}.`,
          region: data.city,
          data: {
            applicationId: application.id,
            url: '/admin/couriers?tab=applications',
          },
        })),
      });
    }

    await recordPortalActivity({
      actorId: user.id,
      actorRole: 'COURIER',
      action: 'COURIER_APPLICATION_SUBMITTED',
      summary: `Submitted courier application for ${data.city} (${data.vehicleType}${data.licensePlate ? `, plate ${data.licensePlate}` : ''})`,
      city: data.city,
      metadata: {
        applicationId: application.id,
        vehicleType: data.vehicleType,
        licensePlate: data.licensePlate ?? null,
      },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, application }, { status: 201 });
  } catch (error) {
    console.error('[CourierApply POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to submit courier application' }, { status: 500 });
  }
}
