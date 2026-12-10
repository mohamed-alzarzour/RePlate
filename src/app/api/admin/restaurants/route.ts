// API Route: POST /api/admin/restaurants
// Strictly Tier-2 Regional Admin direct restaurant creation (within their region) without waiting for partner signup.
import { NextRequest, NextResponse } from 'next/server';
import { CuisineType, DayOfWeek } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireRegionalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { normalizeEmail, strongPasswordSchema } from '@/lib/security';
import { getDefaultTimezoneForRegion, isValidIanaTimezone } from '@/lib/world-countries';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const ALL_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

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

const createRestaurantSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name must be at least 2 characters').max(120),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(2000),
  address: z.string().trim().min(3, 'Street address is required').max(300),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().max(100).optional(),
  zipCode: z.string().trim().max(20).optional(),
  country: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(80).optional(),
  isFeatured: z.boolean().optional().default(false),
  featuredRank: z.coerce.number().int().min(0).max(1000).optional().default(0),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  phone: z.string().trim().max(35).optional().nullable(),
  email: z.string().trim().email('Invalid restaurant email').optional().nullable().or(z.literal('')),
  website: z.string().trim().max(300).optional().nullable(),
  cuisineTypes: z.array(z.nativeEnum(CuisineType)).default([CuisineType.TURKISH]),
  priceRange: z.string().trim().max(10).default('₺₺'),
  deliveryFee: z.coerce.number().min(0).max(500).default(15),
  minimumOrderAmount: z.coerce.number().min(0).max(5000).default(80),
  estimatedPrepTime: z.coerce.number().int().min(5).max(180).default(30),
  commissionRate: z.coerce.number().min(0).max(0.5).default(0.15),
  acceptsRescue: z.boolean().default(true),
  imageUrl: safeImageUrl,
  coverImage: safeImageUrl,
  publishImmediately: z.boolean().default(true),
  ownerMode: z.enum(['existing', 'new']).default('existing'),
  ownerEmail: z.string().trim().email('Owner email is required'),
  ownerName: z.string().trim().min(2).max(120).optional(),
  ownerPhone: z.string().trim().max(35).optional().nullable(),
  ownerPassword: strongPasswordSchema.optional(),
});

function toSlug(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'restaurant';
}

