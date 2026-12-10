// API Route: GET / PATCH /api/admin/users/[id] - Inspect or manage user account
import { NextRequest, NextResponse } from 'next/server';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  isUserInAdminScope,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const { id: userId } = await params;

    if (!authRes.ctx.isGlobal) {
      const inScope = await isUserInAdminScope(authRes.ctx, userId);
      if (!inScope) {
        return NextResponse.json(
          { error: 'User is outside your administrative area' },
          { status: 403 }
        );
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        surname: true,
        email: true,
        phone: true,
        avatar: true,
        role: true,
        employeeNumber: true,
        department: true,
        jobTitle: true,
        adminJurisdiction: true,
        emailVerified: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            createdAt: true,
            isRescueOrder: true,
            restaurant: { select: { id: true, name: true, slug: true } },
          },
        },
        addresses: {
          take: 5,
          select: {
            id: true,
            label: true,
            street: true,
            city: true,
            isDefault: true,
          },
        },
        supportTickets: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            subject: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const [totalOrders, orderStats] = await Promise.all([
      prisma.order.count({ where: { customerId: userId } }),
      prisma.order.aggregate({
        where: { customerId: userId, paymentStatus: 'COMPLETED' },
        _sum: { total: true },
        _count: true,
      }),
    ]);

    return NextResponse.json({
      callerIsGlobalAdmin: authRes.ctx.isGlobal,
      isReadOnlyOversight: authRes.ctx.isGlobal,
      user: {
        ...user,
        stats: {
          totalOrders,
          completedOrders: orderStats._count,
          totalSpent: orderStats._sum.total || 0,
        },
      },
    });
  } catch (error) {
    console.error('[AdminUser GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch user details' }, { status: 500 });
  }
}

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.nativeEnum(UserRole).optional(),
  emailVerified: z.boolean().optional(),
  reason: z.string().trim().max(500).optional(),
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

    const { id: userId } = await params;

    const inScope = await isUserInAdminScope(ctx, userId);
    if (!inScope) {
      return NextResponse.json(
        { error: 'User is outside your administrative area' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid user update' },
        { status: 400 }
      );
    }

    if (userId === ctx.adminId && (parsed.data.isActive === false || parsed.data.role)) {
      return NextResponse.json(
        { error: 'You cannot ban or demote your own account' },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, role: true, isActive: true, email: true },
    });

    if (!target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Only global admins can promote to ADMIN or modify existing ADMIN accounts
    if ((target.role === 'ADMIN' || parsed.data.role === 'ADMIN') && !ctx.isGlobal) {
      return NextResponse.json(
        { error: 'Only global administrators can assign or modify admin roles' },
        { status: 403 }
      );
    }

    const shouldRevokeJwt =
      (parsed.data.isActive !== undefined && parsed.data.isActive !== target.isActive) ||
      (parsed.data.role !== undefined && parsed.data.role !== target.role);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
        ...(parsed.data.role !== undefined && { role: parsed.data.role }),
        ...(parsed.data.emailVerified !== undefined && { emailVerified: parsed.data.emailVerified }),
        ...(shouldRevokeJwt && { tokenVersion: { increment: 1 } }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        emailVerified: true,
      },
    });

    const clientIp = getClientIP(request);

    if (parsed.data.isActive !== undefined && parsed.data.isActive !== target.isActive) {
      await createAuditLog({
        action: parsed.data.isActive ? 'USER_UNBANNED' : 'USER_BANNED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: parsed.data.isActive
            ? `Reinstated user account ${target.name || target.email} (${target.email})`
            : `Banned user account ${target.name || target.email} (${target.email})${parsed.data.reason ? ` — ${parsed.data.reason}` : ''}`,
          entityName: target.name || target.email,
          city: ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null,
          reason: parsed.data.reason ?? null,
          changes: [
            { field: 'isActive', label: 'Account Active', from: target.isActive, to: parsed.data.isActive },
          ],
          metadata: { email: target.email },
        }),
        ipAddress: clientIp,
      });
    }

    if (parsed.data.role !== undefined && parsed.data.role !== target.role) {
      await createAuditLog({
        action: 'USER_ROLE_CHANGED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: `Changed role of ${target.name || target.email} (${target.email}) from ${target.role} to ${parsed.data.role}`,
          entityName: target.name || target.email,
          city: ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null,
          reason: parsed.data.reason ?? null,
          changes: [
            { field: 'role', label: 'Account Role', from: target.role, to: parsed.data.role },
          ],
          metadata: { email: target.email, from: target.role, to: parsed.data.role },
        }),
        ipAddress: clientIp,
      });
    }

    return NextResponse.json({ success: true, user: updated });
  } catch (error) {
    console.error('[AdminUser PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}
