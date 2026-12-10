// API Route: GET / POST / PATCH / DELETE /api/admin/offers
// Tier-2 Regional Admin commercial offers CRUD (store-specific & region-wide) with strict regional scope
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
  buildScopedRestaurantWhere,
} from '@/lib/admin-auth';
import { normalizeCityName } from '@/lib/city-match';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';

const REGIONAL_OFFER_ERROR =
  'Only Tier-2 Regional Admins can create, edit, or delete regional promotional offers.';

const createAdminOfferSchema = z.object({
  restaurantId: z.string().optional().nullable(),
  menuItemId: z.string().optional().nullable(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  discountPercentage: z.coerce.number().min(5).max(90),
  startDate: z.string().datetime('Valid start date is required'),
  endDate: z.string().datetime('Valid end date is required'),
  isActive: z.boolean().default(true),
});

const patchAdminOfferSchema = z.object({
  id: z.string().min(1, 'Offer ID is required'),
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  discountPercentage: z.coerce.number().min(5).max(90).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const restaurantScope = buildScopedRestaurantWhere(ctx);
    const where = ctx.isGlobal
      ? {}
      : {
          OR: [
            { restaurant: restaurantScope },
            {
              restaurantId: null,
              OR: [
                { region: null },
                ...(ctx.adminScopeRegion
                  ? [{ region: { equals: ctx.adminScopeRegion, mode: 'insensitive' as const } }]
                  : []),
              ],
            },
          ],
        };

    const [offers, restaurants] = await Promise.all([
      prisma.offer.findMany({
        where,
        include: {
          restaurant: { select: { id: true, name: true, city: true } },
          menuItem: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.restaurant.findMany({
        where: restaurantScope,
        select: { id: true, name: true, city: true },
        orderBy: { name: 'asc' },
        take: 100,
      }),
    ]);

    return NextResponse.json({
      offers,
      restaurants,
      canEdit: ctx.adminTier === 'REGION',
      adminTier: ctx.adminTier,
      callerRegion: ctx.adminScopeRegion,
    });
  } catch (error) {
    console.error('[AdminOffers GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch offers' }, { status: 500 });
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
      return NextResponse.json({ error: REGIONAL_OFFER_ERROR }, { status: 403 });
    }

    const callerRegion = (ctx.adminScopeRegion || '').trim();
    if (!callerRegion) {
      return NextResponse.json(
        { error: 'Your Regional Admin profile has no assigned country/region.' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = createAdminOfferSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid offer payload' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const startDate = new Date(d.startDate);
    const endDate = new Date(d.endDate);
    if (endDate <= startDate) {
      return NextResponse.json({ error: 'End date must be after start date' }, { status: 400 });
    }

    if (d.restaurantId) {
      const rest = await prisma.restaurant.findUnique({
        where: { id: d.restaurantId },
        select: { id: true, city: true },
      });
      if (!rest) {
        return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
      }
      if (!canAdminAccessCity(ctx, rest.city)) {
        return NextResponse.json(
          { error: 'Restaurant is outside your administrative jurisdiction' },
          { status: 403 }
        );
      }
    }

    const offer = await prisma.offer.create({
      data: {
        restaurantId: d.restaurantId || null,
        menuItemId: d.menuItemId || null,
        region: callerRegion,
        title: d.title,
        description: d.description || null,
        discountPercentage: d.discountPercentage,
        startDate,
        endDate,
        isActive: d.isActive,
      },
      include: {
        restaurant: { select: { id: true, name: true, city: true } },
        menuItem: { select: { id: true, name: true } },
      },
    });

    await createAuditLog({
      action: 'OFFER_CREATED',
      adminId: ctx.adminId,
      targetId: offer.id,
      targetType: 'OFFER',
      details: buildRichAuditDetails({
        summary: `Created ${offer.discountPercentage}% ${offer.restaurantId ? 'restaurant' : `${callerRegion} region-wide`} promotional offer "${offer.title}"`,
        entityName: offer.title,
        city: offer.restaurant?.city || callerRegion,
        metadata: {
          title: offer.title,
          region: callerRegion,
          discountPercentage: offer.discountPercentage,
          restaurantId: offer.restaurantId,
        },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, offer }, { status: 201 });
  } catch (error) {
    console.error('[AdminOffers POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create offer' }, { status: 500 });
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
      return NextResponse.json({ error: REGIONAL_OFFER_ERROR }, { status: 403 });
    }

    const body = await request.json();
    const parsed = patchAdminOfferSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid offer update' },
        { status: 400 }
      );
    }

    const { id, ...rest } = parsed.data;
    const existing = await prisma.offer.findUnique({
      where: { id },
      include: { restaurant: { select: { id: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }

    if (existing.restaurant && !canAdminAccessCity(ctx, existing.restaurant.city)) {
      return NextResponse.json(
        { error: 'Offer is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }
    if (
      !existing.restaurant &&
      (!existing.region ||
        !ctx.adminScopeRegion ||
        normalizeCityName(existing.region) !== normalizeCityName(ctx.adminScopeRegion))
    ) {
      return NextResponse.json(
        { error: 'Offer belongs to another region and cannot be modified by you.' },
        { status: 403 }
      );
    }

    const updated = await prisma.offer.update({
      where: { id },
      data: {
        ...(rest.title !== undefined && { title: rest.title }),
        ...(rest.description !== undefined && { description: rest.description || null }),
        ...(rest.discountPercentage !== undefined && {
          discountPercentage: rest.discountPercentage,
        }),
        ...(rest.startDate !== undefined && { startDate: new Date(rest.startDate) }),
        ...(rest.endDate !== undefined && { endDate: new Date(rest.endDate) }),
        ...(rest.isActive !== undefined && { isActive: rest.isActive }),
      },
      include: {
        restaurant: { select: { id: true, name: true, city: true } },
        menuItem: { select: { id: true, name: true } },
      },
    });

    const offerChanges = computeFieldChanges(
      {
        title: existing.title,
        discountPercentage: existing.discountPercentage,
        isActive: existing.isActive,
      },
      {
        title: updated.title,
        discountPercentage: updated.discountPercentage,
        isActive: updated.isActive,
      },
      {
        title: 'Offer Title',
        discountPercentage: 'Discount %',
        isActive: 'Active Status',
      }
    );

    await createAuditLog({
      action: 'OFFER_UPDATED',
      adminId: ctx.adminId,
      targetId: updated.id,
      targetType: 'OFFER',
      details: buildRichAuditDetails({
        summary: `Updated promotional offer "${updated.title}"${existing.restaurant?.city ? ` (${existing.restaurant.city})` : existing.region ? ` (${existing.region})` : ''}`,
        entityName: updated.title,
        city: existing.restaurant?.city ?? existing.region ?? null,
        changes: offerChanges,
        metadata: { title: updated.title, region: existing.region, isActive: updated.isActive },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore
    }

    return NextResponse.json({ success: true, offer: updated });
  } catch (error) {
    console.error('[AdminOffers PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update offer' }, { status: 500 });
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
      return NextResponse.json({ error: REGIONAL_OFFER_ERROR }, { status: 403 });
    }

    const offerId = new URL(request.url).searchParams.get('id');
    if (!offerId) {
      return NextResponse.json({ error: 'Offer ID is required' }, { status: 400 });
    }

    const existing = await prisma.offer.findUnique({
      where: { id: offerId },
      include: { restaurant: { select: { id: true, city: true } } },
    });

    if (!existing) {
      return NextResponse.json({ error: 'Offer not found' }, { status: 404 });
    }
    if (existing.restaurant && !canAdminAccessCity(ctx, existing.restaurant.city)) {
      return NextResponse.json(
        { error: 'Offer is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }
    if (
      !existing.restaurant &&
      (!existing.region ||
        !ctx.adminScopeRegion ||
        normalizeCityName(existing.region) !== normalizeCityName(ctx.adminScopeRegion))
    ) {
      return NextResponse.json(
        { error: 'Offer belongs to another region and cannot be deleted by you.' },
        { status: 403 }
      );
    }

    await prisma.offer.delete({ where: { id: offerId } });

    await createAuditLog({
      action: 'OFFER_DELETED',
      adminId: ctx.adminId,
      targetId: offerId,
      targetType: 'OFFER',
      details: buildRichAuditDetails({
        summary: `Deleted promotional offer "${existing.title}"${existing.restaurant?.city ? ` (${existing.restaurant.city})` : existing.region ? ` (${existing.region})` : ''}`,
        entityName: existing.title,
        city: existing.restaurant?.city ?? existing.region ?? null,
        metadata: { title: existing.title, region: existing.region },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[AdminOffers DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete offer' }, { status: 500 });
  }
}
