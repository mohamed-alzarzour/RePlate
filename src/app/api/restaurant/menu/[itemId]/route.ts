// API Route: PUT / DELETE /api/restaurant/menu/[itemId]
// Instant availability/stock updates; routes content/price edits on APPROVED items via MENU_UPDATE approval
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
  name: z.string().trim().min(1).max(80),
  priceAdd: z.coerce.number().min(0).max(5000).default(0),
});

const itemOptionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  isRequired: z.boolean().default(false),
  minSelect: z.coerce.number().int().min(0).max(20).default(0),
  maxSelect: z.coerce.number().int().min(1).max(20).default(1),
  choices: z.array(optionChoiceSchema).min(1),
});

const updateMenuItemSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(1000).optional(),
  price: z.coerce.number().min(0.01).max(100000).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  ingredients: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  nutritionInfo: z.string().trim().max(500).optional().nullable().or(z.literal('')),
  maxDailyQuantity: z.coerce.number().int().min(1).max(10000).optional().nullable(),
  calories: z.coerce.number().int().min(0).max(10000).optional().nullable(),
  prepTime: z.coerce.number().int().min(1).max(240).optional().nullable(),
  allergens: z.array(z.nativeEnum(Allergen)).optional(),
  dietaryTags: z.array(z.nativeEnum(DietaryTag)).optional(),
  itemOptions: z.array(itemOptionSchema).optional(),
  isAvailable: z.boolean().optional(),
});

