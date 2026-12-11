// Restaurant Owner Portal API - Get, Create, Update owned restaurant(s)
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { CuisineType, DayOfWeek, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { normalizeCuisineType } from '@/lib/search-params';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const restaurantId = request.nextUrl.searchParams.get('restaurantId');

    const ownedRestaurants = await prisma.restaurant.findMany({
      where: { ownerId: session.user.id },
      select: {
        id: true,
        name: true,
        city: true,
        isApproved: true,
        isVerified: true,
        isActive: true,
        isRescueActive: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const targetId =
      restaurantId && ownedRestaurants.some((r) => r.id === restaurantId)
        ? restaurantId
        : ownedRestaurants[0]?.id;

    if (!targetId) {
      return NextResponse.json({
        restaurant: null,
        restaurants: [],
        needsSetup: true,
      });
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: targetId },
      include: {
        menuItems: {
          include: {
            itemOptions: { include: { choices: true } },
            nightlyRescueItems: {
              where: { status: { in: ['ACTIVE', 'SCHEDULED'] } },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        operatingHours: true,
      },
    });

    if (!restaurant) {
      return NextResponse.json({ restaurant: null, restaurants: [], needsSetup: true });
    }

    const [pendingRequest, menuModificationRequests] = await Promise.all([
      prisma.modificationRequest.findFirst({
        where: {
          restaurantId: restaurant.id,
          type: 'INFO_UPDATE',
          status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, adminNote: true, data: true },
      }),
      prisma.modificationRequest.findMany({
        where: {
          restaurantId: restaurant.id,
          type: { in: ['NEW_MENU_ITEM', 'MENU_UPDATE'] },
          status: { in: ['PENDING', 'CHANGES_REQUESTED', 'REJECTED'] },
        },
        orderBy: { updatedAt: 'desc' },
        take: 100,
        select: {
          id: true,
          type: true,
          status: true,
          adminNote: true,
          relatedMenuItemId: true,
          updatedAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      restaurant,
      restaurants: ownedRestaurants,
      pendingRequest,
      menuModificationRequests,
    });
  } catch (error) {
    console.error('[Restaurant GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch restaurant' }, { status: 500 });
  }
}

const operatingHoursSchema = z.object({
  day: z.string(),
  openTime: z.string(),
  closeTime: z.string(),
  isClosed: z.boolean(),
  rescueStartTime: z.string().optional().nullable(),
  rescueEndTime: z.string().optional().nullable(),
});

const updateRestaurantSchema = z.object({
  restaurantId: z.string().optional(),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  website: z.string().trim().url().optional().or(z.literal('')),
  socialMedia: z
    .object({
      facebook: z.string().optional(),
      instagram: z.string().optional(),
      twitter: z.string().optional(),
    })
    .optional(),
  priceRange: z.string().trim().max(10).optional(),
  paymentMethods: z.array(z.string()).optional(),
  amenities: z.array(z.string()).optional(),
  capacity: z.coerce.number().int().min(0).max(5000).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  deliveryFee: z.coerce.number().min(0).max(500).optional(),
  minimumOrderAmount: z.coerce.number().min(0).max(5000).optional(),
  estimatedPrepTime: z.coerce.number().int().min(5).max(180).optional(),
  deliveryRadius: z.coerce.number().min(1).max(100).optional(),
  isRescueActive: z.boolean().optional(),
  autoOpenEnabled: z.boolean().optional(),
  cuisineTypes: z.array(z.string()).optional(),
  enabledCategories: z.array(z.string()).optional(),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  coverImage: z.string().optional().nullable().or(z.literal('')),
  themeColor: z.string().optional().nullable().or(z.literal('')),
  operatingHours: z.array(operatingHoursSchema).optional(),
  address: z
    .object({
      street: z.string(),
      buildingNo: z.string().optional(),
      floor: z.string().optional(),
      suite: z.string().optional(),
      city: z.string(),
      state: z.string().optional(),
      zipCode: z.string().optional(),
      country: z.string().optional(),
    })
    .optional(),
});

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const validated = updateRestaurantSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const data = validated.data;
    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ownerId: session.user.id,
        ...(data.restaurantId ? { id: data.restaurantId } : {}),
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    // Build safe direct-update fields (ONLY include fields explicitly provided so nothing is wiped!)
    const directUpdate: Prisma.RestaurantUpdateInput = {};
    if (data.isRescueActive !== undefined) directUpdate.isRescueActive = data.isRescueActive;
    if (data.autoOpenEnabled !== undefined) directUpdate.autoOpenEnabled = data.autoOpenEnabled;
    if (data.enabledCategories !== undefined) directUpdate.enabledCategories = data.enabledCategories;
    if (data.email !== undefined) directUpdate.email = data.email || null;
    if (data.website !== undefined) directUpdate.website = data.website || null;
    if (data.socialMedia !== undefined) {
      directUpdate.socialMedia = data.socialMedia as Prisma.InputJsonValue;
    }
    if (data.priceRange !== undefined) directUpdate.priceRange = data.priceRange;
    if (data.paymentMethods !== undefined) directUpdate.paymentMethods = data.paymentMethods;
    if (data.amenities !== undefined) directUpdate.amenities = data.amenities;
    if (data.capacity !== undefined) directUpdate.capacity = data.capacity;
    if (data.latitude !== undefined) directUpdate.latitude = data.latitude;
    if (data.longitude !== undefined) directUpdate.longitude = data.longitude;
    if (data.deliveryFee !== undefined) directUpdate.deliveryFee = data.deliveryFee;
    if (data.minimumOrderAmount !== undefined) {
      directUpdate.minimumOrderAmount = data.minimumOrderAmount;
    }
    if (data.estimatedPrepTime !== undefined) {
      directUpdate.estimatedPrepTime = data.estimatedPrepTime;
    }
    if (data.deliveryRadius !== undefined) directUpdate.deliveryRadius = data.deliveryRadius;
    if (data.imageUrl !== undefined) directUpdate.imageUrl = data.imageUrl || null;
    if (data.coverImage !== undefined) directUpdate.coverImage = data.coverImage || null;
    if (data.themeColor !== undefined) directUpdate.themeColor = data.themeColor || null;
    if (data.cuisineTypes !== undefined) {
      const normalizedCuisines = data.cuisineTypes
        .map((c) => normalizeCuisineType(c))
        .filter((c): c is CuisineType => Boolean(c));
      if (normalizedCuisines.length > 0) {
        directUpdate.cuisineTypes = normalizedCuisines;
      }
    }

    // Sensitive identity/location/schedule changes go through Admin Approval (ModificationRequest)
    const sensitiveFields = ['name', 'phone', 'address', 'description', 'operatingHours'] as const;
    const hasSensitiveUpdates = sensitiveFields.some((k) => data[k] !== undefined);

    if (hasSensitiveUpdates) {
      const modificationData: Record<string, unknown> = {};
      const originalData: Record<string, unknown> = {};

      if (data.name !== undefined) {
        modificationData.name = data.name;
        originalData.name = restaurant.name;
      }
      if (data.phone !== undefined) {
        modificationData.phone = data.phone;
        originalData.phone = restaurant.phone;
      }
      if (data.description !== undefined) {
        modificationData.description = data.description;
        originalData.description = restaurant.description;
      }
      if (data.address !== undefined) {
        modificationData.address = data.address;
        originalData.address = {
          street: restaurant.address,
          buildingNo: restaurant.buildingNo,
          floor: restaurant.floor,
          suite: restaurant.suite,
          city: restaurant.city,
          state: restaurant.state,
          zipCode: restaurant.zipCode,
          country: restaurant.country,
        };
      }
      if (data.operatingHours !== undefined) {
        modificationData.operatingHours = data.operatingHours;
        const currentHours = await prisma.operatingHours.findMany({
          where: { restaurantId: restaurant.id },
          select: {
            dayOfWeek: true,
            openTime: true,
            closeTime: true,
            isClosed: true,
            rescueStartTime: true,
            rescueEndTime: true,
          },
        });
        originalData.operatingHours = currentHours;
      }

      const pendingRequest = await prisma.$transaction(async (tx) => {
        if (Object.keys(directUpdate).length > 0) {
          await tx.restaurant.update({
            where: { id: restaurant.id },
            data: directUpdate,
          });
        }

        const existingRequest = await tx.modificationRequest.findFirst({
          where: {
            restaurantId: restaurant.id,
            type: 'INFO_UPDATE',
            status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
          },
        });

        if (existingRequest) {
          const mergedData = {
            ...((existingRequest.data as Record<string, unknown>) || {}),
            ...modificationData,
          };
          return tx.modificationRequest.update({
            where: { id: existingRequest.id },
            data: {
              data: mergedData as Prisma.InputJsonValue,
              status: 'PENDING',
              adminNote:
                existingRequest.status === 'CHANGES_REQUESTED' ? null : existingRequest.adminNote,
            },
          });
        }

        return tx.modificationRequest.create({
          data: {
            restaurantId: restaurant.id,
            type: 'INFO_UPDATE',
            data: modificationData as Prisma.InputJsonValue,
            originalData: originalData as Prisma.InputJsonValue,
            targetCity: data.address?.city || restaurant.city,
            status: 'PENDING',
          },
        });
      });

      if (Object.keys(directUpdate).length > 0) {
        try {
          revalidateTag('homepage', 'default');
          revalidateTag('restaurants', 'default');
          revalidateTag('restaurant-menu', 'default');
        } catch {
          // Ignore outside Next.js cache context
        }
      }

      if (session.user.role === 'RESTAURANT_OWNER') {
        const sensitiveChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
        if (data.name !== undefined && data.name !== restaurant.name) {
          sensitiveChanges.push({ field: 'name', label: 'Restaurant Name', from: restaurant.name, to: data.name });
        }
        if (data.phone !== undefined && data.phone !== restaurant.phone) {
          sensitiveChanges.push({ field: 'phone', label: 'Phone', from: restaurant.phone, to: data.phone });
        }
        if (data.description !== undefined && data.description !== restaurant.description) {
          sensitiveChanges.push({ field: 'description', label: 'Description', from: restaurant.description, to: data.description });
        }
        if (data.address !== undefined) {
          sensitiveChanges.push({
            field: 'address',
            label: 'Address',
            from: `${restaurant.address}, ${restaurant.city}`,
            to: `${data.address.street || restaurant.address}, ${data.address.city || restaurant.city}`,
          });
        }
        if (data.operatingHours !== undefined) {
          sensitiveChanges.push({
            field: 'operatingHours',
            label: 'Operating Hours',
            from: 'Previous weekly schedule',
            to: `${data.operatingHours.length} day schedule submitted`,
          });
        }

        const changeSummary =
          sensitiveChanges.length > 0
            ? sensitiveChanges
                .map((c) => `${c.label}: "${String(c.from ?? '—')}" → "${String(c.to ?? '—')}"`)
                .join('; ')
            : Object.keys(modificationData).join(', ');

        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_SETTINGS_CHANGE_REQUESTED',
          summary: `Submitted profile/schedule edit request for admin review (${changeSummary})`,
          restaurantId: restaurant.id,
          city: restaurant.city,
          metadata: {
            modificationId: pendingRequest.id,
            requestedFields: Object.keys(modificationData),
            directUpdatedFields: Object.keys(directUpdate),
            changes: sensitiveChanges,
          },
          ipAddress: getClientIP(request),
        });
      }

      return NextResponse.json({
        success: true,
        pendingApproval: true,
        message: 'Changes submitted for Admin Approval',
        modificationId: pendingRequest.id,
      });
    }

    const updatedRestaurant = await prisma.restaurant.update({
      where: { id: restaurant.id },
      data: directUpdate,
      include: { menuItems: true, operatingHours: true },
    });

    if (session.user.role === 'RESTAURANT_OWNER' && Object.keys(directUpdate).length > 0) {
      const openingModeChanged = data.autoOpenEnabled !== undefined;
      const directChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
      const trackField = (field: string, label: string, fromVal: unknown, toVal: unknown) => {
        if (toVal !== undefined && JSON.stringify(fromVal) !== JSON.stringify(toVal)) {
          directChanges.push({ field, label, from: fromVal, to: toVal });
        }
      };
      trackField('autoOpenEnabled', 'Daily Opening Mode', restaurant.autoOpenEnabled ? 'Automatic' : 'Manual', data.autoOpenEnabled !== undefined ? (data.autoOpenEnabled ? 'Automatic' : 'Manual') : undefined);
      trackField('isRescueActive', 'Nightly Rescue Mode', restaurant.isRescueActive ? 'Active' : 'Off', data.isRescueActive !== undefined ? (data.isRescueActive ? 'Active' : 'Off') : undefined);
      trackField('deliveryFee', 'Delivery Fee', restaurant.deliveryFee, data.deliveryFee);
      trackField('minimumOrderAmount', 'Min Order Amount', restaurant.minimumOrderAmount, data.minimumOrderAmount);
      trackField('estimatedPrepTime', 'Estimated Prep Time (min)', restaurant.estimatedPrepTime, data.estimatedPrepTime);
      trackField('deliveryRadius', 'Delivery Radius (km)', restaurant.deliveryRadius, data.deliveryRadius);
      trackField('email', 'Contact Email', restaurant.email, data.email);
      trackField('website', 'Website', restaurant.website, data.website);
      trackField('priceRange', 'Price Range', restaurant.priceRange, data.priceRange);
      trackField('capacity', 'Seating Capacity', restaurant.capacity, data.capacity);
      trackField('themeColor', 'Theme Color', restaurant.themeColor, data.themeColor);
      if (data.imageUrl !== undefined && data.imageUrl !== restaurant.imageUrl) {
        directChanges.push({ field: 'imageUrl', label: 'Logo Image', from: restaurant.imageUrl ? 'Previous logo' : 'None', to: data.imageUrl ? 'Updated logo' : 'Removed' });
      }
      if (data.coverImage !== undefined && data.coverImage !== restaurant.coverImage) {
        directChanges.push({ field: 'coverImage', label: 'Cover Banner', from: restaurant.coverImage ? 'Previous banner' : 'None', to: data.coverImage ? 'Updated banner' : 'Removed' });
      }
      if (data.cuisineTypes !== undefined) {
        directChanges.push({ field: 'cuisineTypes', label: 'Cuisines', from: restaurant.cuisineTypes.join(', '), to: data.cuisineTypes.join(', ') });
      }
      if (data.paymentMethods !== undefined) {
        directChanges.push({ field: 'paymentMethods', label: 'Payment Methods', from: restaurant.paymentMethods.join(', '), to: data.paymentMethods.join(', ') });
      }
      if (data.enabledCategories !== undefined) {
        directChanges.push({ field: 'enabledCategories', label: 'Menu Categories', from: restaurant.enabledCategories.join(', '), to: data.enabledCategories.join(', ') });
      }

      const diffText =
        directChanges.length > 0
          ? directChanges.map((c) => `${c.label}: ${String(c.from ?? '—')} → ${String(c.to ?? '—')}`).join('; ')
          : Object.keys(directUpdate).join(', ');

      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: openingModeChanged ? 'PARTNER_OPENING_MODE_CHANGED' : 'PARTNER_SETTINGS_UPDATED',
        summary: openingModeChanged
          ? `Changed daily opening mode to ${data.autoOpenEnabled ? 'Automatic Daily Schedule' : 'Manual Daily Open'} (${diffText})`
          : `Updated restaurant settings: ${diffText}`,
        restaurantId: restaurant.id,
        city: restaurant.city,
        metadata: {
          updatedFields: Object.keys(directUpdate),
          autoOpenEnabled: data.autoOpenEnabled,
          changes: directChanges,
        },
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

    return NextResponse.json({ success: true, restaurant: updatedRestaurant });
  } catch (error) {
    console.error('[Restaurant PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update restaurant' }, { status: 500 });
  }
}

const createRestaurantSchema = z.object({
  name: z.string().trim().min(2, 'Restaurant name must be at least 2 characters').max(120),
  description: z.string().trim().max(1000).default(''),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email().optional().or(z.literal('')),
  address: z.string().trim().min(2).default('Merkez Mah. Ana Cadde'),
  buildingNo: z.string().trim().max(20).optional(),
  floor: z.string().trim().max(20).optional(),
  suite: z.string().trim().max(20).optional(),
  city: z.string().trim().min(2).default('Karabük'),
  state: z.string().trim().default('Karabük'),
  zipCode: z.string().trim().default('78000'),
  country: z.string().trim().default('Turkey'),
  latitude: z.coerce.number().min(-90).max(90).default(41.2061),
  longitude: z.coerce.number().min(-180).max(180).default(32.6204),
  cuisineTypes: z.array(z.string()).optional(),
  deliveryFee: z.coerce.number().min(0).max(500).default(15),
  minimumOrderAmount: z.coerce.number().min(0).max(5000).default(80),
  estimatedPrepTime: z.coerce.number().int().min(10).max(120).default(30),
  deliveryRadius: z.coerce.number().min(1).max(100).default(10),
  imageUrl: z.string().optional().nullable(),
  coverImage: z.string().optional().nullable(),
  operatingHours: z.array(operatingHoursSchema).optional(),
});

function slugify(name: string): string {
  const base = name
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'restaurant'}-${Date.now().toString(36).slice(-5)}`;
}

const DEFAULT_DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Not authorized to create restaurants' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid restaurant details' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        d.city,
        'register a restaurant via partner endpoint'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    }

    const cuisines = (d.cuisineTypes ?? ['TURKISH'])
      .map((c) => normalizeCuisineType(c))
      .filter((c): c is CuisineType => Boolean(c));

    const hourByDay = new Map(
      (d.operatingHours ?? []).map((h) => [h.day.toUpperCase(), h])
    );

    const restaurant = await prisma.restaurant.create({
      data: {
        ownerId: session.user.id,
        name: d.name,
        slug: slugify(d.name),
        description: d.description,
        phone: d.phone || null,
        email: d.email || null,
        address: d.address,
        buildingNo: d.buildingNo || null,
        floor: d.floor || null,
        suite: d.suite || null,
        city: d.city,
        state: d.state || d.city,
        zipCode: d.zipCode,
        country: d.country,
        latitude: d.latitude,
        longitude: d.longitude,
        cuisineTypes: cuisines.length > 0 ? cuisines : [CuisineType.TURKISH],
        enabledCategories: ['Main Course', 'Starters', 'Drinks', 'Desserts'],
        deliveryFee: d.deliveryFee,
        minimumOrderAmount: d.minimumOrderAmount,
        estimatedPrepTime: d.estimatedPrepTime,
        deliveryRadius: d.deliveryRadius,
        imageUrl: d.imageUrl || null,
        coverImage: d.coverImage || null,
        isActive: true,
        isApproved: false,
        isVerified: false,
        operatingHours: {
          create: DEFAULT_DAYS.map((dayOfWeek) => {
            const custom = hourByDay.get(dayOfWeek);
            return {
              dayOfWeek,
              openTime: custom?.openTime || '09:00',
              closeTime: custom?.closeTime || '23:00',
              isClosed: custom?.isClosed ?? false,
              rescueStartTime: custom?.rescueStartTime || '21:00',
              rescueEndTime: custom?.rescueEndTime || '02:00',
            };
          }),
        },
      },
      include: { operatingHours: true },
    });

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_RESTAURANT_CREATED',
        summary: `Registered new restaurant branch "${restaurant.name}" in ${restaurant.city} (delivery fee ${d.deliveryFee}, min order ${d.minimumOrderAmount}, pending admin approval)`,
        restaurantId: restaurant.id,
        city: restaurant.city,
        metadata: {
          name: restaurant.name,
          city: restaurant.city,
          address: restaurant.address,
          deliveryFee: d.deliveryFee,
          minimumOrderAmount: d.minimumOrderAmount,
          cuisines: restaurant.cuisineTypes,
        },
        ipAddress: getClientIP(request),
      });
    }

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, restaurant }, { status: 201 });
  } catch (error) {
    console.error('[Restaurant POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create restaurant' }, { status: 500 });
  }
}
