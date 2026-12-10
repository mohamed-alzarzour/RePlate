// API Route: POST /api/coupons/validate - Validate a coupon code at checkout
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import { normalizeCityName } from '@/lib/city-match';
import { getPresetCitiesForRegion } from '@/lib/admin-hierarchy';

const validateCouponSchema = z
  .object({
    code: z.string().trim().min(1, 'Coupon code is required').max(32),
    subtotal: z.number().positive('Subtotal must be positive').optional(),
    cartTotal: z.number().positive('Subtotal must be positive').optional(),
    region: z.string().trim().max(100).optional().nullable(),
    country: z.string().trim().max(100).optional().nullable(),
    currency: z.string().trim().min(3).max(6).optional().nullable(),
  })
  .refine((data) => typeof data.subtotal === 'number' || typeof data.cartTotal === 'number', {
    message: 'Subtotal must be positive',
    path: ['subtotal'],
  });

function matchesCouponRegion(
  couponRegion: string,
  targetRegionOrCity: string | null | undefined,
  targetCountry?: string | null
): boolean {
  const scopeNorm = normalizeCityName(couponRegion);
  if (!scopeNorm) return true;
  const targetNorm = normalizeCityName(targetRegionOrCity);
  const countryNorm = normalizeCityName(targetCountry);
  if (targetNorm && targetNorm === scopeNorm) return true;
  if (countryNorm && countryNorm === scopeNorm) return true;

  if (targetNorm) {
    const presetCities = getPresetCitiesForRegion(couponRegion).map((c) => normalizeCityName(c));
    if (presetCities.includes(targetNorm)) return true;
  }
  return false;
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(request, session.user.id);
    const rl = await checkRateLimit({
      key: `coupon:validate:${session.user.id}:${ip}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { valid: false, error: 'Too many coupon attempts. Please wait a minute.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validated = validateCouponSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { valid: false, error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { code, region, country, currency } = validated.data;
    const subtotal = validated.data.subtotal ?? validated.data.cartTotal!;

    const coupon = await prisma.coupon.findUnique({
      where: { code: code.toUpperCase() },
    });

    if (!coupon) {
      return NextResponse.json({ valid: false, error: 'Invalid coupon code' }, { status: 400 });
    }

    if (!coupon.isActive) {
      return NextResponse.json(
        { valid: false, error: 'This coupon is no longer active' },
        { status: 400 }
      );
    }

    if (new Date() > coupon.expirationDate) {
      return NextResponse.json({ valid: false, error: 'This coupon has expired' }, { status: 400 });
    }

    if (coupon.region && (region || country)) {
      if (!matchesCouponRegion(coupon.region, region, country)) {
        return NextResponse.json(
          {
            valid: false,
            error: `This coupon is only valid in the ${coupon.region} region`,
          },
          { status: 400 }
        );
      }
    }

    if (coupon.currency && currency) {
      const couponCurr = coupon.currency.trim().toUpperCase();
      const targetCurr = currency.trim().toUpperCase();
      if (couponCurr !== targetCurr) {
        return NextResponse.json(
          {
            valid: false,
            error: `This coupon is only valid for ${couponCurr} orders`,
          },
          { status: 400 }
        );
      }
    }

    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      return NextResponse.json(
        { valid: false, error: 'This coupon has reached its usage limit' },
        { status: 400 }
      );
    }

    // Check per-user redemption limit
    const userUses = await prisma.couponUsage.count({
      where: { couponId: coupon.id, userId: session.user.id },
    });
    if (userUses >= coupon.maxUsesPerUser) {
      return NextResponse.json(
        { valid: false, error: 'You have already used this coupon' },
        { status: 400 }
      );
    }

    const currencyLabel = coupon.currency ? `${coupon.currency} ` : '₺';

    if (coupon.minOrderAmount !== null && subtotal < coupon.minOrderAmount) {
      return NextResponse.json(
        {
          valid: false,
          error: `Minimum order amount of ${currencyLabel}${coupon.minOrderAmount.toFixed(2)} required`,
        },
        { status: 400 }
      );
    }

    const rawDiscount =
      coupon.discountType === 'PERCENT'
        ? subtotal * (coupon.value / 100)
        : Math.min(coupon.value, subtotal);

    const discount = Math.round(rawDiscount * 100) / 100;
    const newTotal = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

    return NextResponse.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        discountType: coupon.discountType,
        value: coupon.value,
        minOrderAmount: coupon.minOrderAmount ?? null,
        region: coupon.region ?? null,
        currency: coupon.currency ?? null,
        discountAmount: discount,
      },
      discount,
      originalTotal: subtotal,
      newTotal,
      savings:
        coupon.discountType === 'PERCENT'
          ? `${coupon.value}% off`
          : `${currencyLabel}${coupon.value.toFixed(2)} off`,
    });
  } catch (error) {
    console.error('[CouponValidate] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to validate coupon' }, { status: 500 });
  }
}