const APPROVAL_GATED_KEYS = [
  'name',
  'description',
  'price',
  'category',
  'imageUrl',
  'ingredients',
  'nutritionInfo',
  'calories',
  'prepTime',
  'allergens',
  'dietaryTags',
  'itemOptions',
] as const;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { itemId } = await params;
    const body = await request.json();
    const validated = updateMenuItemSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const menuItem = await prisma.menuItem.findUnique({
      where: { id: itemId },
      include: {
        restaurant: { select: { id: true, ownerId: true, city: true } },
        itemOptions: { include: { choices: true } },
      },
    });

    if (!menuItem) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        menuItem.restaurant.city,
        'update restaurant menu items'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (menuItem.restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const input = validated.data;
    const hasApprovalGatedEdits = APPROVAL_GATED_KEYS.some((key) => input[key] !== undefined);

    // If item is already APPROVED and owner changes menu content/price/modifiers -> queue MENU_UPDATE for Admin review
    if (menuItem.approvalStatus === 'APPROVED' && hasApprovalGatedEdits) {
      const proposedData: Record<string, unknown> = {};
      const originalData: Record<string, unknown> = {};

      if (input.name !== undefined) {
        proposedData.name = input.name;
        originalData.name = menuItem.name;
      }
      if (input.description !== undefined) {
        proposedData.description = input.description;
        originalData.description = menuItem.description;
      }
      if (input.price !== undefined) {
        proposedData.price = input.price;
        originalData.price = menuItem.price;
      }
      if (input.category !== undefined) {
        proposedData.category = input.category;
        originalData.category = menuItem.category;
      }
      if (input.imageUrl !== undefined) {
        proposedData.imageUrl = input.imageUrl === '' ? null : input.imageUrl;
        originalData.imageUrl = menuItem.imageUrl;
      }
      if (input.ingredients !== undefined) {
        proposedData.ingredients = input.ingredients === '' ? null : input.ingredients;
        originalData.ingredients = menuItem.ingredients;
      }
      if (input.nutritionInfo !== undefined) {
        proposedData.nutritionInfo = input.nutritionInfo === '' ? null : input.nutritionInfo;
        originalData.nutritionInfo = menuItem.nutritionInfo;
      }
      if (input.maxDailyQuantity !== undefined) {
        proposedData.maxDailyQuantity = input.maxDailyQuantity;
        originalData.maxDailyQuantity = menuItem.maxDailyQuantity;
      }
      if (input.calories !== undefined) {
        proposedData.calories = input.calories;
        originalData.calories = menuItem.calories;
      }
      if (input.prepTime !== undefined) {
        proposedData.prepTime = input.prepTime;
        originalData.prepTime = menuItem.prepTime;
      }
      if (input.allergens !== undefined) {
        proposedData.allergens = input.allergens;
        originalData.allergens = menuItem.allergens;
      }
      if (input.dietaryTags !== undefined) {
        proposedData.dietaryTags = input.dietaryTags;
        originalData.dietaryTags = menuItem.dietaryTags;
      }
      if (input.itemOptions !== undefined) {
        proposedData.itemOptions = input.itemOptions;
        originalData.itemOptions = (menuItem.itemOptions || []).map((opt) => ({
          name: opt.name,
          isRequired: opt.isRequired,
          minSelect: opt.minSelect,
          maxSelect: opt.maxSelect,
          choices: (opt.choices || []).map((c) => ({ name: c.name, priceAdd: c.priceAdd })),
        }));
      }

      const existingReq = await prisma.modificationRequest.findFirst({
        where: {
          restaurantId: menuItem.restaurantId,
          relatedMenuItemId: itemId,
          type: 'MENU_UPDATE',
          status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        },
      });

      const modRequest = existingReq
        ? await prisma.modificationRequest.update({
            where: { id: existingReq.id },
            data: {
              data: proposedData as Prisma.InputJsonValue,
              originalData: originalData as Prisma.InputJsonValue,
              status: 'PENDING',
              adminNote: existingReq.status === 'CHANGES_REQUESTED' ? null : existingReq.adminNote,
            },
          })
        : await prisma.modificationRequest.create({
            data: {
              restaurantId: menuItem.restaurantId,
              relatedMenuItemId: itemId,
              type: 'MENU_UPDATE',
              data: proposedData as Prisma.InputJsonValue,
              originalData: originalData as Prisma.InputJsonValue,
              targetCity: menuItem.restaurant.city,
              status: 'PENDING',
            },
          });

      // If availability was also toggled alongside edits, apply availability immediately
      if (input.isAvailable !== undefined && input.isAvailable !== menuItem.isAvailable) {
        await prisma.menuItem.update({
          where: { id: itemId },
          data: { isAvailable: input.isAvailable },
        });
        try {
          revalidateTag('restaurant-menu', 'default');
          revalidateTag('restaurants', 'default');
        } catch {
          // Ignore outside Next.js cache context
        }
      }

      if (session.user.role === 'RESTAURANT_OWNER') {
        const menuChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
        if (input.name !== undefined && input.name !== menuItem.name) {
          menuChanges.push({ field: 'name', label: 'Item Name', from: menuItem.name, to: input.name });
        }
        if (input.price !== undefined && input.price !== menuItem.price) {
          menuChanges.push({ field: 'price', label: 'Price', from: menuItem.price, to: input.price });
        }
        if (input.category !== undefined && input.category !== menuItem.category) {
          menuChanges.push({ field: 'category', label: 'Category', from: menuItem.category, to: input.category });
        }
        if (input.description !== undefined && input.description !== menuItem.description) {
          menuChanges.push({ field: 'description', label: 'Description', from: menuItem.description, to: input.description });
        }
        if (input.prepTime !== undefined && input.prepTime !== menuItem.prepTime) {
          menuChanges.push({ field: 'prepTime', label: 'Prep Time (min)', from: menuItem.prepTime, to: input.prepTime });
        }
        if (input.calories !== undefined && input.calories !== menuItem.calories) {
          menuChanges.push({ field: 'calories', label: 'Calories', from: menuItem.calories, to: input.calories });
        }
        if (input.imageUrl !== undefined && input.imageUrl !== menuItem.imageUrl) {
          menuChanges.push({ field: 'imageUrl', label: 'Photo', from: menuItem.imageUrl ? 'Previous photo' : 'None', to: input.imageUrl ? 'Updated photo' : 'Removed' });
        }

        const diffText =
          menuChanges.length > 0
            ? menuChanges.map((c) => `${c.label}: ${String(c.from ?? '—')} → ${String(c.to ?? '—')}`).join('; ')
            : Object.keys(proposedData).join(', ');

        await recordPortalActivity({
          actorId: session.user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_MENU_ITEM_UPDATE_REQUESTED',
          summary: `Submitted menu edit request for "${menuItem.name}" (${diffText})`,
          restaurantId: menuItem.restaurantId,
          city: menuItem.restaurant.city,
          metadata: {
            menuItemId: itemId,
            modificationId: modRequest.id,
            fields: Object.keys(proposedData),
            changes: menuChanges,
          },
          ipAddress: getClientIP(request),
        });
      }

      return NextResponse.json({
        success: true,
        pendingApproval: true,
        modificationId: modRequest.id,
        message: 'Menu item edits submitted for Admin Approval',
        menuItem,
      });
    }

    // Instant operational update (availability/stock) OR editing a PENDING/REJECTED draft item
    const dataToUpdate: Prisma.MenuItemUpdateInput = {};
    if (input.name !== undefined) dataToUpdate.name = input.name;
    if (input.description !== undefined) dataToUpdate.description = input.description;
    if (input.price !== undefined) dataToUpdate.price = input.price;
    if (input.category !== undefined) dataToUpdate.category = input.category;
    if (input.imageUrl !== undefined) dataToUpdate.imageUrl = input.imageUrl === '' ? null : input.imageUrl;
    if (input.ingredients !== undefined) {
      dataToUpdate.ingredients = input.ingredients === '' ? null : input.ingredients;
    }
    if (input.nutritionInfo !== undefined) {
      dataToUpdate.nutritionInfo = input.nutritionInfo === '' ? null : input.nutritionInfo;
    }
    if (input.maxDailyQuantity !== undefined) dataToUpdate.maxDailyQuantity = input.maxDailyQuantity;
    if (input.calories !== undefined) dataToUpdate.calories = input.calories;
    if (input.prepTime !== undefined) dataToUpdate.prepTime = input.prepTime;
    if (input.allergens !== undefined) dataToUpdate.allergens = input.allergens;
    if (input.dietaryTags !== undefined) dataToUpdate.dietaryTags = input.dietaryTags;
    if (input.isAvailable !== undefined) dataToUpdate.isAvailable = input.isAvailable;

    const isResubmittingRejected = menuItem.approvalStatus === 'REJECTED' && hasApprovalGatedEdits;
    if (isResubmittingRejected) {
      dataToUpdate.approvalStatus = 'PENDING';
    }

    if (input.itemOptions !== undefined) {
      dataToUpdate.itemOptions = {
        deleteMany: {},
        create: input.itemOptions.map((opt) => ({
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
      };
    }

    const updatedItem = await prisma.menuItem.update({
      where: { id: itemId },
      data: dataToUpdate,
      include: { itemOptions: { include: { choices: true } } },
    });

    // Zero-limbo guarantee: editing a REJECTED or PENDING/CHANGES_REQUESTED item ensures an active PENDING ModificationRequest exists!
    let resubmittedModId: string | null = null;
    if (
      hasApprovalGatedEdits &&
      (menuItem.approvalStatus === 'REJECTED' || menuItem.approvalStatus === 'PENDING')
    ) {
      const snapshotData: Prisma.InputJsonValue = {
        name: updatedItem.name,
        description: updatedItem.description,
        price: updatedItem.price,
        category: updatedItem.category,
        imageUrl: updatedItem.imageUrl ?? null,
        ingredients: updatedItem.ingredients ?? null,
        nutritionInfo: updatedItem.nutritionInfo ?? null,
        calories: updatedItem.calories ?? null,
        prepTime: updatedItem.prepTime ?? null,
        allergens: updatedItem.allergens ?? [],
        dietaryTags: updatedItem.dietaryTags ?? [],
      };

      const existingOpenReq = await prisma.modificationRequest.findFirst({
        where: {
          restaurantId: menuItem.restaurantId,
          relatedMenuItemId: itemId,
          status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (existingOpenReq) {
        const updatedReq = await prisma.modificationRequest.update({
          where: { id: existingOpenReq.id },
          data: {
            data: snapshotData,
            status: 'PENDING',
            adminNote: existingOpenReq.status === 'CHANGES_REQUESTED' ? null : existingOpenReq.adminNote,
          },
        });
        resubmittedModId = updatedReq.id;
      } else {
        const createdReq = await prisma.modificationRequest.create({
          data: {
            restaurantId: menuItem.restaurantId,
            relatedMenuItemId: itemId,
            type: 'NEW_MENU_ITEM',
            data: snapshotData,
            targetCity: menuItem.restaurant.city,
            status: 'PENDING',
          },
        });
        resubmittedModId = createdReq.id;
      }
    }

    try {
      revalidateTag('restaurant-menu', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (session.user.role === 'RESTAURANT_OWNER') {
      const directMenuChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
      if (input.isAvailable !== undefined && input.isAvailable !== menuItem.isAvailable) {
        directMenuChanges.push({
          field: 'isAvailable',
          label: 'Stock Availability',
          from: menuItem.isAvailable ? 'In Stock' : 'Sold Out',
          to: input.isAvailable ? 'In Stock' : 'Sold Out',
        });
      }
      if (input.price !== undefined && input.price !== menuItem.price) {
        directMenuChanges.push({ field: 'price', label: 'Price', from: menuItem.price, to: input.price });
      }
      if (input.name !== undefined && input.name !== menuItem.name) {
        directMenuChanges.push({ field: 'name', label: 'Item Name', from: menuItem.name, to: input.name });
      }
      if (input.category !== undefined && input.category !== menuItem.category) {
        directMenuChanges.push({ field: 'category', label: 'Category', from: menuItem.category, to: input.category });
      }
      if (input.maxDailyQuantity !== undefined && input.maxDailyQuantity !== menuItem.maxDailyQuantity) {
        directMenuChanges.push({ field: 'maxDailyQuantity', label: 'Max Daily Qty', from: menuItem.maxDailyQuantity, to: input.maxDailyQuantity });
      }
      const diffSuffix =
        directMenuChanges.length > 0
          ? ` (${directMenuChanges.map((c) => `${c.label}: ${String(c.from ?? '—')} → ${String(c.to ?? '—')}`).join('; ')})`
          : '';

      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_MENU_ITEM_UPDATED',
        summary:
          input.isAvailable !== undefined && !hasApprovalGatedEdits
            ? `Marked "${updatedItem.name}" ${input.isAvailable ? 'available (in stock)' : 'unavailable (sold out)'}`
            : `Updated menu item "${updatedItem.name}"${diffSuffix}`,
        restaurantId: menuItem.restaurantId,
        city: menuItem.restaurant.city,
        metadata: {
          menuItemId: itemId,
          isAvailable: updatedItem.isAvailable,
          resubmittedModId,
          changes: directMenuChanges,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      menuItem: updatedItem,
      ...(resubmittedModId
        ? {
            pendingApproval: true,
            modificationId: resubmittedModId,
            message: isResubmittingRejected
              ? 'Rejected menu item revised and resubmitted for Admin Approval'
              : 'Menu item changes submitted for Admin Approval',
          }
        : {}),
    });
  } catch (error) {
    console.error('[RestaurantMenu PUT] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { itemId } = await params;

    const menuItem = await prisma.menuItem.findUnique({
      where: { id: itemId },
      include: { restaurant: { select: { ownerId: true, city: true } } },
    });

    if (!menuItem) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    if (session.user.role === 'ADMIN') {
      const adminGuard = await requireScopedOperationalAdminForCity(
        menuItem.restaurant.city,
        'delete restaurant menu items'
      );
      if (!adminGuard.ok) {
        return NextResponse.json({ error: adminGuard.error }, { status: adminGuard.status });
      }
    } else if (menuItem.restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Auto-close any open modification requests and cancel active rescue listings referencing this dish
    if (typeof prisma.modificationRequest?.updateMany === 'function') {
      await prisma.modificationRequest.updateMany({
        where: {
          relatedMenuItemId: itemId,
          status: { in: ['PENDING', 'CHANGES_REQUESTED'] },
        },
        data: {
          status: 'REJECTED',
          adminNote: 'Automatically closed because the menu item was deleted by the restaurant owner.',
        },
      });
    }

    if (typeof prisma.nightlyRescueItem?.updateMany === 'function') {
      await prisma.nightlyRescueItem.updateMany({
        where: {
          menuItemId: itemId,
          status: { in: ['ACTIVE', 'SCHEDULED'] },
        },
        data: { status: 'CANCELLED' },
      });
    }

    await prisma.menuItem.delete({
      where: { id: itemId },
    });

    try {
      revalidateTag('restaurant-menu', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_MENU_ITEM_DELETED',
        summary: `Deleted menu item "${menuItem.name}"`,
        restaurantId: menuItem.restaurantId,
        city: menuItem.restaurant.city,
        metadata: { menuItemId: itemId, name: menuItem.name },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[RestaurantMenu DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }
}
