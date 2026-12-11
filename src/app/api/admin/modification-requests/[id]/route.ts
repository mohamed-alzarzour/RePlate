import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { Allergen, DayOfWeek, DietaryTag, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, requireOperationalAdmin, canAdminAccessCity } from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

const modRequestActionSchema = z.object({
  action: z.enum(['CLAIM', 'UNCLAIM', 'APPROVE', 'REJECT', 'REQUEST_CHANGES', 'REVERT']),
  note: z.string().trim().max(1000).optional(),
  adminNote: z.string().trim().max(1000).optional(), // Backwards compat alias
});

const DAY_MAP: Record<string, DayOfWeek> = {
  Monday: 'MONDAY',
  Tuesday: 'TUESDAY',
  Wednesday: 'WEDNESDAY',
  Thursday: 'THURSDAY',
  Friday: 'FRIDAY',
  Saturday: 'SATURDAY',
  Sunday: 'SUNDAY',
  MONDAY: 'MONDAY',
  TUESDAY: 'TUESDAY',
  WEDNESDAY: 'WEDNESDAY',
  THURSDAY: 'THURSDAY',
  FRIDAY: 'FRIDAY',
  SATURDAY: 'SATURDAY',
  SUNDAY: 'SUNDAY',
};

/**
 * Extract ONLY whitelisted safe Restaurant columns from modification request JSON.
 * Properly flattens nested `address: { street, buildingNo, floor, suite, city, state, zipCode }`
 * so approving an INFO_UPDATE never crashes Prisma or permits mass assignment.
 */
function buildWhitelistedRestaurantUpdate(
  raw: Record<string, unknown>
): Prisma.RestaurantUpdateInput {
  const update: Prisma.RestaurantUpdateInput = {};

  if (typeof raw.name === 'string' && raw.name.trim()) update.name = raw.name.trim();
  if (typeof raw.description === 'string') update.description = raw.description.trim();
  if (typeof raw.phone === 'string') update.phone = raw.phone.trim();
  if (typeof raw.email === 'string') update.email = raw.email.trim();
  if (typeof raw.website === 'string') update.website = raw.website.trim();
  if (typeof raw.priceRange === 'string') update.priceRange = raw.priceRange;
  if (typeof raw.imageUrl === 'string' || raw.imageUrl === null) update.imageUrl = raw.imageUrl;
  if (typeof raw.coverImage === 'string' || raw.coverImage === null) update.coverImage = raw.coverImage;
  if (typeof raw.themeColor === 'string' || raw.themeColor === null) update.themeColor = raw.themeColor;
  if (typeof raw.capacity === 'number' && Number.isInteger(raw.capacity) && raw.capacity >= 0) {
    update.capacity = raw.capacity;
  }
  if (typeof raw.latitude === 'number' && raw.latitude >= -90 && raw.latitude <= 90) {
    update.latitude = raw.latitude;
  }
  if (typeof raw.longitude === 'number' && raw.longitude >= -180 && raw.longitude <= 180) {
    update.longitude = raw.longitude;
  }
  if (Array.isArray(raw.paymentMethods)) {
    update.paymentMethods = raw.paymentMethods.filter((v): v is string => typeof v === 'string');
  }
  if (Array.isArray(raw.amenities)) {
    update.amenities = raw.amenities.filter((v): v is string => typeof v === 'string');
  }
  if (Array.isArray(raw.enabledCategories)) {
    update.enabledCategories = raw.enabledCategories.filter((v): v is string => typeof v === 'string');
  }

  // Handle flattened OR nested address object safely
  if (typeof raw.address === 'string' && raw.address.trim()) {
    update.address = raw.address.trim();
  } else if (raw.address && typeof raw.address === 'object' && !Array.isArray(raw.address)) {
    const addr = raw.address as Record<string, unknown>;
    if (typeof addr.street === 'string' && addr.street.trim()) update.address = addr.street.trim();
    if (typeof addr.buildingNo === 'string') update.buildingNo = addr.buildingNo.trim();
    if (typeof addr.floor === 'string') update.floor = addr.floor.trim();
    if (typeof addr.suite === 'string') update.suite = addr.suite.trim();
    if (typeof addr.city === 'string' && addr.city.trim()) update.city = addr.city.trim();
    if (typeof addr.state === 'string') update.state = addr.state.trim();
    if (typeof addr.zipCode === 'string') update.zipCode = addr.zipCode.trim();
  }

  if (typeof raw.buildingNo === 'string') update.buildingNo = raw.buildingNo.trim();
  if (typeof raw.floor === 'string') update.floor = raw.floor.trim();
  if (typeof raw.suite === 'string') update.suite = raw.suite.trim();
  if (typeof raw.city === 'string' && raw.city.trim()) update.city = raw.city.trim();
  if (typeof raw.state === 'string') update.state = raw.state.trim();
  if (typeof raw.zipCode === 'string') update.zipCode = raw.zipCode.trim();

  return update;
}

