// API Route: GET / PATCH /api/admin/restaurants/[id]
// Inspect full restaurant + menu (area-scoped) & Tier-2 Regional Admin direct storefront edit with Before->After audit diff.
import { NextRequest, NextResponse } from 'next/server';
import { CuisineType } from '@prisma/client';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireRegionalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails, computeFieldChanges } from '@/lib/audit-log-formatter';
import { normalizeEmail } from '@/lib/security';
import { isValidIanaTimezone } from '@/lib/world-countries';

const safeImageUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
    'Image URL must be a valid http(s) or relative path'
  )
  .transform((v) => (v && v.length > 0 ? v : null));

const patchRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  address: z.string().trim().min(3).max(300).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().max(100).optional(),
  zipCode: z.string().trim().max(20).optional(),
  phone: z.string().trim().max(35).optional().nullable(),
  email: z.string().trim().email().optional().nullable().or(z.literal('')),
  website: z.string().trim().max(300).optional().nullable(),
  priceRange: z.string().trim().max(10).optional(),
  cuisineTypes: z.array(z.nativeEnum(CuisineType)).optional(),
  deliveryFee: z.coerce.number().min(0).max(500).optional(),
  minimumOrderAmount: z.coerce.number().min(0).max(5000).optional(),
  estimatedPrepTime: z.coerce.number().int().min(5).max(180).optional(),
  commissionRate: z.coerce.number().min(0).max(0.5).optional(),
  acceptsRescue: z.boolean().optional(),
  isActive: z.boolean().optional(),
  isApproved: z.boolean().optional(),
  isVerified: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  featuredRank: z.coerce.number().int().min(0).max(1000).optional(),
  timezone: z.string().trim().max(80).optional(),
  ownerEmail: z.string().trim().email('Invalid transfer owner email').optional().or(z.literal('')),
  imageUrl: safeImageUrl,
  coverImage: safeImageUrl,
  reason: z.string().trim().max(500).optional(),
});

