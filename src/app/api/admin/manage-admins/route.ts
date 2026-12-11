import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';
import {
  MAX_CITY_ADMIN_CITIES,
  getEffectiveAdminCities,
  getVisibleLogAdminIds,
  isSubordinateCityAdmin,
  resolveAdminTier,
  type AdminHierarchyNode,
} from '@/lib/admin-hierarchy';
import { areCitiesMatching, normalizeCityName } from '@/lib/city-match';
import { WORLD_CITY_REGIONS, normalizeJurisdictionCities } from '@/lib/world-cities';
import { WORLD_COUNTRIES } from '@/lib/world-countries';
import { normalizeEmail, strongPasswordSchema } from '@/lib/security';

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const adminTierSchema = z.enum(['GLOBAL', 'REGION', 'CITY']);

const createAdminSchema = z
  .object({
    firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(80).optional(),
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
    surname: optionalTrimmed(80),
    email: z.string().trim().email('Invalid email address'),
    phone: optionalTrimmed(35),
    employeeNumber: optionalTrimmed(40),
    department: optionalTrimmed(80),
    jobTitle: optionalTrimmed(100),
    adminNotes: optionalTrimmed(500),
    password: strongPasswordSchema,
    adminTier: adminTierSchema.optional(),
    adminScopeRegion: optionalTrimmed(100),
    supervisorId: optionalTrimmed(80),
    adminJurisdiction: z.array(z.string().trim().min(1).max(100)).default([]),
  })
  .refine((data) => Boolean(data.firstName || data.name), {
    message: 'Name or first name is required',
    path: ['name'],
  });

const updateAdminSchema = z.object({
  id: z.string().min(1, 'Admin ID is required'),
  firstName: z.string().trim().min(2, 'First name must be at least 2 characters').max(80).optional(),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
  surname: optionalTrimmed(80),
  phone: optionalTrimmed(35),
  employeeNumber: optionalTrimmed(40),
  department: optionalTrimmed(80),
  jobTitle: optionalTrimmed(100),
  adminNotes: optionalTrimmed(500),
  adminTier: adminTierSchema.optional(),
  adminScopeRegion: optionalTrimmed(100),
  supervisorId: optionalTrimmed(80),
  adminJurisdiction: z.array(z.string().trim().min(1).max(100)).optional(),
  isActive: z.boolean().optional(),
});

const ADMIN_PUBLIC_SELECT = {
  id: true,
  name: true,
  surname: true,
  email: true,
  phone: true,
  employeeNumber: true,
  department: true,
  jobTitle: true,
  adminNotes: true,
  adminTier: true,
  adminScopeRegion: true,
  supervisorId: true,
  supervisor: {
    select: {
      id: true,
      name: true,
      email: true,
      employeeNumber: true,
    },
  },
  role: true,
  isActive: true,
  adminJurisdiction: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

function composeFullName(firstName?: string, name?: string, surname?: string | null): string {
  if (firstName) {
    return surname ? `${firstName.trim()} ${surname.trim()}` : firstName.trim();
  }
  const base = (name || '').trim();
  if (
    surname &&
    !base.toLocaleLowerCase('tr-TR').endsWith(` ${surname.trim().toLocaleLowerCase('tr-TR')}`)
  ) {
    return `${base} ${surname.trim()}`;
  }
  return base;
}

function findCityOutsideRegionalScope(
  requestedCities: string[],
  callerNode: AdminHierarchyNode,
  allAdmins: AdminHierarchyNode[]
): string | null {
  const allowedCities = getEffectiveAdminCities(callerNode, allAdmins, 'region');
  if (allowedCities.length > 0) {
    for (const city of requestedCities) {
      const ok = allowedCities.some((allowed) => areCitiesMatching(allowed, city));
      if (!ok) return city;
    }
    return null;
  }

  // Fallback for custom non-preset regions with no direct cities yet:
  // disallow cities known to belong to another preset country or world region.
  const callerRegionKey = normalizeCityName(callerNode.adminScopeRegion);
  for (const city of requestedCities) {
    for (const country of WORLD_COUNTRIES) {
      const countryMatchesCity = country.cities.some((c) => areCitiesMatching(c, city));
      if (
        countryMatchesCity &&
        normalizeCityName(country.name) !== callerRegionKey &&
        !country.aliases.some((alias) => normalizeCityName(alias) === callerRegionKey) &&
        normalizeCityName(country.regionLabel) !== callerRegionKey
      ) {
        return city;
      }
    }
    for (const preset of WORLD_CITY_REGIONS) {
      const presetMatchesCity = preset.cities.some((c) => areCitiesMatching(c, city));
      if (
        presetMatchesCity &&
        normalizeCityName(preset.label) !== callerRegionKey &&
        normalizeCityName(preset.id) !== callerRegionKey
      ) {
        return city;
      }
    }
  }
  return null;
}

async function countActiveGlobalAdmins(): Promise<number> {
  const activeAdmins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: {
      id: true,
      adminTier: true,
      adminScopeRegion: true,
      adminJurisdiction: true,
    },
  });
  return activeAdmins.filter((a) => resolveAdminTier(a) === 'GLOBAL').length;
}

