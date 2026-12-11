// API Route: POST /api/restaurant/menu - Create menu item with modifiers, dietary tags & approval request
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { Allergen, DietaryTag, type Prisma } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireScopedOperationalAdminForCity } from '@/lib/admin-auth';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const optionChoiceSchema = z.object({
  name: z.string().trim().min(1, 'Choice name is required').max(80),
  priceAdd: z.coerce.number().min(0).max(5000).default(0),
});

const itemOptionSchema = z.object({
  name: z.string().trim().min(1, 'Option group name is required').max(80),
  isRequired: z.boolean().default(false),
  minSelect: z.coerce.number().int().min(0).max(20).default(0),
  maxSelect: z.coerce.number().int().min(1).max(20).default(1),
  choices: z.array(optionChoiceSchema).min(1, 'Each option group needs at least 1 choice'),
});

const createMenuItemSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1000),
  price: z.coerce.number().min(0.01, 'Price must be greater than 0').max(100000),
  category: z.string().trim().min(1, 'Category is required').max(60),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  ingredients: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  nutritionInfo: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  maxDailyQuantity: z.coerce.number().int().min(1).max(10000).optional().nullable(),
  calories: z.coerce.number().int().min(0).max(10000).optional().nullable(),
  prepTime: z.coerce.number().int().min(1).max(240).optional().nullable(),
  allergens: z.array(z.nativeEnum(Allergen)).optional().default([]),
  dietaryTags: z.array(z.nativeEnum(DietaryTag)).optional().default([]),
  itemOptions: z.array(itemOptionSchema).optional().default([]),
  restaurantId: z.string().min(1, 'restaurantId is required'),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const validated = createMenuItemSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { restaurantId, itemOptions, ...data } = validated.data;

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, ownerId: true, city: true },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }
    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        restaurant.city,
        'create restaurant menu items'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    const menuItem = await prisma.menuItem.create({
      data: {
        name: data.name,
        description: data.description,
        price: data.price,
        category: data.category,
        imageUrl: data.imageUrl || null,
        ingredients: data.ingredients || null,
        nutritionInfo: data.nutritionInfo || null,
        maxDailyQuantity: data.maxDailyQuantity ?? null,
        calories: data.calories ?? null,
        prepTime: data.prepTime ?? null,
        allergens: data.allergens,
        dietaryTags: data.dietaryTags,
        restaurantId,
        isAvailable: true,
        approvalStatus: 'PENDING',
        isVisible: false,
        itemOptions:
          itemOptions.length > 0
            ? {
                create: itemOptions.map((opt) => ({
                  name: opt.name,
                  isRequired: opt.isRequired,
                  minSelect: opt.isRequired ? Math.max(1, opt.minSelect) : opt.minSelect,
                  maxSelect: Math.max(opt.maxSelect, opt.isRequired ? 1 : opt.minSelect),
                  choices: {
                    create: opt.choices.map((ch) => ({
                      name: ch.name,
                      priceAdd: ch.priceAdd,
                    })),
                  },
                })),
              }
            : undefined,
      },
      include: {
        itemOptions: { include: { choices: true } },
      },
    });

    await prisma.modificationRequest.create({
      data: {
        restaurantId,
        type: 'NEW_MENU_ITEM',
        data: { ...data, itemOptions } as unknown as Prisma.InputJsonValue,
        targetCity: restaurant.city,
        relatedMenuItemId: menuItem.id,
        status: 'PENDING',
      },
    });

    try {
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_MENU_ITEM_CREATED',
        summary: `Submitted new menu item "${menuItem.name}" (${menuItem.category}, ${menuItem.price}) for admin approval`,
        restaurantId,
        city: restaurant.city,
        metadata: {
          menuItemId: menuItem.id,
          name: menuItem.name,
          category: menuItem.category,
          price: menuItem.price,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ menuItem }, { status: 201 });
  } catch (error) {
    console.error('[RestaurantMenu POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 });
  }
}