const RESTAURANT_FIELD_LABELS: Record<string, string> = {
  name: 'Restaurant Name',
  description: 'Description',
  address: 'Street Address',
  city: 'City',
  state: 'State/Province',
  zipCode: 'Postal Code',
  phone: 'Phone',
  email: 'Contact Email',
  website: 'Website',
  priceRange: 'Price Range',
  cuisineTypes: 'Cuisines',
  deliveryFee: 'Delivery Fee',
  minimumOrderAmount: 'Minimum Order',
  estimatedPrepTime: 'Prep Time (min)',
  commissionRate: 'Commission Rate',
  acceptsRescue: 'Nightly Rescue Enabled',
  isActive: 'Active Status',
  isApproved: 'Approved Status',
  isVerified: 'Verified Badge',
  isFeatured: 'Featured Store',
  featuredRank: 'Featured Rank',
  timezone: 'Timezone',
  imageUrl: 'Logo Image',
  coverImage: 'Cover Banner',
};

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;
    const { id } = await params;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id },
      include: {
        owner: { select: { id: true, name: true, email: true, phone: true } },
        menuItems: {
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            category: true,
            imageUrl: true,
            isAvailable: true,
            isVisible: true,
            approvalStatus: true,
          },
        },
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, restaurant.city)) {
      return NextResponse.json(
        { error: 'Restaurant is outside your administrative area' },
        { status: 403 }
      );
    }

    return NextResponse.json({
      restaurant,
      canDirectEdit: ctx.adminTier === 'REGION',
    });
  } catch (error) {
    console.error('[AdminRestaurantDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load restaurant' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    // Strictly Tier-2 Regional Admin ONLY
    const regionalGuard = requireRegionalAdmin(ctx);
    if (!regionalGuard.ok) {
      return NextResponse.json({ error: regionalGuard.error }, { status: regionalGuard.status });
    }

    const { id } = await params;
    const body = await request.json();
    const parsed = patchRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid restaurant update payload' },
        { status: 400 }
      );
    }

    const existing = await prisma.restaurant.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, existing.city, 'region')) {
      return NextResponse.json(
        { error: 'Restaurant is outside your regional scope' },
        { status: 403 }
      );
    }

    const { reason, ownerEmail: rawTransferEmail, ...fields } = parsed.data;
    if (fields.city && !canAdminAccessCity(ctx, fields.city, 'region')) {
      return NextResponse.json(
        { error: `Target city "${fields.city}" is outside your regional scope` },
        { status: 403 }
      );
    }

    if (fields.timezone && !isValidIanaTimezone(fields.timezone)) {
      return NextResponse.json(
        { error: `Invalid IANA timezone "${fields.timezone}". Example: Europe/Berlin` },
        { status: 400 }
      );
    }

    // Optional Restaurant Ownership Transfer via ownerEmail
    let transferTargetOwner: {
      id: string;
      name: string;
      email: string;
      role: string;
      isActive: boolean;
    } | null = null;
    if (rawTransferEmail && rawTransferEmail.trim().length > 0) {
      const normalizedTransferEmail = normalizeEmail(rawTransferEmail);
      const candidate = await prisma.user.findUnique({
        where: { email: normalizedTransferEmail },
        select: { id: true, name: true, email: true, role: true, isActive: true },
      });
      if (!candidate) {
        return NextResponse.json(
          { error: `No account found with email "${normalizedTransferEmail}" for ownership transfer.` },
          { status: 404 }
        );
      }
      if (!candidate.isActive) {
        return NextResponse.json(
          { error: 'Cannot transfer ownership to a suspended/deactivated account.' },
          { status: 400 }
        );
      }
      if (candidate.role === 'ADMIN') {
        return NextResponse.json(
          { error: 'Administrator accounts cannot own restaurants.' },
          { status: 403 }
        );
      }
      if (candidate.id !== existing.ownerId) {
        transferTargetOwner = candidate;
      }
    }

    const normalizedAfter: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(fields)) {
      if (val !== undefined) {
        normalizedAfter[key] = key === 'email' && val === '' ? null : val;
      }
    }
    if (transferTargetOwner) {
      normalizedAfter.ownerId = transferTargetOwner.id;
    }

    const changes = computeFieldChanges(
      existing as unknown as Record<string, unknown>,
      normalizedAfter,
      RESTAURANT_FIELD_LABELS
    );

    const updated = transferTargetOwner
      ? await prisma.$transaction(async (tx) => {
          if (transferTargetOwner.role === 'CUSTOMER') {
            await tx.user.update({
              where: { id: transferTargetOwner.id },
              data: { role: 'RESTAURANT_OWNER' },
            });
          }
          const savedRest = await tx.restaurant.update({
            where: { id },
            data: normalizedAfter,
          });
          await tx.notification.create({
            data: {
              userId: transferTargetOwner.id,
              type: 'SYSTEM',
              title: 'Restaurant Ownership Transferred to You',
              message: `Ownership of "${savedRest.name}" in ${savedRest.city} has been transferred to your account by a Regional Administrator${reason ? `: ${reason}` : '.'}`,
              region: savedRest.city,
              data: { restaurantId: id, url: '/restaurant/dashboard' },
            },
          });
          await tx.notification.create({
            data: {
              userId: existing.ownerId,
              type: 'SYSTEM',
              title: 'Restaurant Ownership Transferred',
              message: `Ownership of "${savedRest.name}" in ${savedRest.city} was transferred to ${transferTargetOwner.name} (${transferTargetOwner.email})${reason ? `: ${reason}` : '.'}`,
              region: savedRest.city,
              data: { restaurantId: id, url: '/profile' },
            },
          });
          return savedRest;
        })
      : await prisma.restaurant.update({
          where: { id },
          data: normalizedAfter,
        });

    if (!transferTargetOwner) {
      await prisma.notification.create({
        data: {
          userId: existing.ownerId,
          type: 'SYSTEM',
          title: 'Storefront Updated by Regional Admin',
          message: `Your Regional Administrator directly updated "${updated.name}" (${changes.length} field${changes.length === 1 ? '' : 's'} changed)${reason ? `: ${reason}` : '.'}`,
          region: updated.city,
          data: { restaurantId: id, url: '/restaurant/dashboard' },
        },
      });
    }

    if (transferTargetOwner) {
      await createAuditLog({
        action: 'RESTAURANT_OWNER_TRANSFERRED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'RESTAURANT',
        details: buildRichAuditDetails({
          summary: `Transferred ownership of "${updated.name}" (${updated.city}) to ${transferTargetOwner.name} (${transferTargetOwner.email})`,
          entityName: updated.name,
          city: updated.city,
          reason: reason || null,
          changes: [
            { field: 'ownerId', label: 'Owner Account', from: existing.ownerId, to: transferTargetOwner.id },
            ...changes,
          ],
          metadata: {
            restaurantName: updated.name,
            previousOwnerId: existing.ownerId,
            newOwnerId: transferTargetOwner.id,
            newOwnerEmail: transferTargetOwner.email,
          },
        }),
        ipAddress: getClientIP(request),
      });
    } else {
      await createAuditLog({
        action: 'RESTAURANT_EDITED_BY_ADMIN',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'RESTAURANT',
        details: buildRichAuditDetails({
          summary: `Directly edited restaurant "${updated.name}" in ${updated.city} (${changes.length} field${changes.length === 1 ? '' : 's'} changed)`,
          entityName: updated.name,
          city: updated.city,
          reason: reason || null,
          changes,
          metadata: { restaurantName: updated.name },
        }),
        ipAddress: getClientIP(request),
      });
    }

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, restaurant: updated, changesCount: changes.length });
  } catch (error) {
    console.error('[AdminRestaurantDetail PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update restaurant' }, { status: 500 });
  }
}
