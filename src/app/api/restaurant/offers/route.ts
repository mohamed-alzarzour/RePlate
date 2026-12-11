// API Route: GET / POST / PATCH / DELETE /api/restaurant/offers
// Partner Promotional Offers CRUD scoped to authenticated restaurant owner
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const createOfferSchema = z.object({
  restaurantId: z.string().min(1, 'Restaurant ID is required'),
  menuItemId: z.string().optional().nullable(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  discountPercentage: z.coerce
    .number()
    .min(5, 'Discount must be between 5% and 90%')
    .max(90, 'Discount must be between 5% and 90%'),
  startDate: z.string().datetime('Valid start date is required'),
  endDate: z.string().datetime('Valid end date is required'),
  isActive: z.boolean().default(true),
});

const updateOfferSchema = z.object({
  id: z.string().min(1, 'Offer ID is required'),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  discountPercentage: z.coerce.number().min(5).max(90).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  menuItemId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

async function requirePartnerSession() {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false as const, status: 401 as const, error: 'Unauthorized' };
  }
  if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
    return { ok: false as const, status: 403 as const, error: 'Forbidden' };
  }
  return { ok: true as const, userId: session.user.id, role: session.user.role };
}

export async function GET(request: NextRequest) {
  try {
    const authRes = await requirePartnerSession();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const requestedRestaurantId = request.nextUrl.searchParams.get('restaurantId') || undefined;
    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(authRes.role === 'ADMIN' ? {} : { ownerId: authRes.userId }),
        ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
      },
      select: { id: true, name: true },
    });

    if (!restaurant) {
      return NextResponse.json({ offers: [] });
    }

    const offers = await prisma.offer.findMany({
      where: { restaurantId: restaurant.id },
      include: {
        menuItem: { select: { id: true, name: true, price: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ offers, restaurantId: restaurant.id });
  } catch (error) {
    console.error('[PartnerOffers GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load offers' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const authRes = await requirePartnerSession();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const body = await request.json();
    const parsed = createOfferSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid offer details' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    if (endDate <= startDate) {
      return NextResponse.json(
        { error: 'End date must be after start date' },
        { status: 400 }
      );
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: data.restaurantId },
      select: { id: true, ownerId: true, city: true },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }
    if (authRes.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        restaurant.city,
        'create restaurant offers'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (restaurant.ownerId !== authRes.userId) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    if (data.menuItemId) {
      const item = await prisma.menuItem.findUnique({
        where: { id: data.menuItemId },
        select: { id: true, restaurantId: true },
      });
      if (!item || item.restaurantId !== restaurant.id) {
        return NextResponse.json(
          { error: 'Menu item does not belong to this restaurant' },
          { status: 400 }
        );
      }
    }

    const offer = await prisma.offer.create({
      data: {
        restaurantId: restaurant.id,
        menuItemId: data.menuItemId || null,
        title: data.title,
        description: data.description || null,
        discountPercentage: data.discountPercentage,
        startDate,
        endDate,
        isActive: data.isActive,
      },
      include: {
        menuItem: { select: { id: true, name: true, price: true } },
      },
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (authRes.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: authRes.userId,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_OFFER_CREATED',
        summary: `Created promotional offer "${offer.title}" (${offer.discountPercentage}% off)`,
        restaurantId: restaurant.id,
        city: restaurant.city,
        metadata: {
          offerId: offer.id,
          title: offer.title,
          discountPercentage: offer.discountPercentage,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, offer }, { status: 201 });
  } catch (error) {
    console.error('[PartnerOffers POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create offer' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authRes = await requirePartnerSession();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const body = await request.json();
    const parsed = updateOfferSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid offer update' },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    const existing = await prisma.offer.findUnique({
      where: { id },
      include: { restaurant: { select: { id: true, ownerId: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }
    if (authRes.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        existing.restaurant?.city,
        'update restaurant offers'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (existing.restaurant?.ownerId !== authRes.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const nextStart = updates.startDate ? new Date(updates.startDate) : existing.startDate;
    const nextEnd = updates.endDate ? new Date(updates.endDate) : existing.endDate;
    if (nextEnd <= nextStart) {
      return NextResponse.json({ error: 'End date must be after start date' }, { status: 400 });
    }

    // Strict ownership check when changing target menuItemId on an existing offer
    if (updates.menuItemId) {
      const targetItem = await prisma.menuItem.findUnique({
        where: { id: updates.menuItemId },
        select: { id: true, restaurantId: true },
      });
      if (!targetItem || targetItem.restaurantId !== existing.restaurantId) {
        return NextResponse.json(
          { error: 'Menu item does not belong to this restaurant' },
          { status: 400 }
        );
      }
    }

    const offer = await prisma.offer.update({
      where: { id },
      data: {
        ...(updates.title !== undefined && { title: updates.title }),
        ...(updates.description !== undefined && { description: updates.description || null }),
        ...(updates.discountPercentage !== undefined && {
          discountPercentage: updates.discountPercentage,
        }),
        ...(updates.startDate !== undefined && { startDate: nextStart }),
        ...(updates.endDate !== undefined && { endDate: nextEnd }),
        ...(updates.menuItemId !== undefined && { menuItemId: updates.menuItemId || null }),
        ...(updates.isActive !== undefined && { isActive: updates.isActive }),
      },
      include: {
        menuItem: { select: { id: true, name: true, price: true } },
      },
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (authRes.role === 'RESTAURANT_OWNER') {
      const offerChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
      if (updates.title !== undefined && updates.title !== existing.title) {
        offerChanges.push({ field: 'title', label: 'Title', from: existing.title, to: updates.title });
      }
      if (
        updates.discountPercentage !== undefined &&
        updates.discountPercentage !== existing.discountPercentage
      ) {
        offerChanges.push({
          field: 'discountPercentage',
          label: 'Discount %',
          from: `${existing.discountPercentage}%`,
          to: `${updates.discountPercentage}%`,
        });
      }
      if (updates.isActive !== undefined && updates.isActive !== existing.isActive) {
        offerChanges.push({
          field: 'isActive',
          label: 'Offer Status',
          from: existing.isActive ? 'Active' : 'Paused',
          to: updates.isActive ? 'Active' : 'Paused',
        });
      }
      if (updates.endDate !== undefined && nextEnd.getTime() !== existing.endDate.getTime()) {
        offerChanges.push({
          field: 'endDate',
          label: 'End Date',
          from: existing.endDate.toISOString().slice(0, 10),
          to: nextEnd.toISOString().slice(0, 10),
        });
      }
      const diffText =
        offerChanges.length > 0
          ? offerChanges.map((c) => `${c.label}: ${String(c.from)} → ${String(c.to)}`).join('; ')
          : `${offer.isActive ? 'active' : 'paused'}, ${offer.discountPercentage}% off`;

      await recordPortalActivity({
        actorId: authRes.userId,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_OFFER_UPDATED',
        summary: `Updated promotional offer "${offer.title}" (${diffText})`,
        restaurantId: existing.restaurantId,
        city: existing.restaurant?.city ?? null,
        metadata: { offerId: offer.id, isActive: offer.isActive, changes: offerChanges },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true, offer });
  } catch (error) {
    console.error('[PartnerOffers PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update offer' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authRes = await requirePartnerSession();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const offerId = request.nextUrl.searchParams.get('id');
    if (!offerId) {
      return NextResponse.json({ error: 'Offer ID is required' }, { status: 400 });
    }

    const existing = await prisma.offer.findUnique({
      where: { id: offerId },
      include: { restaurant: { select: { id: true, ownerId: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }
    if (authRes.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        existing.restaurant?.city,
        'delete restaurant offers'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (existing.restaurant?.ownerId !== authRes.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.offer.delete({ where: { id: offerId } });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (authRes.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: authRes.userId,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_OFFER_DELETED',
        summary: `Deleted promotional offer "${existing.title}"`,
        restaurantId: existing.restaurantId,
        city: existing.restaurant?.city ?? null,
        metadata: { offerId, title: existing.title },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[PartnerOffers DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete offer' }, { status: 500 });
  }
}
