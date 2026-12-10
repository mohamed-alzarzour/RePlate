// API Route: POST / PATCH / DELETE /api/admin/restaurants/[id]/menu
// Strictly Tier-2 Regional Admin direct menu management without waiting for partner requests.
import { NextRequest, NextResponse } from 'next/server';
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

const safeImageUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .refine(
    (v) => !v || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
    'Image URL must be valid'
  )
  .transform((v) => (v && v.length > 0 ? v : null));

const createMenuItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(1000),
  price: z.coerce.number().positive('Price must be greater than 0').max(50000),
  category: z.string().trim().min(2).max(80).default('Main Course'),
  imageUrl: safeImageUrl,
  isAvailable: z.boolean().default(true),
  reason: z.string().trim().max(400).optional(),
});

const patchMenuItemSchema = z.object({
  menuItemId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(2).max(1000).optional(),
  price: z.coerce.number().positive().max(50000).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  imageUrl: safeImageUrl,
  isAvailable: z.boolean().optional(),
  isVisible: z.boolean().optional(),
  reason: z.string().trim().max(400).optional(),
});

async function authorizeRegionalRestaurant(restaurantId: string) {
  const authRes = await requireAdmin();
  if (!authRes.ok) {
    return { ok: false as const, status: authRes.status, error: authRes.error };
  }
  const regionalGuard = requireRegionalAdmin(authRes.ctx);
  if (!regionalGuard.ok) {
    return { ok: false as const, status: regionalGuard.status, error: regionalGuard.error };
  }
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { id: true, name: true, city: true, ownerId: true },
  });
  if (!restaurant) {
    return { ok: false as const, status: 404 as const, error: 'Restaurant not found' };
  }
  if (!canAdminAccessCity(authRes.ctx, restaurant.city, 'region')) {
    return {
      ok: false as const,
      status: 403 as const,
      error: 'Restaurant is outside your regional scope',
    };
  }
  return { ok: true as const, ctx: authRes.ctx, restaurant };
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: restaurantId } = await params;
    const auth = await authorizeRegionalRestaurant(restaurantId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = createMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu item payload' },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const item = await prisma.menuItem.create({
      data: {
        restaurantId,
        name: d.name,
        description: d.description,
        price: d.price,
        category: d.category,
        imageUrl: d.imageUrl,
        isAvailable: d.isAvailable,
        isVisible: true,
        approvalStatus: 'APPROVED',
      },
    });

    await prisma.notification.create({
      data: {
        userId: auth.restaurant.ownerId,
        type: 'SYSTEM',
        title: 'Menu Item Added by Regional Admin',
        message: `Regional Admin added "${item.name}" (₺${item.price.toFixed(2)}) directly to ${auth.restaurant.name}.`,
        region: auth.restaurant.city,
        data: { restaurantId, menuItemId: item.id, url: '/restaurant/dashboard?tab=menu' },
      },
    });

    await createAuditLog({
      action: 'MENU_ITEM_CREATED_BY_ADMIN',
      adminId: auth.ctx.adminId,
      targetId: item.id,
      targetType: 'MENU_ITEM',
      details: buildRichAuditDetails({
        summary: `Directly added menu item "${item.name}" (₺${item.price.toFixed(2)}) to "${auth.restaurant.name}" (${auth.restaurant.city})`,
        entityName: item.name,
        city: auth.restaurant.city,
        reason: d.reason || null,
        metadata: { restaurantName: auth.restaurant.name, category: item.category, price: item.price },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('restaurant-menu', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, item }, { status: 201 });
  } catch (error) {
    console.error('[AdminRestaurantMenu POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create menu item' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: restaurantId } = await params;
    const auth = await authorizeRegionalRestaurant(restaurantId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const parsed = patchMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid menu item update' },
        { status: 400 }
      );
    }

    const { menuItemId, reason, ...fields } = parsed.data;
    const existing = await prisma.menuItem.findFirst({
      where: { id: menuItemId, restaurantId },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Menu item not found on this restaurant' }, { status: 404 });
    }

    const afterMap: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v !== undefined) afterMap[k] = v;
    }

    const changes = computeFieldChanges(
      existing as unknown as Record<string, unknown>,
      afterMap,
      {
        name: 'Dish Name',
        description: 'Description',
        price: 'Price (₺)',
        category: 'Category',
        imageUrl: 'Photo',
        isAvailable: 'Available',
        isVisible: 'Visible on Storefront',
      }
    );

    const updated = await prisma.menuItem.update({
      where: { id: menuItemId },
      data: afterMap,
    });

    await createAuditLog({
      action: 'MENU_ITEM_EDITED_BY_ADMIN',
      adminId: auth.ctx.adminId,
      targetId: menuItemId,
      targetType: 'MENU_ITEM',
      details: buildRichAuditDetails({
        summary: `Directly edited menu item "${updated.name}" at "${auth.restaurant.name}" (${changes.length} field${changes.length === 1 ? '' : 's'} changed)`,
        entityName: updated.name,
        city: auth.restaurant.city,
        reason: reason || null,
        changes,
        metadata: { restaurantName: auth.restaurant.name },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('restaurant-menu', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, item: updated });
  } catch (error) {
    console.error('[AdminRestaurantMenu PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: restaurantId } = await params;
    const auth = await authorizeRegionalRestaurant(restaurantId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const menuItemId = request.nextUrl.searchParams.get('menuItemId');
    const reason = request.nextUrl.searchParams.get('reason')?.trim() || null;
    if (!menuItemId) {
      return NextResponse.json({ error: 'menuItemId query parameter is required' }, { status: 400 });
    }

    const existing = await prisma.menuItem.findFirst({
      where: { id: menuItemId, restaurantId },
      select: { id: true, name: true, price: true, category: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Menu item not found on this restaurant' }, { status: 404 });
    }

    await prisma.menuItem.delete({ where: { id: menuItemId } });

    await createAuditLog({
      action: 'MENU_ITEM_REMOVED',
      adminId: auth.ctx.adminId,
      targetId: menuItemId,
      targetType: 'MENU_ITEM',
      details: buildRichAuditDetails({
        summary: `Removed menu item "${existing.name}" (₺${existing.price.toFixed(2)}) from "${auth.restaurant.name}" (${auth.restaurant.city})`,
        entityName: existing.name,
        city: auth.restaurant.city,
        reason,
        metadata: { restaurantName: auth.restaurant.name, category: existing.category },
      }),
      ipAddress: getClientIP(request),
    });

    try {
      revalidateTag('restaurant-menu', 'default');
      revalidateTag('restaurants', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[AdminRestaurantMenu DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }
}
