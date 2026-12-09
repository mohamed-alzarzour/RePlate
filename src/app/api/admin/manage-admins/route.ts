import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { isGlobalAdmin } from '@/lib/admin-jurisdiction';
import { normalizeEmail, strongPasswordSchema } from '@/lib/security';

const createAdminSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email address'),
  password: strongPasswordSchema,
  adminJurisdiction: z.array(z.string().trim().min(1)).default([]),
});

const updateAdminSchema = z.object({
  id: z.string().min(1, 'Admin ID is required'),
  adminJurisdiction: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

const ADMIN_PUBLIC_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  adminJurisdiction: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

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

    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: ADMIN_PUBLIC_SELECT,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      admins,
      isCurrentGlobalAdmin: isGlobalAdmin(authResult.user.adminJurisdiction),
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

    const body = await request.json();
    const validated = createAdminSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { name, password, adminJurisdiction } = validated.data;
    const email = normalizeEmail(validated.data.email);

    // Prevent privilege escalation: only global admins can create global admins or assign outside their own regions
    const callerIsGlobal = isGlobalAdmin(authResult.user.adminJurisdiction);
    if (!callerIsGlobal) {
      if (adminJurisdiction.length === 0) {
        return NextResponse.json(
          { error: 'Only global administrators can create global administrators' },
          { status: 403 }
        );
      }
      const allowedLower = new Set(
        authResult.user.adminJurisdiction.map((j) => j.toLocaleLowerCase('tr-TR'))
      );
      const unauthorizedRegion = adminJurisdiction.find(
        (j) => !allowedLower.has(j.toLocaleLowerCase('tr-TR'))
      );
      if (unauthorizedRegion) {
        return NextResponse.json(
          { error: `Cannot assign jurisdiction outside your scope: ${unauthorizedRegion}` },
          { status: 403 }
        );
      }
    }

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      return NextResponse.json({ error: 'Email already exists' }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Explicit select guarantees passwordHash is NEVER returned
    const newAdmin = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: hashedPassword,
        role: 'ADMIN',
        adminJurisdiction,
        emailVerified: true,
      },
      select: ADMIN_PUBLIC_SELECT,
    });

    await createAuditLog({
      action: 'USER_ROLE_CHANGED',
      adminId: authResult.user.id,
      targetId: newAdmin.id,
      targetType: 'USER',
      details: { event: 'create_admin', name, email, jurisdiction: adminJurisdiction },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, admin: newAdmin }, { status: 201 });
  } catch (error) {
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
        { error: 'Only global administrators can modify admin accounts' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = updateAdminSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    if (parsed.data.id === authResult.user.id && parsed.data.isActive === false) {
      return NextResponse.json({ error: 'You cannot deactivate your own account' }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.id },
      select: { id: true, role: true },
    });
    if (!target || target.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin not found' }, { status: 404 });
    }

    const updated = await prisma.user.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.adminJurisdiction !== undefined && {
          adminJurisdiction: parsed.data.adminJurisdiction,
        }),
        ...(parsed.data.isActive !== undefined && {
          isActive: parsed.data.isActive,
          tokenVersion: { increment: 1 },
        }),
      },
      select: ADMIN_PUBLIC_SELECT,
    });

    await createAuditLog({
      action: parsed.data.isActive === false ? 'USER_BANNED' : 'USER_ROLE_CHANGED',
      adminId: authResult.user.id,
      targetId: updated.id,
      targetType: 'USER',
      details: {
        adminJurisdiction: updated.adminJurisdiction,
        isActive: updated.isActive,
      },
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, admin: updated });
  } catch (error) {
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
        { error: 'Only global administrators can revoke admin privileges' },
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
