// API Route: GET / POST / PATCH / DELETE /api/user/addresses
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

function isNullIslandCoords(lat: number, lng: number): boolean {
  return Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001;
}

const addressSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(40),
  street: z.string().trim().min(2, 'Street address is required').max(200),
  apartment: z.string().trim().max(100).optional().nullable(),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().max(80).default(''),
  zipCode: z.string().trim().max(20).default(''),
  country: z.string().trim().max(80).default('Turkey'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
});

const patchAddressSchema = addressSchema.partial().extend({
  id: z.string().min(1, 'Address ID is required'),
});

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const addresses = await prisma.address.findMany({
      where: { userId: session.user.id, isActive: true },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ success: true, addresses });
  } catch (error) {
    console.error('[Addresses GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch addresses' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = addressSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid address data' },
        { status: 400 }
      );
    }

    const { isDefault, ...data } = validated.data;

    if (isNullIslandCoords(data.latitude, data.longitude)) {
      return NextResponse.json(
        { error: 'Please pin or search a valid delivery location on the map (invalid coordinates).' },
        { status: 400 }
      );
    }

    const address = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.address.count({
        where: { userId: session.user.id, isActive: true },
      });
      const shouldBeDefault = Boolean(isDefault) || existingCount === 0;

      if (shouldBeDefault) {
        await tx.address.updateMany({
          where: { userId: session.user.id },
          data: { isDefault: false },
        });
      }

      return tx.address.create({
        data: {
          userId: session.user.id,
          ...data,
          state: data.state || data.city,
          apartment: data.apartment || null,
          isDefault: shouldBeDefault,
        },
      });
    });

    return NextResponse.json({ success: true, address }, { status: 201 });
  } catch (error) {
    console.error('[Addresses POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to add address' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const validated = patchAddressSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid address update' },
        { status: 400 }
      );
    }

    const { id, isDefault, ...fields } = validated.data;

    if (
      fields.latitude !== undefined &&
      fields.longitude !== undefined &&
      isNullIslandCoords(fields.latitude, fields.longitude)
    ) {
      return NextResponse.json(
        { error: 'Please pin or search a valid delivery location on the map (invalid coordinates).' },
        { status: 400 }
      );
    }

    const existing = await prisma.address.findFirst({
      where: { id, userId: session.user.id, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Address not found' }, { status: 404 });
    }

    const address = await prisma.$transaction(async (tx) => {
      if (isDefault === true) {
        await tx.address.updateMany({
          where: { userId: session.user.id, id: { not: id } },
          data: { isDefault: false },
        });
      }

      return tx.address.update({
        where: { id },
        data: {
          ...fields,
          ...(isDefault !== undefined && { isDefault }),
        },
      });
    });

    return NextResponse.json({ success: true, address });
  } catch (error) {
    console.error('[Addresses PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update address' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Address ID required' }, { status: 400 });
    }

    const existing = await prisma.address.findFirst({
      where: { id, userId: session.user.id, isActive: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Address not found' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id } });

      // Promote most recent remaining address to default if deleted address was default
      if (existing.isDefault) {
        const fallback = await tx.address.findFirst({
          where: { userId: session.user.id, isActive: true },
          orderBy: { createdAt: 'desc' },
        });
        if (fallback) {
          await tx.address.update({
            where: { id: fallback.id },
            data: { isDefault: true },
          });
        }
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Addresses DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete address' }, { status: 500 });
  }
}