async function cleanupDepartedAdminWork(
  tx: Prisma.TransactionClient,
  departedAdmin: {
    id: string;
    name: string;
    adminTier: string | null;
    adminScopeRegion: string | null;
    supervisorId: string | null;
    adminJurisdiction: string[];
  },
  reasonLabel: 'deactivated' | 'revoked'
) {
  let unclaimedModRequests = 0;
  let reopenedTickets = 0;
  let flaggedInternalTickets = 0;
  let detachedSubordinates = 0;

  if (tx.modificationRequest && typeof tx.modificationRequest.updateMany === 'function') {
    const res = await tx.modificationRequest.updateMany({
      where: {
        assignedAdminId: departedAdmin.id,
        status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
      },
      data: { assignedAdminId: null },
    });
    unclaimedModRequests = res?.count ?? 0;
  }

  if (tx.supportTicket && typeof tx.supportTicket.updateMany === 'function') {
    const custRes = await tx.supportTicket.updateMany({
      where: {
        channel: 'CUSTOMER_SUPPORT',
        handledByAdminId: departedAdmin.id,
        status: 'IN_PROGRESS',
      },
      data: { status: 'OPEN', handledByAdminId: null },
    });
    reopenedTickets = custRes?.count ?? 0;

    const internalRes = await tx.supportTicket.updateMany({
      where: {
        channel: 'ADMIN_INTERNAL',
        targetAdminId: departedAdmin.id,
        status: { in: ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER'] },
      },
      data: { priority: 'URGENT' },
    });
    flaggedInternalTickets = internalRes?.count ?? 0;
  }

  if (tx.user && typeof tx.user.updateMany === 'function') {
    const detRes = await tx.user.updateMany({
      where: { supervisorId: departedAdmin.id },
      data: { supervisorId: null },
    });
    detachedSubordinates = detRes?.count ?? 0;
  }

  if (
    departedAdmin.supervisorId &&
    tx.notification &&
    typeof tx.notification.create === 'function'
  ) {
    await tx.notification.create({
      data: {
        userId: departedAdmin.supervisorId,
        type: 'SYSTEM',
        title: `Subordinate Admin ${reasonLabel === 'deactivated' ? 'Deactivated' : 'Revoked'}`,
        message: `${departedAdmin.name} was ${reasonLabel}. ${unclaimedModRequests} pending change request(s) were unclaimed and ${reopenedTickets} in-progress support ticket(s) were returned to OPEN.`,
        region: departedAdmin.adminJurisdiction[0] || departedAdmin.adminScopeRegion || null,
        data: {
          departedAdminId: departedAdmin.id,
          unclaimedModRequests,
          reopenedTickets,
          url: '/admin/support',
        },
      },
    });
  }

  return {
    unclaimedModRequests,
    reopenedTickets,
    flaggedInternalTickets,
    detachedSubordinates,
  };
}

async function getAuthenticatedAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: 'Unauthorized', status: 401 as const, user: null };
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      adminJurisdiction: true,
      adminTier: true,
      adminScopeRegion: true,
      supervisorId: true,
    },
  });
  if (!user || !user.isActive || user.role !== 'ADMIN') {
    return { error: 'Forbidden', status: 403 as const, user: null };
  }
  return { error: null, status: 200 as const, user };
}