export async function POST(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    // Strictly Tier-2 Regional Admin ONLY (blocks Global Super Admin & City Admin)
    const regionalGuard = requireRegionalAdmin(ctx);
    if (!regionalGuard.ok) {
      return NextResponse.json({ error: regionalGuard.error }, { status: regionalGuard.status });
    }

    const body = await request.json();
    const parsed = createRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid restaurant payload' },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Must be within this Regional Admin's region
    if (!canAdminAccessCity(ctx, d.city, 'region')) {
      return NextResponse.json(
        { error: `City "${d.city}" is outside your regional scope (${ctx.adminScopeRegion || 'assigned region'}).` },
        { status: 403 }
      );
    }

    const ownerEmail = normalizeEmail(d.ownerEmail);
    const existingOwner = await prisma.user.findUnique({
      where: { email: ownerEmail },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    });

    if (d.ownerMode === 'existing') {
      if (!existingOwner) {
        return NextResponse.json(
          { error: `No existing user found with email "${ownerEmail}". Switch to "Create New Partner Owner" to create one.` },
          { status: 404 }
        );
      }
      if (existingOwner.role === 'ADMIN') {
        return NextResponse.json(
          { error: 'Administrator accounts cannot be assigned as restaurant owners.' },
          { status: 403 }
        );
      }
    } else {
      if (existingOwner) {
        return NextResponse.json(
          { error: `An account with email "${ownerEmail}" already exists. Use "Link Existing Account" instead.` },
          { status: 409 }
        );
      }
      if (!d.ownerName || !d.ownerPassword) {
        return NextResponse.json(
          { error: 'Owner full name and a strong password are required when creating a new partner account.' },
          { status: 400 }
        );
      }
    }

    const baseSlug = toSlug(d.name);
    const slugConflict = await prisma.restaurant.findUnique({
      where: { slug: baseSlug },
      select: { id: true },
    });
    const finalSlug = slugConflict
      ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
      : baseSlug;

    const hashedOwnerPassword =
      d.ownerMode === 'new' && d.ownerPassword
        ? await bcrypt.hash(d.ownerPassword, 12)
        : null;

    const createdRestaurant = await prisma.$transaction(async (tx) => {
      let ownerId: string;
      if (d.ownerMode === 'existing' && existingOwner) {
        ownerId = existingOwner.id;
        if (existingOwner.role === 'CUSTOMER') {
          await tx.user.update({
            where: { id: ownerId },
            data: { role: 'RESTAURANT_OWNER' },
          });
        }
      } else {
        const newOwner = await tx.user.create({
          data: {
            name: d.ownerName!.trim(),
            email: ownerEmail,
            phone: d.ownerPhone?.trim() || null,
            passwordHash: hashedOwnerPassword!,
            role: 'RESTAURANT_OWNER',
            emailVerified: true,
          },
          select: { id: true },
        });
        ownerId = newOwner.id;
      }

      const rest = await tx.restaurant.create({
        data: {
          name: d.name,
          slug: finalSlug,
          description: d.description,
          ownerId,
          address: d.address,
          city: d.city,
          state: d.state || d.city,
          zipCode: d.zipCode || '00000',
          country: d.country || ctx.adminScopeRegion || 'Turkey',
          timezone:
            d.timezone && isValidIanaTimezone(d.timezone)
              ? d.timezone
              : getDefaultTimezoneForRegion(d.country || ctx.adminScopeRegion, d.city),
          isFeatured: d.isFeatured,
          featuredRank: d.featuredRank,
          latitude: d.latitude ?? 41.2061,
          longitude: d.longitude ?? 32.6204,
          cuisineTypes: d.cuisineTypes.length > 0 ? d.cuisineTypes : [CuisineType.TURKISH],
          phone: d.phone?.trim() || null,
          email: d.email && d.email.trim() ? d.email.trim() : ownerEmail,
          website: d.website?.trim() || null,
          priceRange: d.priceRange,
          paymentMethods: ['CASH', 'CREDIT_CARD', 'DEBIT_CARD'],
          imageUrl: d.imageUrl,
          coverImage: d.coverImage,
          deliveryFee: d.deliveryFee,
          minimumOrderAmount: d.minimumOrderAmount,
          estimatedPrepTime: d.estimatedPrepTime,
          commissionRate: d.commissionRate,
          acceptsRescue: d.acceptsRescue,
          isApproved: d.publishImmediately,
          isVerified: d.publishImmediately,
          isActive: true,
        },
      });

      await tx.operatingHours.createMany({
        data: ALL_DAYS.map((dayOfWeek) => ({
          restaurantId: rest.id,
          dayOfWeek,
          openTime: '09:00',
          closeTime: '23:00',
          isClosed: false,
          rescueStartTime: '21:00',
          rescueEndTime: '23:00',
        })),
      });

      await tx.notification.create({
        data: {
          userId: ownerId,
          type: 'SYSTEM',
          title: 'Restaurant Created by Regional Admin',
          message: `"${rest.name}" in ${rest.city} was added to RePlate by your Regional Administrator${d.publishImmediately ? ' and is now live.' : '.'}`,
          region: rest.city,
          data: { restaurantId: rest.id, url: '/restaurant/dashboard' },
        },
      });

      return rest;
    });

    await createAuditLog({
      action: 'RESTAURANT_CREATED_BY_ADMIN',
      adminId: ctx.adminId,
      targetId: createdRestaurant.id,
      targetType: 'RESTAURANT',
      details: buildRichAuditDetails({
        summary: `Directly created restaurant "${createdRestaurant.name}" in ${createdRestaurant.city} (owner: ${ownerEmail}, ${d.publishImmediately ? 'published immediately' : 'saved as pending'})`,
        entityName: createdRestaurant.name,
        city: createdRestaurant.city,
        metadata: {
          slug: createdRestaurant.slug,
          ownerEmail,
          ownerMode: d.ownerMode,
          deliveryFee: d.deliveryFee,
          minimumOrderAmount: d.minimumOrderAmount,
          publishImmediately: d.publishImmediately,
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

    return NextResponse.json({ success: true, restaurant: createdRestaurant }, { status: 201 });
  } catch (error) {
    console.error('[AdminRestaurants POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create restaurant' }, { status: 500 });
  }
}
