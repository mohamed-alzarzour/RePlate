// API Route: POST /api/coupons/validate - Validate a coupon code at checkout
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const validateCouponSchema = z.object({
  code: z.string().min(1, 'Coupon code is required'),
  subtotal: z.number().positive('Subtotal must be positive'),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = validateCouponSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { code, subtotal } = validated.data;

    // Find coupon by code
    const coupon = await prisma.coupon.findUnique({
      where: { code: code.toUpperCase() },
    });

    if (!coupon) {
      return NextResponse.json(
        { valid: false, error: 'Invalid coupon code' },
        { status: 400 }
      );
    }

    // Check if coupon is active
    if (!coupon.isActive) {
      return NextResponse.json(
        { valid: false, error: 'This coupon is no longer active' },
        { status: 400 }
      );
    }

    // Check expiration date
    if (new Date() > coupon.expirationDate) {
      return NextResponse.json(
        { valid: false, error: 'This coupon has expired' },
        { status: 400 }
      );
    }

    // Check usage limit
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      return NextResponse.json(
        { valid: false, error: 'This coupon has reached its usage limit' },
        { status: 400 }
      );
    }

    // Check minimum order amount
    if (coupon.minOrderAmount !== null && subtotal < coupon.minOrderAmount) {
      return NextResponse.json(
        { 
          valid: false, 
          error: `Minimum order amount of ₺${coupon.minOrderAmount.toFixed(2)} required` 
        },
        { status: 400 }
      );
    }

    // Calculate discount
    let discount: number;
    if (coupon.discountType === 'PERCENT') {
      discount = subtotal * (coupon.value / 100);
    } else {
      // FIXED amount
      discount = Math.min(coupon.value, subtotal); // Don't exceed subtotal
    }

    // Calculate new total
    const newTotal = Math.max(0, subtotal - discount);

    return NextResponse.json({
      valid: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        discountType: coupon.discountType,
        value: coupon.value,
      },
      discount: Math.round(discount * 100) / 100,
      originalTotal: subtotal,
      newTotal: Math.round(newTotal * 100) / 100,
      savings: `${coupon.discountType === 'PERCENT' ? coupon.value + '%' : '₺' + coupon.value.toFixed(2)} off`,
    });

  } catch (error) {
    console.error('Coupon validation error:', error);
    return NextResponse.json(
      { error: 'Failed to validate coupon' },
      { status: 500 }
    );
  }
}
