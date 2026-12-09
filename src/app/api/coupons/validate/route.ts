// API Route: POST /api/coupons/validate - Validate a coupon code at checkout
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';

const validateCouponSchema = z.object({
  code: z.string().trim().min(1, 'Coupon code is required').max(32),
  subtotal: z.number().positive('Subtotal must be positive'),
});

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

    const { code, subtotal } = validated.data;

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

    if (coupon.minOrderAmount !== null && subtotal < coupon.minOrderAmount) {
      return NextResponse.json(
        {
          valid: false,
          error: `Minimum order amount of ₺${coupon.minOrderAmount.toFixed(2)} required`,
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
      },
      discount,
      originalTotal: subtotal,
      newTotal,
      savings:
        coupon.discountType === 'PERCENT'
          ? `${coupon.value}% off`
          : `₺${coupon.value.toFixed(2)} off`,
    });
  } catch (error) {
    console.error('[CouponValidate] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to validate coupon' }, { status: 500 });
  }
}