export async function GET() {
  try {
    const authResult = await getAuthenticatedAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const callerTier = resolveAdminTier({
      adminTier: authResult.user.adminTier,
      adminJurisdiction: authResult.user.adminJurisdiction,
      adminScopeRegion: authResult.user.adminScopeRegion,
    });
    const callerIsGlobal = callerTier === 'GLOBAL';

    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: ADMIN_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    // Respect pyramid visibility:
    // - Super Admin sees all admins + internal notes
    // - Region-access Normal Admin sees themselves + their subordinate City Admins (no internal notes)
    // - City-access Normal Admin sees only themselves (no internal notes)
    const callerNode: AdminHierarchyNode = {
      id: authResult.user.id,
      name: authResult.user.name,
      email: authResult.user.email,
      adminTier: callerTier,
      adminScopeRegion: authResult.user.adminScopeRegion ?? null,
      supervisorId: authResult.user.supervisorId ?? null,
      adminJurisdiction: authResult.user.adminJurisdiction || [],
    };
    const allowedIds = getVisibleLogAdminIds(callerNode, allAdmins);
    const callerEffectiveCities =
      callerTier === 'REGION' ? getEffectiveAdminCities(callerNode, allAdmins, 'region') : [];

    const visibleAdmins =
      allowedIds === null
        ? allAdmins
        : allAdmins
            .filter((a) => allowedIds.includes(a.id))
            .map((a) => ({ ...a, adminNotes: null }));

    return NextResponse.json({
      admins: visibleAdmins,
      isCurrentGlobalAdmin: callerIsGlobal,
      canCreateCityAdmins: callerTier === 'GLOBAL' || callerTier === 'REGION',
      currentAdminTier: callerTier,
      currentAdminId: authResult.user.id,
      currentAdminScopeRegion: authResult.user.adminScopeRegion ?? null,
      callerEffectiveCities,
    });
  } catch (error) {
    console.error('[ManageAdmins GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch admins' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await getAuthenticatedAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    // RBAC: Super Admin (Global) can create any tier; Regional Admin (Tier 2) can create City Admins in their region
    const callerTier = resolveAdminTier({
      adminTier: authResult.user.adminTier,
      adminJurisdiction: authResult.user.adminJurisdiction,
      adminScopeRegion: authResult.user.adminScopeRegion,
    });
    if (callerTier !== 'GLOBAL' && callerTier !== 'REGION') {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) or Regional Admins can create administrator accounts' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const validated = createAdminSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const {
      firstName,
      name: rawName,
      surname,
      phone,
      employeeNumber,
      department,
      jobTitle,
      adminNotes,
      password,
      adminTier: requestedTier,
      adminScopeRegion,
      supervisorId,
    } = validated.data;

    if (callerTier === 'REGION' && requestedTier && requestedTier !== 'CITY') {
      return NextResponse.json(
        { error: 'Regional Admins can only create City Admin accounts within their assigned region' },
        { status: 403 }
      );
    }

    const email = normalizeEmail(validated.data.email);
    const fullName = composeFullName(firstName, rawName, surname);
    const cleanJurisdictions = normalizeJurisdictionCities(validated.data.adminJurisdiction);

    const effectiveTier =
      callerTier === 'REGION'
        ? 'CITY'
        : (requestedTier ?? (cleanJurisdictions.length === 0 ? 'GLOBAL' : 'CITY'));
    const finalJurisdictions = effectiveTier === 'GLOBAL' ? [] : cleanJurisdictions;
    const finalScopeRegion =
      callerTier === 'REGION'
        ? (authResult.user.adminScopeRegion ?? null)
        : effectiveTier === 'GLOBAL'
          ? null
          : (adminScopeRegion ?? null);
    const finalSupervisorId =
      callerTier === 'REGION'
        ? authResult.user.id
        : effectiveTier === 'GLOBAL'
          ? null
          : (supervisorId ?? null);

    if (effectiveTier === 'REGION' && !finalScopeRegion) {
      return NextResponse.json(
        { error: 'Please specify a country or region for a Regional Admin account' },
        { status: 400 }
      );
    }

    if (effectiveTier === 'CITY') {
      if (finalJurisdictions.length === 0) {
        return NextResponse.json(
          { error: 'Please assign at least one city for a City Admin account' },
          { status: 400 }
        );
      }
      if (finalJurisdictions.length > MAX_CITY_ADMIN_CITIES) {
        return NextResponse.json(
          {
            error: `A city-level Normal Admin can be assigned at most ${MAX_CITY_ADMIN_CITIES} cities`,
          },
          { status: 400 }
        );
      }
    }

    // Regional Admins may only assign cities strictly inside their own region
    if (callerTier === 'REGION') {
      const allAdmins = await prisma.user.findMany({
        where: { role: 'ADMIN' },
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
      const callerNode: AdminHierarchyNode = {
        id: authResult.user.id,
        name: authResult.user.name,
        email: authResult.user.email,
        adminTier: 'REGION',
        adminScopeRegion: authResult.user.adminScopeRegion ?? null,
        supervisorId: authResult.user.supervisorId ?? null,
        adminJurisdiction: authResult.user.adminJurisdiction || [],
      };
      const outOfScopeCity = findCityOutsideRegionalScope(
        finalJurisdictions,
        callerNode,
        allAdmins
      );
      if (outOfScopeCity) {
        return NextResponse.json(
          {
            error: `City "${outOfScopeCity}" is outside your regional jurisdiction (${authResult.user.adminScopeRegion || 'assigned region'}).`,
          },
          { status: 403 }
        );
      }
    }

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists' }, { status: 409 });
    }

    if (employeeNumber) {
      const existingEmp = await prisma.user.findUnique({
        where: { employeeNumber },
        select: { id: true },
      });
      if (existingEmp) {
        return NextResponse.json(
          { error: `Employee number "${employeeNumber}" is already assigned to another staff member` },
          { status: 409 }
        );
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Explicit select guarantees passwordHash is NEVER returned
    const newAdmin = await prisma.user.create({
      data: {
        name: fullName,
        surname: surname ?? null,
        email,
        phone: phone ?? null,
        employeeNumber: employeeNumber ?? null,
        department: department ?? null,
        jobTitle:
          jobTitle ??
          (effectiveTier === 'GLOBAL'
            ? 'Super Administrator'
            : effectiveTier === 'REGION'
              ? 'Regional Operations Admin'
              : 'City Operations Admin'),
        adminNotes: callerTier === 'GLOBAL' ? (adminNotes ?? null) : null,
        adminTier: effectiveTier,
        adminScopeRegion: finalScopeRegion,
        supervisorId: finalSupervisorId,
        passwordHash: hashedPassword,
        role: 'ADMIN',
        adminJurisdiction: finalJurisdictions,
        emailVerified: true,
      },
      select: ADMIN_PUBLIC_SELECT,
    });

    await createAuditLog({
      action: 'ADMIN_CREATED',
      adminId: authResult.user.id,
      targetId: newAdmin.id,
      targetType: 'USER',
      details: buildRichAuditDetails({
        summary: `Created ${effectiveTier === 'GLOBAL' ? 'Super Admin (Global)' : effectiveTier === 'REGION' ? `Regional Admin (${finalScopeRegion})` : `City Admin (${finalJurisdictions.join(', ')})`} account for ${fullName} (${email})`,
        entityName: fullName,
        city: finalJurisdictions[0] || finalScopeRegion || null,
        metadata: {
          email,
          phone: phone ?? null,
          employeeNumber: employeeNumber ?? null,
          department: department ?? null,
          adminTier: effectiveTier,
          adminScopeRegion: finalScopeRegion,
          jurisdiction: finalJurisdictions,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, admin: newAdmin }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: 'Email or employee number already exists' },
        { status: 409 }
      );
    }
    console.error('[ManageAdmins POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create admin' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authResult = await getAuthenticatedAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }
    const callerTier = resolveAdminTier({
      adminTier: authResult.user.adminTier,
      adminJurisdiction: authResult.user.adminJurisdiction,
      adminScopeRegion: authResult.user.adminScopeRegion,
    });
    if (callerTier !== 'GLOBAL' && callerTier !== 'REGION') {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) or Regional Admins can modify administrator accounts' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    if (input.id === authResult.user.id && input.isActive === false) {
      return NextResponse.json({ error: 'You cannot deactivate your own account' }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: input.id },
      select: {
        id: true,
        role: true,
        name: true,
        surname: true,
        email: true,
        phone: true,
        employeeNumber: true,
        department: true,
        jobTitle: true,
        isActive: true,
        adminTier: true,
        adminScopeRegion: true,
        supervisorId: true,
        adminJurisdiction: true,
      },
    });
    if (!target || target.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin not found' }, { status: 404 });
    }

    if (callerTier === 'REGION') {
      const callerNode: AdminHierarchyNode = {
        id: authResult.user.id,
        name: authResult.user.name,
        email: authResult.user.email,
        adminTier: 'REGION',
        adminScopeRegion: authResult.user.adminScopeRegion ?? null,
        supervisorId: authResult.user.supervisorId ?? null,
        adminJurisdiction: authResult.user.adminJurisdiction || [],
      };
      if (!isSubordinateCityAdmin(callerNode, target)) {
        return NextResponse.json(
          { error: 'Regional Admins can only manage subordinate City Admins within their region' },
          { status: 403 }
        );
      }
      if (input.adminTier && input.adminTier !== 'CITY') {
        return NextResponse.json(
          { error: 'Regional Admins cannot promote an admin to Regional or Global tier' },
          { status: 403 }
        );
      }
      if (input.adminJurisdiction !== undefined) {
        const cleanEditCities = normalizeJurisdictionCities(input.adminJurisdiction);
        const allAdmins = await prisma.user.findMany({
          where: { role: 'ADMIN' },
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
        const outOfScopeCity = findCityOutsideRegionalScope(cleanEditCities, callerNode, allAdmins);
        if (outOfScopeCity) {
          return NextResponse.json(
            {
              error: `City "${outOfScopeCity}" is outside your regional jurisdiction (${authResult.user.adminScopeRegion || 'assigned region'}).`,
            },
            { status: 403 }
          );
        }
      }
    }

    if (input.employeeNumber && input.employeeNumber !== target.employeeNumber) {
      const conflict = await prisma.user.findUnique({
        where: { employeeNumber: input.employeeNumber },
        select: { id: true },
      });
      if (conflict && conflict.id !== target.id) {
        return NextResponse.json(
          { error: `Employee number "${input.employeeNumber}" is already assigned` },
          { status: 409 }
        );
      }
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (input.firstName !== undefined || input.name !== undefined || input.surname !== undefined) {
      const nextSurname = input.surname !== undefined ? input.surname : target.surname;
      if (input.firstName !== undefined || input.name !== undefined) {
        updateData.name = composeFullName(input.firstName, input.name, nextSurname);
      }
      if (input.surname !== undefined) {
        updateData.surname = nextSurname;
      }
    }
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.employeeNumber !== undefined) updateData.employeeNumber = input.employeeNumber;
    if (input.department !== undefined) updateData.department = input.department;
    if (input.jobTitle !== undefined) updateData.jobTitle = input.jobTitle;
    if (callerTier === 'GLOBAL' && input.adminNotes !== undefined) {
      updateData.adminNotes = input.adminNotes;
    }

    const currentTier = resolveAdminTier({
      adminTier: target.adminTier,
      adminJurisdiction: target.adminJurisdiction,
      adminScopeRegion: target.adminScopeRegion,
    });
    const nextTier = input.adminTier ?? currentTier;

    // Last-Super-Admin Lockout Protection: never deactivate or downgrade the sole active GLOBAL admin
    const isLosingGlobalStatus =
      currentTier === 'GLOBAL' &&
      target.isActive &&
      (input.isActive === false || nextTier !== 'GLOBAL');
    if (isLosingGlobalStatus) {
      const activeGlobalCount = await countActiveGlobalAdmins();
      if (activeGlobalCount <= 1) {
        return NextResponse.json(
          {
            error:
              'Cannot deactivate or downgrade the last active Global Super Admin. Promote or create another Super Admin first.',
          },
          { status: 400 }
        );
      }
    }

    if (nextTier === 'GLOBAL') {
      updateData.adminTier = 'GLOBAL';
      updateData.adminJurisdiction = [];
      updateData.adminScopeRegion = null;
      updateData.supervisor = { disconnect: true };
    } else if (nextTier === 'REGION') {
      const nextRegion =
        input.adminScopeRegion !== undefined ? input.adminScopeRegion : target.adminScopeRegion;
      if (!nextRegion) {
        return NextResponse.json(
          { error: 'Please specify a country or region for a Regional Admin account' },
          { status: 400 }
        );
      }
      updateData.adminTier = 'REGION';
      updateData.adminScopeRegion = nextRegion;
      if (input.adminJurisdiction !== undefined) {
        updateData.adminJurisdiction = normalizeJurisdictionCities(input.adminJurisdiction);
      }
      if (input.supervisorId !== undefined) {
        if (input.supervisorId && input.supervisorId !== input.id) {
          updateData.supervisor = { connect: { id: input.supervisorId } };
        } else {
          updateData.supervisor = { disconnect: true };
        }
      }
    } else {
      const nextCities =
        input.adminJurisdiction !== undefined
          ? normalizeJurisdictionCities(input.adminJurisdiction)
          : target.adminJurisdiction;
      if (nextCities.length === 0) {
        return NextResponse.json(
          { error: 'Please assign at least one city for a City Admin account' },
          { status: 400 }
        );
      }
      if (nextCities.length > MAX_CITY_ADMIN_CITIES) {
        return NextResponse.json(
          {
            error: `A city-level Normal Admin can be assigned at most ${MAX_CITY_ADMIN_CITIES} cities`,
          },
          { status: 400 }
        );
      }
      updateData.adminTier = 'CITY';
      if (input.adminJurisdiction !== undefined) {
        updateData.adminJurisdiction = nextCities;
      }
      if (callerTier === 'REGION') {
        updateData.adminScopeRegion = authResult.user.adminScopeRegion ?? target.adminScopeRegion;
      } else {
        if (input.adminScopeRegion !== undefined) {
          updateData.adminScopeRegion = input.adminScopeRegion;
        }
        if (input.supervisorId !== undefined) {
          if (input.supervisorId && input.supervisorId !== input.id) {
            updateData.supervisor = { connect: { id: input.supervisorId } };
          } else {
            updateData.supervisor = { disconnect: true };
          }
        }
      }
    }

    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
      updateData.tokenVersion = { increment: 1 };
    }

    let updated;
    let cleanupSummary:
      | {
          unclaimedModRequests: number;
          reopenedTickets: number;
          flaggedInternalTickets: number;
          detachedSubordinates: number;
        }
      | undefined;

    if (input.isActive === false && target.isActive) {
      const txResult = await prisma.$transaction(async (tx) => {
        const updatedAdmin = await tx.user.update({
          where: { id: input.id },
          data: updateData,
          select: ADMIN_PUBLIC_SELECT,
        });
        const cleanup = await cleanupDepartedAdminWork(tx, target, 'deactivated');
        return { updatedAdmin, cleanup };
      });
      updated = txResult.updatedAdmin;
      cleanupSummary = txResult.cleanup;
    } else {
      updated = await prisma.user.update({
        where: { id: input.id },
        data: updateData,
        select: ADMIN_PUBLIC_SELECT,
      });
    }

    const adminChanges = computeFieldChanges(
      {
        name: target.name,
        phone: target.phone,
        employeeNumber: target.employeeNumber,
        department: target.department,
        jobTitle: target.jobTitle,
        adminTier: target.adminTier,
        adminScopeRegion: target.adminScopeRegion,
        adminJurisdiction: target.adminJurisdiction,
        isActive: target.isActive,
      },
      {
        name: updated.name,
        phone: updated.phone,
        employeeNumber: updated.employeeNumber,
        department: updated.department,
        jobTitle: updated.jobTitle,
        adminTier: updated.adminTier,
        adminScopeRegion: updated.adminScopeRegion,
        adminJurisdiction: updated.adminJurisdiction,
        isActive: updated.isActive,
      },
      {
        name: 'Full Name',
        phone: 'Phone',
        employeeNumber: 'Employee #',
        department: 'Department',
        jobTitle: 'Job Title',
        adminTier: 'Admin Tier',
        adminScopeRegion: 'Scope Region',
        adminJurisdiction: 'Assigned Cities',
        isActive: 'Account Active',
      }
    );

    await createAuditLog({
      action: input.isActive === false ? 'USER_BANNED' : 'ADMIN_UPDATED',
      adminId: authResult.user.id,
      targetId: updated.id,
      targetType: 'USER',
      details: buildRichAuditDetails({
        summary:
          input.isActive === false
            ? `Deactivated administrator ${updated.name} (${updated.email})`
            : `Updated administrator ${updated.name} (${adminChanges.length} field${adminChanges.length === 1 ? '' : 's'} changed)`,
        entityName: updated.name,
        city: updated.adminJurisdiction[0] || updated.adminScopeRegion || null,
        changes: adminChanges,
        metadata: {
          email: updated.email,
          employeeNumber: updated.employeeNumber,
          adminTier: updated.adminTier,
          adminScopeRegion: updated.adminScopeRegion,
          ...(cleanupSummary ? { cleanup: cleanupSummary } : {}),
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({
      success: true,
      admin: updated,
      ...(cleanupSummary ? { cleanup: cleanupSummary } : {}),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Employee number already assigned' }, { status: 409 });
    }
    console.error('[ManageAdmins PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update admin' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authResult = await getAuthenticatedAdmin();
    if (!authResult.user) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }
    const callerTier = resolveAdminTier({
      adminTier: authResult.user.adminTier,
      adminJurisdiction: authResult.user.adminJurisdiction,
      adminScopeRegion: authResult.user.adminScopeRegion,
    });
    if (callerTier !== 'GLOBAL' && callerTier !== 'REGION') {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) or Regional Admins can revoke admin privileges' },
        { status: 403 }
      );
    }

    const adminId = request.nextUrl.searchParams.get('id');
    if (!adminId) {
      return NextResponse.json({ error: 'Admin ID is required' }, { status: 400 });
    }
    if (adminId === authResult.user.id) {
      return NextResponse.json({ error: 'You cannot revoke your own admin role' }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: adminId },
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
    });
    if (!target || target.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin not found' }, { status: 404 });
    }

    // Last-Super-Admin Lockout Protection: never revoke the sole active GLOBAL Super Admin
    if (resolveAdminTier(target) === 'GLOBAL' && target.isActive !== false) {
      const activeGlobalCount = await countActiveGlobalAdmins();
      if (activeGlobalCount <= 1) {
        return NextResponse.json(
          {
            error:
              'Cannot revoke the last active Global Super Admin. Promote or create another Super Admin first.',
          },
          { status: 400 }
        );
      }
    }

    if (callerTier === 'REGION') {
      const callerNode: AdminHierarchyNode = {
        id: authResult.user.id,
        name: authResult.user.name,
        email: authResult.user.email,
        adminTier: 'REGION',
        adminScopeRegion: authResult.user.adminScopeRegion ?? null,
        supervisorId: authResult.user.supervisorId ?? null,
        adminJurisdiction: authResult.user.adminJurisdiction || [],
      };
      if (!isSubordinateCityAdmin(callerNode, target)) {
        return NextResponse.json(
          { error: 'Regional Admins can only revoke subordinate City Admins within their region' },
          { status: 403 }
        );
      }
    }

    const cleanupSummary = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: adminId },
        data: {
          role: 'CUSTOMER',
          adminTier: 'CITY',
          adminScopeRegion: null,
          supervisorId: null,
          adminJurisdiction: [],
          tokenVersion: { increment: 1 },
        },
      });
      return cleanupDepartedAdminWork(tx, target, 'revoked');
    });

    await createAuditLog({
      action: 'ADMIN_REVOKED',
      adminId: authResult.user.id,
      adminScopeRegion: target.adminScopeRegion || target.adminJurisdiction[0] || null,
      targetId: adminId,
      targetType: 'USER',
      details: buildRichAuditDetails({
        summary: `Revoked administrator privileges for ${target.name} (${target.email}) and converted account to CUSTOMER`,
        entityName: target.name,
        city: target.adminJurisdiction[0] || target.adminScopeRegion || null,
        changes: [
          { field: 'role', label: 'Account Role', from: 'ADMIN', to: 'CUSTOMER' },
        ],
        metadata: {
          email: target.email,
          previousTier: target.adminTier,
          previousScopeRegion: target.adminScopeRegion,
          previousJurisdiction: target.adminJurisdiction,
          cleanup: cleanupSummary,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, cleanup: cleanupSummary });
  } catch (error) {
    console.error('[ManageAdmins DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to revoke admin' }, { status: 500 });
  }
}
