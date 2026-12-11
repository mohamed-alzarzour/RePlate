// API Route: GET / PUT / DELETE /api/admin/delivery-pricing
// Tier-2 Regional Admins configure regional & city distance-based delivery pricing tiers and currency.
// Tier-1 Global Super Admins and Tier-3 City Admins have read-only visibility.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireRegionalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { normalizeCityName } from '@/lib/city-match';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';
import {
  DEFAULT_REGIONAL_PRICING_CONFIG,
  parseDeliveryPricingTiers,
  validateDeliveryPricingTiers,
} from '@/lib/delivery-pricing';
import { getDefaultTimezoneForRegion, isValidIanaTimezone } from '@/lib/world-countries';

const tierSchema = z.object({
  maxKm: z.coerce.number().positive().max(200),
  fee: z.coerce.number().min(0).max(10000),
  label: z.string().trim().min(1).max(80),
});

const upsertPricingSchema = z.object({
  region: z.string().trim().min(2).max(100).optional(),
  city: z
    .string()
    .trim()
    .max(100)
    .optional()
    .default(''),
  currencyCode: z.string().trim().min(2).max(10).transform((v) => v.toUpperCase()),
  currencySymbol: z.string().trim().min(1).max(10),
  timezone: z.string().trim().min(2).max(80).optional(),
  serviceFeeRate: z.coerce.number().min(0).max(0.3).optional().default(0.05),
  taxRate: z.coerce.number().min(0).max(0.35).optional().default(0.08),
  minOrderFloor: z.coerce.number().min(0).max(10000).optional().default(0),
  tiers: z.array(tierSchema).min(1).max(6),
  maxDistanceKm: z.coerce.number().positive().max(200),
  outOfRangePolicy: z.enum(['SURCHARGE', 'BLOCK']).default('SURCHARGE'),
  overflowFee: z.coerce.number().min(0).max(10000),
  isActive: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const allRules = await prisma.deliveryPricingRule.findMany({
      include: {
        updatedByAdmin: {
          select: { id: true, name: true, email: true, employeeNumber: true },
        },
      },
      orderBy: [{ region: 'asc' }, { city: 'asc' }],
    });

    const visibleRules = allRules
      .filter((r) => {
        if (ctx.isGlobal) return true;
        if (ctx.adminTier === 'REGION') {
          if (
            ctx.adminScopeRegion &&
            normalizeCityName(r.region) === normalizeCityName(ctx.adminScopeRegion)
          ) {
            return true;
          }
          if (r.city && canAdminAccessCity(ctx, r.city)) return true;
          return false;
        }
        // City Admin read-only view: matching city overrides + matching scope region default
        if (r.city && canAdminAccessCity(ctx, r.city)) return true;
        if (
          !r.city &&
          ctx.adminScopeRegion &&
          normalizeCityName(r.region) === normalizeCityName(ctx.adminScopeRegion)
        ) {
          return true;
        }
        return false;
      })
      .map((r) => ({
        ...r,
        tiers: parseDeliveryPricingTiers(r.tiers),
      }));

    return NextResponse.json({
      rules: visibleRules,
      canEdit: ctx.adminTier === 'REGION',
      adminTier: ctx.adminTier,
      callerRegion: ctx.adminScopeRegion,
      effectiveCities: ctx.effectiveCities,
      defaultConfig: DEFAULT_REGIONAL_PRICING_CONFIG,
    });
  } catch (error) {
    console.error('[AdminDeliveryPricing GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load delivery pricing rules' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const regGuard = requireRegionalAdmin(ctx);
    if (!regGuard.ok) {
      return NextResponse.json(
        { error: 'Only Tier-2 Regional Admins can configure regional delivery pricing rules.' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = upsertPricingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid delivery pricing configuration' },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const callerRegion = (ctx.adminScopeRegion || '').trim();
    if (!callerRegion) {
      return NextResponse.json(
        { error: 'Your Regional Admin profile has no assigned country/region.' },
        { status: 400 }
      );
    }

    // Block cross-region pricing modifications
    if (
      input.region &&
      normalizeCityName(input.region) !== normalizeCityName(callerRegion)
    ) {
      return NextResponse.json(
        { error: `You can only configure delivery pricing for your assigned region (${callerRegion}).` },
        { status: 403 }
      );
    }

    const cityKey = input.city.trim();
    if (cityKey && !canAdminAccessCity(ctx, cityKey)) {
      return NextResponse.json(
        { error: `City "${cityKey}" is outside your regional jurisdiction (${callerRegion}).` },
        { status: 403 }
      );
    }

    const tierCheck = validateDeliveryPricingTiers(input.tiers);
    if (!tierCheck.ok) {
      return NextResponse.json({ error: tierCheck.error }, { status: 400 });
    }

    const lastTierMax = tierCheck.tiers[tierCheck.tiers.length - 1].maxKm;
    const effectiveMaxDist = Math.max(input.maxDistanceKm, lastTierMax);
    const resolvedTimezone = input.timezone
      ? input.timezone
      : getDefaultTimezoneForRegion(callerRegion, cityKey || null);
    if (!isValidIanaTimezone(resolvedTimezone)) {
      return NextResponse.json(
        { error: `Invalid IANA timezone "${resolvedTimezone}". Example: Europe/Berlin` },
        { status: 400 }
      );
    }

    const saved = await prisma.deliveryPricingRule.upsert({
      where: {
        region_city: {
          region: callerRegion,
          city: cityKey,
        },
      },
      create: {
        region: callerRegion,
        city: cityKey,
        currencyCode: input.currencyCode,
        currencySymbol: input.currencySymbol,
        timezone: resolvedTimezone,
        serviceFeeRate: input.serviceFeeRate,
        taxRate: input.taxRate,
        minOrderFloor: input.minOrderFloor,
        tiers: tierCheck.tiers as unknown as object,
        maxDistanceKm: effectiveMaxDist,
        outOfRangePolicy: input.outOfRangePolicy,
        overflowFee: input.overflowFee,
        isActive: input.isActive,
        updatedByAdminId: ctx.adminId,
      },
      update: {
        currencyCode: input.currencyCode,
        currencySymbol: input.currencySymbol,
        timezone: resolvedTimezone,
        serviceFeeRate: input.serviceFeeRate,
        taxRate: input.taxRate,
        minOrderFloor: input.minOrderFloor,
        tiers: tierCheck.tiers as unknown as object,
        maxDistanceKm: effectiveMaxDist,
        outOfRangePolicy: input.outOfRangePolicy,
        overflowFee: input.overflowFee,
        isActive: input.isActive,
        updatedByAdminId: ctx.adminId,
      },
      include: {
        updatedByAdmin: {
          select: { id: true, name: true, email: true, employeeNumber: true },
        },
      },
    });

    const scopeLabel = cityKey ? `${cityKey} (${callerRegion})` : `${callerRegion} (Region Default)`;
    const tierSummary = tierCheck.tiers
      .map((t) => `≤${t.maxKm}km=${input.currencySymbol}${t.fee}`)
      .join(', ');

    await createAuditLog({
      action: 'DELIVERY_PRICING_UPDATED',
      adminId: ctx.adminId,
      targetId: saved.id,
      targetType: 'DELIVERY_PRICING',
      details: buildRichAuditDetails({
        summary: `Updated commercial & delivery pricing for ${scopeLabel}: ${tierSummary}, service ${(input.serviceFeeRate * 100).toFixed(1)}%, tax ${(input.taxRate * 100).toFixed(1)}%, tz ${resolvedTimezone}`,
        entityName: scopeLabel,
        city: cityKey || callerRegion,
        metadata: {
          region: callerRegion,
          city: cityKey || null,
          currencyCode: input.currencyCode,
          currencySymbol: input.currencySymbol,
          timezone: resolvedTimezone,
          serviceFeeRate: input.serviceFeeRate,
          taxRate: input.taxRate,
          minOrderFloor: input.minOrderFloor,
          tiers: tierCheck.tiers,
          maxDistanceKm: effectiveMaxDist,
          outOfRangePolicy: input.outOfRangePolicy,
          overflowFee: input.overflowFee,
        },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({
      success: true,
      rule: {
        ...saved,
        tiers: parseDeliveryPricingTiers(saved.tiers),
      },
    });
  } catch (error) {
    console.error('[AdminDeliveryPricing PUT] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to save delivery pricing rule' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const regGuard = requireRegionalAdmin(ctx);
    if (!regGuard.ok) {
      return NextResponse.json(
        { error: 'Only Tier-2 Regional Admins can remove city delivery pricing overrides.' },
        { status: 403 }
      );
    }

    const id = request.nextUrl.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Rule ID is required' }, { status: 400 });
    }

    const existing = await prisma.deliveryPricingRule.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Pricing rule not found' }, { status: 404 });
    }

    if (
      !ctx.adminScopeRegion ||
      normalizeCityName(existing.region) !== normalizeCityName(ctx.adminScopeRegion)
    ) {
      return NextResponse.json(
        { error: 'Forbidden — Pricing rule belongs to another region' },
        { status: 403 }
      );
    }

    if (!existing.city) {
      return NextResponse.json(
        { error: 'Cannot delete the Region Default rule. Edit it instead.' },
        { status: 400 }
      );
    }

    await prisma.deliveryPricingRule.delete({ where: { id } });

    await createAuditLog({
      action: 'DELIVERY_PRICING_UPDATED',
      adminId: ctx.adminId,
      targetId: id,
      targetType: 'DELIVERY_PRICING',
      details: buildRichAuditDetails({
        summary: `Removed city delivery pricing override for ${existing.city} (${existing.region}); reverted to region default`,
        entityName: `${existing.city} (${existing.region})`,
        city: existing.city,
        metadata: { deletedCityOverride: existing.city, region: existing.region },
      }),
      ipAddress: getClientIP(request),
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[AdminDeliveryPricing DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete pricing rule' }, { status: 500 });
  }
}
