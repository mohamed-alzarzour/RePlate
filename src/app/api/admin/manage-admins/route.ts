import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { isGlobalAdmin } from '@/lib/admin-jurisdiction';
import { normalizeJurisdictionCities } from '@/lib/world-cities';
import { normalizeEmail, strongPasswordSchema } from '@/lib/security';

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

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
  if (surname && !base.toLocaleLowerCase('tr-TR').endsWith(` ${surname.trim().toLocaleLowerCase('tr-TR')}`)) {
    return `${base} ${surname.trim()}`;
  }
  return base;
}

async function getAuthenticatedAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: 'Unauthorized', status: 401 as const, user: null };
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, isActive: true, adminJurisdiction: true },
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

    const callerIsGlobal = isGlobalAdmin(authResult.user.adminJurisdiction);

    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: ADMIN_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    // Hide internal Super Admin HR notes from regional admins
    const sanitizedAdmins = callerIsGlobal
      ? admins
      : admins.map((a) => ({ ...a, adminNotes: null }));

    return NextResponse.json({
      admins: sanitizedAdmins,
      isCurrentGlobalAdmin: callerIsGlobal,
      currentAdminId: authResult.user.id,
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

    // Strict RBAC: ONLY Super Administrators (Global) may create administrator accounts
    if (!isGlobalAdmin(authResult.user.adminJurisdiction)) {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) can create administrator accounts' },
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
    } = validated.data;

    const email = normalizeEmail(validated.data.email);
    const fullName = composeFullName(firstName, rawName, surname);
    const cleanJurisdictions = normalizeJurisdictionCities(validated.data.adminJurisdiction);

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
          (cleanJurisdictions.length === 0 ? 'Super Administrator' : 'Regional Operations Admin'),
        adminNotes: adminNotes ?? null,
        passwordHash: hashedPassword,
        role: 'ADMIN',
        adminJurisdiction: cleanJurisdictions,
        emailVerified: true,
      },
      select: ADMIN_PUBLIC_SELECT,
    });

    await createAuditLog({
      action: 'USER_ROLE_CHANGED',
      adminId: authResult.user.id,
      targetId: newAdmin.id,
      targetType: 'USER',
      details: {
        event: 'create_admin',
        name: fullName,
        surname: surname ?? null,
        email,
        phone: phone ?? null,
        employeeNumber: employeeNumber ?? null,
        department: department ?? null,
        jurisdiction: cleanJurisdictions,
      },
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
    if (!isGlobalAdmin(authResult.user.adminJurisdiction)) {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) can modify administrator accounts' },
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
      select: { id: true, role: true, name: true, surname: true, employeeNumber: true },
    });
    if (!target || target.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin not found' }, { status: 404 });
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
    if (input.adminNotes !== undefined) updateData.adminNotes = input.adminNotes;
    if (input.adminJurisdiction !== undefined) {
      updateData.adminJurisdiction = normalizeJurisdictionCities(input.adminJurisdiction);
    }
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await prisma.user.update({
      where: { id: input.id },
      data: updateData,
      select: ADMIN_PUBLIC_SELECT,
    });

    await createAuditLog({
      action: input.isActive === false ? 'USER_BANNED' : 'USER_ROLE_CHANGED',
      adminId: authResult.user.id,
      targetId: updated.id,
      targetType: 'USER',
      details: {
        event: 'update_admin_profile',
        name: updated.name,
        employeeNumber: updated.employeeNumber,
        adminJurisdiction: updated.adminJurisdiction,
        isActive: updated.isActive,
      },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, admin: updated });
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
    if (!isGlobalAdmin(authResult.user.adminJurisdiction)) {
      return NextResponse.json(
        { error: 'Only Super Administrators (Global) can revoke admin privileges' },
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
      select: { id: true, role: true },
    });
    if (!target || target.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin not found' }, { status: 404 });
    }

    await prisma.user.update({
      where: { id: adminId },
      data: {
        role: 'CUSTOMER',
        adminJurisdiction: [],
        tokenVersion: { increment: 1 },
      },
    });

    await createAuditLog({
      action: 'USER_ROLE_CHANGED',
      adminId: authResult.user.id,
      targetId: adminId,
      targetType: 'USER',
      details: { previousRole: 'ADMIN', newRole: 'CUSTOMER' },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[ManageAdmins DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to revoke admin' }, { status: 500 });
  }
}
