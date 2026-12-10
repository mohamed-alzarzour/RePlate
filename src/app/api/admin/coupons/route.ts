// API Route: /api/admin/coupons - Region-scoped CRUD for discount coupons (Tier-2 Regional Admin commercial authority)
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, requireOperationalAdmin } from '@/lib/admin-auth';
import { normalizeCityName } from '@/lib/city-match';
import { formatMoney, normalizeCurrencyCode } from '@/lib/currency';
import { getEffectivePricingRuleForRestaurant } from '@/lib/delivery-pricing-server';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';

const REGIONAL_COUPON_ERROR =
  'Only Tier-2 Regional Admins can create, edit, or delete regional discount coupons.';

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
  currency: z.string().trim().min(3).max(6).optional().nullable(),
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
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get('active') === 'true';

    const where: Prisma.CouponWhereInput = {
      ...(activeOnly ? { isActive: true } : {}),
      ...(!ctx.isGlobal
        ? {
            OR: [
              { region: null },
              ...(ctx.adminScopeRegion
                ? [{ region: { equals: ctx.adminScopeRegion, mode: 'insensitive' as const } }]
                : []),
            ],
          }
        : {}),
    };

    const coupons = await prisma.coupon.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      coupons,
      canEdit: ctx.adminTier === 'REGION',
      adminTier: ctx.adminTier,
      callerRegion: ctx.adminScopeRegion,
    });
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
    const { ctx } = authRes;
    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }
    if (ctx.adminTier !== 'REGION') {
      return NextResponse.json({ error: REGIONAL_COUPON_ERROR }, { status: 403 });
    }

    const callerRegion = (ctx.adminScopeRegion || '').trim();
    if (!callerRegion) {
      return NextResponse.json(
        { error: 'Your Regional Admin profile has no assigned country/region.' },
        { status: 400 }
      );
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

    const pricingRule = await getEffectivePricingRuleForRestaurant({
      city: ctx.adminJurisdiction[0] || null,
      country: callerRegion,
    });
    const couponCurrency = normalizeCurrencyCode(
      validated.data.currency || pricingRule.currencyCode || 'TRY'
    );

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
        region: callerRegion,
        currency: couponCurrency,
        isActive: validated.data.isActive,
      },
    });

    await createAuditLog({
      action: 'COUPON_CREATED',
      adminId: ctx.adminId,
      targetId: coupon.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Created ${callerRegion} coupon ${coupon.code} (${coupon.discountType === 'PERCENT' ? `${coupon.value}% off` : `${formatMoney(coupon.value, couponCurrency)} off`}, expires ${coupon.expirationDate.toISOString().slice(0, 10)})`,
        entityName: coupon.code,
        city: callerRegion,
        metadata: {
          code: coupon.code,
          region: callerRegion,
          currency: couponCurrency,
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
    const { ctx } = authRes;
    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }
    if (ctx.adminTier !== 'REGION') {
      return NextResponse.json({ error: REGIONAL_COUPON_ERROR }, { status: 403 });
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

    if (
      !existing.region ||
      !ctx.adminScopeRegion ||
      normalizeCityName(existing.region) !== normalizeCityName(ctx.adminScopeRegion)
    ) {
      return NextResponse.json(
        { error: 'Coupon belongs to another region and cannot be edited by you.' },
        { status: 403 }
      );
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
        minOrderAmount: 'Min Order',
        usageLimit: 'Usage Limit',
      }
    );

    await createAuditLog({
      action: 'COUPON_UPDATED',
      adminId: ctx.adminId,
      targetId: updated.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Updated ${existing.region} coupon ${updated.code} (${couponChanges.length} field${couponChanges.length === 1 ? '' : 's'} changed)`,
        entityName: updated.code,
        city: existing.region,
        changes: couponChanges,
        metadata: { code: updated.code, region: existing.region, isActive: updated.isActive, value: updated.value },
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
    const { ctx } = authRes;
    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }
    if (ctx.adminTier !== 'REGION') {
      return NextResponse.json({ error: REGIONAL_COUPON_ERROR }, { status: 403 });
    }

    const couponId = new URL(request.url).searchParams.get('id');
    if (!couponId) {
      return NextResponse.json({ error: 'Coupon ID is required' }, { status: 400 });
    }

    const existing = await prisma.coupon.findUnique({
      where: { id: couponId },
      select: { id: true, code: true, region: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Coupon not found' }, { status: 404 });
    }
    if (
      !existing.region ||
      !ctx.adminScopeRegion ||
      normalizeCityName(existing.region) !== normalizeCityName(ctx.adminScopeRegion)
    ) {
      return NextResponse.json(
        { error: 'Coupon belongs to another region and cannot be deleted by you.' },
        { status: 403 }
      );
    }

    const deleted = await prisma.coupon.delete({
      where: { id: couponId },
      select: { id: true, code: true },
    });

    await createAuditLog({
      action: 'COUPON_DELETED',
      adminId: ctx.adminId,
      targetId: deleted.id,
      targetType: 'COUPON',
      details: buildRichAuditDetails({
        summary: `Deleted ${existing.region} discount coupon ${deleted.code}`,
        entityName: deleted.code,
        city: existing.region,
        metadata: { code: deleted.code, region: existing.region },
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