function buildWhitelistedMenuUpdate(raw: Record<string, unknown>): Prisma.MenuItemUpdateInput {
  const update: Prisma.MenuItemUpdateInput = {
    approvalStatus: 'APPROVED',
    isVisible: true,
  };
  if (typeof raw.name === 'string' && raw.name.trim()) update.name = raw.name.trim();
  if (typeof raw.description === 'string') update.description = raw.description.trim();
  if (typeof raw.price === 'number' && raw.price > 0) update.price = raw.price;
  if (typeof raw.category === 'string' && raw.category.trim()) update.category = raw.category.trim();
  if (typeof raw.imageUrl === 'string' || raw.imageUrl === null) update.imageUrl = raw.imageUrl;
  if (typeof raw.isAvailable === 'boolean') update.isAvailable = raw.isAvailable;
  if (typeof raw.ingredients === 'string' || raw.ingredients === null) update.ingredients = raw.ingredients;
  if (typeof raw.nutritionInfo === 'string' || raw.nutritionInfo === null) {
    update.nutritionInfo = raw.nutritionInfo;
  }
  if (typeof raw.maxDailyQuantity === 'number' || raw.maxDailyQuantity === null) {
    update.maxDailyQuantity = raw.maxDailyQuantity;
  }
  if (typeof raw.calories === 'number' || raw.calories === null) update.calories = raw.calories;
  if (typeof raw.prepTime === 'number' || raw.prepTime === null) update.prepTime = raw.prepTime;

  const validAllergens = new Set<string>(Object.values(Allergen));
  if (Array.isArray(raw.allergens)) {
    update.allergens = raw.allergens.filter(
      (a): a is Allergen => typeof a === 'string' && validAllergens.has(a)
    );
  }
  const validDietary = new Set<string>(Object.values(DietaryTag));
  if (Array.isArray(raw.dietaryTags)) {
    update.dietaryTags = raw.dietaryTags.filter(
      (d): d is DietaryTag => typeof d === 'string' && validDietary.has(d)
    );
  }

  if (Array.isArray(raw.itemOptions)) {
    const cleanGroups = raw.itemOptions
      .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === 'object'))
      .map((g) => {
        const rawChoices = Array.isArray(g.choices) ? g.choices : [];
        const choices = rawChoices
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            name: String(c.name || '').trim(),
            priceAdd: Math.max(0, Number(c.priceAdd) || 0),
          }))
          .filter((c) => c.name.length > 0);
        return {
          name: String(g.name || '').trim(),
          isRequired: Boolean(g.isRequired),
          minSelect: Number.isInteger(g.minSelect) ? Number(g.minSelect) : Boolean(g.isRequired) ? 1 : 0,
          maxSelect: Math.max(1, Number.isInteger(g.maxSelect) ? Number(g.maxSelect) : 1),
          choices,
        };
      })
      .filter((g) => g.name.length > 0 && g.choices.length > 0);

    update.itemOptions = {
      deleteMany: {},
      create: cleanGroups.map((g) => ({
        name: g.name,
        isRequired: g.isRequired,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        choices: { create: g.choices },
      })),
    };
  }

  return update;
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

    const body = await request.json();
    const parsed = modRequestActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid action payload' },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const note = parsed.data.note ?? parsed.data.adminNote;
    const { id: requestId } = await params;

    // Global Super Admin is allowed ONLY the deadlock-breaking UNCLAIM override; routine actions stay 403
    if (action !== 'UNCLAIM') {
      const opGuard = requireOperationalAdmin(ctx);
      if (!opGuard.ok) {
        return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
      }
    }

    const modRequest = await prisma.modificationRequest.findUnique({
      where: { id: requestId },
      include: {
        restaurant: { select: { id: true, name: true, ownerId: true, city: true } },
      },
    });

    if (!modRequest) {
      return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    }

    if (!ctx.isGlobal && !canAdminAccessCity(ctx, modRequest.targetCity || modRequest.restaurant.city)) {
      return NextResponse.json(
        { error: 'Modification request is outside your jurisdiction' },
        { status: 403 }
      );
    }

    const clientIp = getClientIP(request);

    // REVERT: Undo a previously APPROVED modification back to originalData (City or Regional Admin in scope)
    if (action === 'REVERT') {
      if (modRequest.status !== 'APPROVED') {
        return NextResponse.json(
          { error: 'Only previously APPROVED modification requests can be reverted' },
          { status: 400 }
        );
      }
      if (!note || note.length < 3) {
        return NextResponse.json(
          { error: 'Please provide a reason explaining why this approved change is being reverted' },
          { status: 400 }
        );
      }

      const origData =
        modRequest.originalData &&
        typeof modRequest.originalData === 'object' &&
        !Array.isArray(modRequest.originalData)
          ? (modRequest.originalData as Record<string, unknown>)
          : {};
      const proposedData =
        modRequest.data && typeof modRequest.data === 'object' && !Array.isArray(modRequest.data)
          ? (modRequest.data as Record<string, unknown>)
          : {};

      const now = new Date();
      const targetDashboardUrl =
        modRequest.type === 'INFO_UPDATE'
          ? '/restaurant/dashboard?tab=settings'
          : '/restaurant/dashboard?tab=menu';

      await prisma.$transaction(async (tx) => {
        if (modRequest.type === 'INFO_UPDATE') {
          const restaurantRestore = buildWhitelistedRestaurantUpdate(origData);
          if (Object.keys(restaurantRestore).length > 0) {
            await tx.restaurant.update({
              where: { id: modRequest.restaurantId },
              data: restaurantRestore,
            });
          }

          const origHours = origData.operatingHours;
          if (Array.isArray(origHours)) {
            for (const entry of origHours) {
              if (!entry || typeof entry !== 'object') continue;
              const h = entry as Record<string, unknown>;
              const dayKey = String(h.dayOfWeek ?? h.day ?? '');
              const dayOfWeek = DAY_MAP[dayKey];
              if (!dayOfWeek) continue;

              const openTime = typeof h.openTime === 'string' ? h.openTime : '09:00';
              const closeTime = typeof h.closeTime === 'string' ? h.closeTime : '22:00';
              const isClosed = Boolean(h.isClosed);
              const rescueStartTime =
                typeof h.rescueStartTime === 'string' ? h.rescueStartTime : undefined;
              const rescueEndTime =
                typeof h.rescueEndTime === 'string' ? h.rescueEndTime : undefined;

              await tx.operatingHours.upsert({
                where: {
                  restaurantId_dayOfWeek: {
                    restaurantId: modRequest.restaurantId,
                    dayOfWeek,
                  },
                },
                update: {
                  openTime,
                  closeTime,
                  isClosed,
                  ...(rescueStartTime !== undefined && { rescueStartTime }),
                  ...(rescueEndTime !== undefined && { rescueEndTime }),
                },
                create: {
                  restaurantId: modRequest.restaurantId,
                  dayOfWeek,
                  openTime,
                  closeTime,
                  isClosed,
                  rescueStartTime: rescueStartTime ?? '21:00',
                  rescueEndTime: rescueEndTime ?? '02:00',
                },
              });
            }
          }
        } else if (modRequest.type === 'NEW_MENU_ITEM' && modRequest.relatedMenuItemId) {
          await tx.menuItem.update({
            where: { id: modRequest.relatedMenuItemId },
            data: { approvalStatus: 'REJECTED', isVisible: false },
          });
        } else if (modRequest.type === 'MENU_UPDATE' && modRequest.relatedMenuItemId) {
          const menuRestore = buildWhitelistedMenuUpdate(origData);
          await tx.menuItem.update({
            where: { id: modRequest.relatedMenuItemId },
            data: menuRestore,
          });
        }

        await tx.modificationRequest.update({
          where: { id: requestId },
          data: {
            status: 'REVERTED',
            revertedAt: now,
            revertedByAdminId: ctx.adminId,
            revertReason: note,
            adminNote: note,
          },
        });

        await tx.notification.create({
          data: {
            userId: modRequest.restaurant.ownerId,
            type: 'SYSTEM',
            title: 'Approved Change Reverted',
            message: `A previously approved ${modRequest.type.replace(/_/g, ' ').toLowerCase()} for ${modRequest.restaurant.name} was reverted back to its previous state: ${note}`,
            region: modRequest.restaurant.city,
            data: { requestId, url: targetDashboardUrl },
          },
        });
      });

      const revertedChanges = Object.keys(proposedData)
        .filter((k) => k !== 'operatingHours')
        .slice(0, 12)
        .map((field) => ({
          field,
          label: field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
          from: proposedData[field] ?? null,
          to: origData[field] ?? null,
        }));

      await createAuditLog({
        action: 'MOD_REQUEST_REVERTED',
        adminId: ctx.adminId,
        adminScopeRegion: modRequest.restaurant.city,
        targetId: requestId,
        targetType: 'MOD_REQUEST',
        details: buildRichAuditDetails({
          summary: `Reverted approved ${modRequest.type.replace(/_/g, ' ').toLowerCase()} for "${modRequest.restaurant.name}" (${modRequest.restaurant.city}) back to previous state`,
          entityName: modRequest.restaurant.name,
          city: modRequest.restaurant.city,
          reason: note,
          changes: revertedChanges,
          metadata: { type: modRequest.type, restaurantId: modRequest.restaurantId },
        }),
        ipAddress: clientIp,
      });

      try {
        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');
        revalidateTag('restaurant-menu', 'default');
      } catch {
        // Ignore outside Next.js cache context
      }

      return NextResponse.json({ success: true, status: 'REVERTED' });
    }

    if (
      modRequest.status === 'APPROVED' ||
      modRequest.status === 'REJECTED' ||
      modRequest.status === 'REVERTED'
    ) {
      return NextResponse.json({ error: 'Request already processed' }, { status: 400 });
    }

    if (action === 'UNCLAIM') {
      if (
        !ctx.isGlobal &&
        ctx.adminTier !== 'REGION' &&
        modRequest.assignedAdminId !== ctx.adminId
      ) {
        return NextResponse.json(
          { error: 'Only the claiming admin, Regional Admin, or Global Super Admin can unclaim this request' },
          { status: 403 }
        );
      }

      await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { assignedAdminId: null },
      });

      await createAuditLog({
        action: 'ADMIN_UPDATED',
        adminId: ctx.adminId,
        adminScopeRegion: modRequest.targetCity || modRequest.restaurant.city,
        targetId: requestId,
        targetType: 'MOD_REQUEST',
        details: buildRichAuditDetails({
          summary: `Unclaimed ${modRequest.type.replace(/_/g, ' ').toLowerCase()} request for "${modRequest.restaurant.name}" (${modRequest.restaurant.city}) back to open queue`,
          entityName: modRequest.restaurant.name,
          city: modRequest.restaurant.city,
          reason: note || 'Released stuck claim for reassignment',
          changes: [
            { field: 'assignedAdminId', label: 'Assigned Admin', from: modRequest.assignedAdminId, to: null },
          ],
          metadata: { type: modRequest.type, restaurantId: modRequest.restaurantId },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, status: 'UNCLAIMED' });
    }

    // Prevent hijacking requests already claimed by a different admin (Regional Admins CAN reclaim subordinate requests)
    if (
      modRequest.assignedAdminId &&
      modRequest.assignedAdminId !== ctx.adminId &&
      !ctx.isGlobal &&
      ctx.adminTier !== 'REGION'
    ) {
      return NextResponse.json(
        { error: 'This request is currently claimed by another administrator' },
        { status: 409 }
      );
    }

    const targetDashboardUrl =
      modRequest.type === 'INFO_UPDATE'
        ? '/restaurant/dashboard?tab=settings'
        : '/restaurant/dashboard?tab=menu';

    if (action === 'CLAIM') {
      await prisma.modificationRequest.update({
        where: { id: requestId },
        data: { assignedAdminId: ctx.adminId },
      });
      return NextResponse.json({ success: true, status: 'CLAIMED' });
    }

    if (action === 'REJECT') {
      if (!note) {
        return NextResponse.json({ error: 'Reason is required for rejection' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        await tx.modificationRequest.update({
          where: { id: requestId },
          data: { status: 'REJECTED', adminNote: note, assignedAdminId: ctx.adminId },
        });

        if (modRequest.type === 'NEW_MENU_ITEM' && modRequest.relatedMenuItemId) {
          await tx.menuItem.update({
            where: { id: modRequest.relatedMenuItemId },
            data: { approvalStatus: 'REJECTED', isVisible: false },
          });
        }

        await tx.notification.create({
          data: {
            userId: modRequest.restaurant.ownerId,
            type: 'SYSTEM',
            title: 'Modification Request Rejected',
            message: `Your ${modRequest.type.replace(/_/g, ' ').toLowerCase()} request for ${modRequest.restaurant.name} was rejected: ${note}`,
            region: modRequest.restaurant.city,
            data: { requestId, url: targetDashboardUrl },
          },
        });
      });

      await createAuditLog({
        action: 'MOD_REQUEST_REJECTED',
        adminId: ctx.adminId,
        targetId: requestId,
        targetType: 'MOD_REQUEST',
        details: buildRichAuditDetails({
          summary: `Rejected ${modRequest.type.replace(/_/g, ' ').toLowerCase()} request for "${modRequest.restaurant.name}" (${modRequest.restaurant.city})`,
          entityName: modRequest.restaurant.name,
          city: modRequest.restaurant.city,
          reason: note,
          metadata: { type: modRequest.type, restaurantId: modRequest.restaurantId },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, status: 'REJECTED' });
    }

    if (action === 'REQUEST_CHANGES') {
      if (!note) {
        return NextResponse.json({ error: 'Feedback is required to request changes' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        await tx.modificationRequest.update({
          where: { id: requestId },
          data: { status: 'CHANGES_REQUESTED', adminNote: note, assignedAdminId: ctx.adminId },
        });

        await tx.notification.create({
          data: {
            userId: modRequest.restaurant.ownerId,
            type: 'SYSTEM',
            title: 'Changes Requested on Submission',
            message: `Admin requested changes for ${modRequest.restaurant.name}: ${note}`,
            region: modRequest.restaurant.city,
            data: { requestId, url: targetDashboardUrl },
          },
        });
      });

      await createAuditLog({
        action: 'MOD_REQUEST_CHANGES_REQUESTED',
        adminId: ctx.adminId,
        targetId: requestId,
        targetType: 'MOD_REQUEST',
        details: buildRichAuditDetails({
          summary: `Requested revisions on ${modRequest.type.replace(/_/g, ' ').toLowerCase()} for "${modRequest.restaurant.name}" (${modRequest.restaurant.city})`,
          entityName: modRequest.restaurant.name,
          city: modRequest.restaurant.city,
          reason: note,
          metadata: { type: modRequest.type, restaurantId: modRequest.restaurantId },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, status: 'CHANGES_REQUESTED' });
    }

    // APPROVE — all updates run inside a single atomic transaction
    const rawData =
      modRequest.data && typeof modRequest.data === 'object' && !Array.isArray(modRequest.data)
        ? (modRequest.data as Record<string, unknown>)
        : {};

    await prisma.$transaction(async (tx) => {
      if (modRequest.type === 'INFO_UPDATE') {
        const restaurantUpdate = buildWhitelistedRestaurantUpdate(rawData);
        if (Object.keys(restaurantUpdate).length > 0) {
          await tx.restaurant.update({
            where: { id: modRequest.restaurantId },
            data: restaurantUpdate,
          });
        }

        const hours = rawData.operatingHours;
        if (Array.isArray(hours)) {
          for (const entry of hours) {
            if (!entry || typeof entry !== 'object') continue;
            const h = entry as Record<string, unknown>;
            const dayKey = String(h.dayOfWeek ?? h.day ?? '');
            const dayOfWeek = DAY_MAP[dayKey];
            if (!dayOfWeek) continue;

            const openTime = typeof h.openTime === 'string' ? h.openTime : '09:00';
            const closeTime = typeof h.closeTime === 'string' ? h.closeTime : '22:00';
            const isClosed = Boolean(h.isClosed);
            const rescueStartTime =
              typeof h.rescueStartTime === 'string' ? h.rescueStartTime : undefined;
            const rescueEndTime =
              typeof h.rescueEndTime === 'string' ? h.rescueEndTime : undefined;

            await tx.operatingHours.upsert({
              where: {
                restaurantId_dayOfWeek: {
                  restaurantId: modRequest.restaurantId,
                  dayOfWeek,
                },
              },
              update: {
                openTime,
                closeTime,
                isClosed,
                ...(rescueStartTime !== undefined && { rescueStartTime }),
                ...(rescueEndTime !== undefined && { rescueEndTime }),
              },
              create: {
                restaurantId: modRequest.restaurantId,
                dayOfWeek,
                openTime,
                closeTime,
                isClosed,
                rescueStartTime: rescueStartTime ?? '21:00',
                rescueEndTime: rescueEndTime ?? '02:00',
              },
            });
          }
        }
      } else if (modRequest.type === 'NEW_MENU_ITEM' && modRequest.relatedMenuItemId) {
        await tx.menuItem.update({
          where: { id: modRequest.relatedMenuItemId },
          data: { approvalStatus: 'APPROVED', isVisible: true },
        });
      } else if (modRequest.type === 'MENU_UPDATE' && modRequest.relatedMenuItemId) {
        await tx.menuItem.update({
          where: { id: modRequest.relatedMenuItemId },
          data: buildWhitelistedMenuUpdate(rawData),
        });
      }

      await tx.modificationRequest.update({
        where: { id: requestId },
        data: {
          status: 'APPROVED',
          adminNote: note || undefined,
          assignedAdminId: ctx.adminId,
        },
      });

      await tx.notification.create({
        data: {
          userId: modRequest.restaurant.ownerId,
          type: 'SYSTEM',
          title: 'Changes Approved!',
          message: `Your ${modRequest.type.replace(/_/g, ' ').toLowerCase()} for ${modRequest.restaurant.name} has been approved and is now live.`,
          region: modRequest.restaurant.city,
          data: { requestId, url: targetDashboardUrl },
        },
      });
    });

    const origData =
      modRequest.originalData &&
      typeof modRequest.originalData === 'object' &&
      !Array.isArray(modRequest.originalData)
        ? (modRequest.originalData as Record<string, unknown>)
        : {};
    const modChanges = Object.keys(rawData)
      .filter((k) => k !== 'operatingHours')
      .slice(0, 12)
      .map((field) => ({
        field,
        label: field.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        from: origData[field] ?? null,
        to: rawData[field] ?? null,
      }));

    await createAuditLog({
      action: 'MOD_REQUEST_APPROVED',
      adminId: ctx.adminId,
      targetId: requestId,
      targetType: 'MOD_REQUEST',
      details: buildRichAuditDetails({
        summary: `Approved ${modRequest.type.replace(/_/g, ' ').toLowerCase()} for "${modRequest.restaurant.name}" (${modRequest.restaurant.city}) — published changes live`,
        entityName: modRequest.restaurant.name,
        city: modRequest.restaurant.city,
        reason: note || null,
        changes: modChanges,
        metadata: { type: modRequest.type, restaurantId: modRequest.restaurantId },
      }),
      ipAddress: clientIp,
    });

    try {
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      revalidateTag('restaurant-menu', 'default');
    } catch {
      // Ignore outside Next.js cache context
    }

    return NextResponse.json({ success: true, status: 'APPROVED' });
  } catch (error) {
    console.error('[ModRequests PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
