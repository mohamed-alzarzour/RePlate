// API Route: /api/admin/coupons - CRUD operations for coupons
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const createCouponSchema = z.object({
  code: z.string().min(3, 'Code must be at least 3 characters').max(20),
  discountType: z.enum(['PERCENT', 'FIXED']),
  value: z.number().positive('Value must be positive'),
  expirationDate: z.string().datetime(),
  usageLimit: z.number().int().positive().optional().nullable(),
  minOrderAmount: z.number().positive().optional().nullable(),
  isActive: z.boolean().default(true),
});

// GET - List all coupons
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get('active') === 'true';

    const where = activeOnly ? { isActive: true } : {};

    const coupons = await prisma.coupon.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ coupons });

  } catch (error) {
    console.error('Fetch coupons error:', error);
    return NextResponse.json({ error: 'Failed to fetch coupons' }, { status: 500 });
  }
}

// POST - Create new coupon
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await request.json();
    const validated = createCouponSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    // Check for duplicate code
    const existingCoupon = await prisma.coupon.findUnique({
      where: { code: validated.data.code.toUpperCase() },
    });

    if (existingCoupon) {
      return NextResponse.json(
        { error: 'A coupon with this code already exists' },
        { status: 400 }
      );
    }

    // Validate percentage range
    if (validated.data.discountType === 'PERCENT' && validated.data.value > 100) {
      return NextResponse.json(
        { error: 'Percentage discount cannot exceed 100%' },
        { status: 400 }
      );
    }

    const coupon = await prisma.coupon.create({
      data: {
        code: validated.data.code.toUpperCase(),
        discountType: validated.data.discountType,
        value: validated.data.value,
        expirationDate: new Date(validated.data.expirationDate),
        usageLimit: validated.data.usageLimit || null,
        minOrderAmount: validated.data.minOrderAmount || null,
        isActive: validated.data.isActive,
      },
    });

    return NextResponse.json({ success: true, coupon }, { status: 201 });

  } catch (error) {
    console.error('Create coupon error:', error);
    return NextResponse.json({ error: 'Failed to create coupon' }, { status: 500 });
  }
}

// DELETE - Delete a coupon
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const couponId = searchParams.get('id');

    if (!couponId) {
      return NextResponse.json({ error: 'Coupon ID is required' }, { status: 400 });
    }

    await prisma.coupon.delete({
      where: { id: couponId },
    });

    return NextResponse.json({ success: true, message: 'Coupon deleted' });

  } catch (error) {
    console.error('Delete coupon error:', error);
    return NextResponse.json({ error: 'Failed to delete coupon' }, { status: 500 });
  }
}
