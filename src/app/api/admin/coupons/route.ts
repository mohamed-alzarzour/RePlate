// API Route: /api/admin/coupons - Full CRUD for discount coupons
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, requireOperationalAdmin } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';

const createCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Code must be at least 3 characters')
    .max(20, 'Code must be 20 characters or fewer')
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, dashes, and underscores'),
  discountType: z.enum(['PERCENT', 'FIXED']),
  value: z.number().positive('Value must be positive'),
  expirationDate: z.string().datetime('Invalid expiration date'),
  usageLimit: z.number().int().positive().optional().nullable(),
  maxUsesPerUser: z.number().int().positive().default(1),
  minOrderAmount: z.number().min(0).optional().nullable(),
  isActive: z.boolean().default(true),
});

const updateCouponSchema = z.object({
  id: z.string().min(1, 'Coupon ID is required'),
  discountType: z.enum(['PERCENT', 'FIXED']).optional(),
  value: z.number().positive().optional(),
  expirationDate: z.string().datetime().optional(),
  usageLimit: z.number().int().positive().optional().nullable(),
  maxUsesPerUser: z.number().int().positive().optional(),
  minOrderAmount: z.number().min(0).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get('active') === 'true';

    const coupons = await prisma.coupon.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ coupons });
  } catch (error) {
    console.error('[Coupons GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch coupons' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const opGuard = requireOperationalAdmin(authRes.ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const body = await request.json();
    const validated = createCouponSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const expDate = new Date(validated.data.expirationDate);
    if (expDate <= new Date()) {
      return NextResponse.json(
        { error: 'Expiration date must be in the future' },
        { status: 400 }
      );
    }

    if (validated.data.discountType === 'PERCENT' && validated.data.value > 100) {
      return NextResponse.json(
        { error: 'Percentage discount cannot exceed 100%' },
        { status: 400 }
      );
    }

    const normalizedCode = validated.data.code.toUpperCase();
    const existing = await prisma.coupon.findUnique({
      where: { code: normalizedCode },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'A coupon with this code already exists' },
        { status: 409 }
      );
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: normalizedCode,
        discountType: validated.data.discountType,
        value: validated.data.value,
        expirationDate: expDate,
        usageLimit: validated.data.usageLimit ?? null,
        maxUsesPerUser: validated.data.maxUsesPerUser,
        minOrderAmount:
          validated.data.minOrderAmount && validated.data.minOrderAmount > 0
            ? validated.data.minOrderAmount
            : null,
        isActive: validated.data.isActive,
      },
    });

    await createAuditLog({
      action: 'COUPON_CREATED',
      adminId: authRes.ctx.adminId,
      targetId: coupon.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Created discount coupon ${coupon.code} (${coupon.discountType === 'PERCENT' ? `${coupon.value}% off` : `₺${coupon.value} off`}, expires ${coupon.expirationDate.toISOString().slice(0, 10)})`,
        entityName: coupon.code,
        city: authRes.ctx.adminJurisdiction[0] || authRes.ctx.adminScopeRegion || null,
        metadata: {
          code: coupon.code,
          discountType: coupon.discountType,
          value: coupon.value,
          minOrderAmount: coupon.minOrderAmount,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, coupon }, { status: 201 });
  } catch (error) {
    console.error('[Coupons POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create coupon' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const opGuard = requireOperationalAdmin(authRes.ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const body = await request.json();
    const parsed = updateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid coupon update' },
        { status: 400 }
      );
    }

    const { id, ...rest } = parsed.data;
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Coupon not found' }, { status: 404 });
    }

    const nextType = rest.discountType ?? existing.discountType;
    const nextValue = rest.value ?? existing.value;
    if (nextType === 'PERCENT' && nextValue > 100) {
      return NextResponse.json(
        { error: 'Percentage discount cannot exceed 100%' },
        { status: 400 }
      );
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...(rest.discountType !== undefined && { discountType: rest.discountType }),
        ...(rest.value !== undefined && { value: rest.value }),
        ...(rest.expirationDate !== undefined && { expirationDate: new Date(rest.expirationDate) }),
        ...(rest.usageLimit !== undefined && { usageLimit: rest.usageLimit }),
        ...(rest.maxUsesPerUser !== undefined && { maxUsesPerUser: rest.maxUsesPerUser }),
        ...(rest.minOrderAmount !== undefined && {
          minOrderAmount: rest.minOrderAmount && rest.minOrderAmount > 0 ? rest.minOrderAmount : null,
        }),
        ...(rest.isActive !== undefined && { isActive: rest.isActive }),
      },
    });

    const couponChanges = computeFieldChanges(
      {
        discountType: existing.discountType,
        value: existing.value,
        isActive: existing.isActive,
        minOrderAmount: existing.minOrderAmount,
        usageLimit: existing.usageLimit,
      },
      {
        discountType: updated.discountType,
        value: updated.value,
        isActive: updated.isActive,
        minOrderAmount: updated.minOrderAmount,
        usageLimit: updated.usageLimit,
      },
      {
        discountType: 'Discount Type',
        value: 'Discount Value',
        isActive: 'Active Status',
        minOrderAmount: 'Min Order (₺)',
        usageLimit: 'Usage Limit',
      }
    );

    await createAuditLog({
      action: 'COUPON_UPDATED',
      adminId: authRes.ctx.adminId,
      targetId: updated.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Updated coupon ${updated.code} (${couponChanges.length} field${couponChanges.length === 1 ? '' : 's'} changed)`,
        entityName: updated.code,
        city: authRes.ctx.adminJurisdiction[0] || authRes.ctx.adminScopeRegion || null,
        changes: couponChanges,
        metadata: { code: updated.code, isActive: updated.isActive, value: updated.value },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, coupon: updated });
  } catch (error) {
    console.error('[Coupons PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update coupon' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const opGuard = requireOperationalAdmin(authRes.ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const couponId = new URL(request.url).searchParams.get('id');
    if (!couponId) {
      return NextResponse.json({ error: 'Coupon ID is required' }, { status: 400 });
    }

    const deleted = await prisma.coupon.delete({
      where: { id: couponId },
      select: { id: true, code: true },
    });

    await createAuditLog({
      action: 'COUPON_DELETED',
      adminId: authRes.ctx.adminId,
      targetId: deleted.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Deleted discount coupon ${deleted.code}`,
        entityName: deleted.code,
        city: authRes.ctx.adminJurisdiction[0] || authRes.ctx.adminScopeRegion || null,
        metadata: { code: deleted.code },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true, message: 'Coupon deleted' });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Coupon not found' }, { status: 404 });
    }
    console.error('[Coupons DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete coupon' }, { status: 500 });
  }
}
