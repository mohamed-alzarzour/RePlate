// API Route: GET / PATCH / DELETE /api/user/profile
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { generateSecureToken, hashToken, normalizeEmail } from '@/lib/security';
import { sendWelcomeEmail } from '@/lib/email';
import { computeRescueImpact } from '@/lib/rescue-utils';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

function calculateAge(birthDate: Date | null | string): number | null {
  if (!birthDate) return null;
  const today = new Date();
  const birth = new Date(birthDate);
  if (Number.isNaN(birth.getTime())) return null;
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        pendingEmail: true,
        phone: true,
        avatar: true,
        birthDate: true,
        role: true,
        emailVerified: true,
        phoneVerified: true,
        notificationPreferences: true,
        createdAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const [totalOrders, rescueOrders, savings, favoritesCount, addressesCount, rescueClaims] =
      await Promise.all([
        prisma.order.count({
          where: { customerId: session.user.id, status: 'DELIVERED' },
        }),
        prisma.order.count({
          where: { customerId: session.user.id, status: 'DELIVERED', isRescueOrder: true },
        }),
        prisma.order.aggregate({
          where: { customerId: session.user.id, status: 'DELIVERED' },
          _sum: { discount: true },
        }),
        prisma.favorite.count({ where: { userId: session.user.id } }),
        prisma.address.count({ where: { userId: session.user.id, isActive: true } }),
        prisma.nightlyRescueClaim.findMany({
          where: { userId: session.user.id, status: { in: ['CONFIRMED', 'PICKED_UP'] } },
          select: {
            quantity: true,
            rescueItem: {
              select: {
                originalPrice: true,
                rescuePrice: true,
                estimatedWasteSaved: true,
                estimatedCO2Saved: true,
              },
            },
          },
        }),
      ]);

    const rescueImpact = computeRescueImpact(
      rescueClaims.map((c) => ({
        quantity: c.quantity,
        originalPrice: c.rescueItem.originalPrice,
        rescuePrice: c.rescueItem.rescuePrice,
        estimatedWasteSaved: c.rescueItem.estimatedWasteSaved,
        estimatedCO2Saved: c.rescueItem.estimatedCO2Saved,
      }))
    );

    return NextResponse.json({
      user: {
        ...user,
        image: user.avatar,
        age: calculateAge(user.birthDate),
        stats: {
          totalOrders,
          favorites: favoritesCount,
          addresses: addressesCount,
          rescueOrders: Math.max(rescueOrders, rescueImpact.mealsRescued),
          savedAmount:
            Math.round(((savings._sum.discount || 0) + rescueImpact.trySaved) * 100) / 100,
          mealsRescued: rescueImpact.mealsRescued,
          kgFoodSaved: rescueImpact.kgFoodSaved,
          kgCo2Saved: rescueImpact.kgCo2Saved,
        },
      },
    });
  } catch (error) {
    console.error('[Profile GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}

const safeImageUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (val === '') return true;
      if (val.startsWith('/') && !val.startsWith('//')) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'Image must be a valid https://, http://, or /path URL' }
  );

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email address'),
  phone: z.string().trim().max(30).optional().nullable().or(z.literal('')),
  birthDate: z.string().optional().nullable().or(z.literal('')),
  image: safeImageUrlSchema.optional().nullable(),
  avatar: safeImageUrlSchema.optional().nullable(),
  notificationPreferences: z
    .object({
      orderUpdates: z.boolean().optional(),
      rescueDeals: z.boolean().optional(),
      promotions: z.boolean().optional(),
      newsletter: z.boolean().optional(),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid profile data' },
        { status: 400 }
      );
    }

    const { name, phone, birthDate, image, avatar, notificationPreferences } = parsed.data;
    const email = normalizeEmail(parsed.data.email);

    let parsedBirthDate: Date | null | undefined = undefined;
    if (birthDate !== undefined) {
      if (!birthDate) {
        parsedBirthDate = null;
      } else {
        const d = new Date(birthDate);
        if (Number.isNaN(d.getTime()) || d > new Date()) {
          return NextResponse.json({ error: 'Invalid birth date' }, { status: 400 });
        }
        parsedBirthDate = d;
      }
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, name: true, phone: true, avatar: true, role: true },
    });
    if (!currentUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const emailChanged = currentUser.email !== email;
    let rawPendingToken: string | null = null;
    let pendingEmailData:
      | { pendingEmail: string; pendingEmailToken: string; pendingEmailExpires: Date }
      | undefined;

    if (emailChanged) {
      const existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });
      if (existing && existing.id !== session.user.id) {
        return NextResponse.json(
          { error: 'This email address is already in use by another account.' },
          { status: 409 }
        );
      }

      rawPendingToken = generateSecureToken(32);
      pendingEmailData = {
        pendingEmail: email,
        pendingEmailToken: hashToken(rawPendingToken),
        pendingEmailExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
      };
    }

    const avatarUrl =
      avatar !== undefined ? avatar || null : image !== undefined ? image || null : undefined;

    const normalizedIncomingPhone = phone ? phone.trim().replace(/[\s\-()]/g, '') : null;
    const normalizedCurrentPhone = currentUser.phone
      ? currentUser.phone.trim().replace(/[\s\-()]/g, '')
      : null;
    const phoneChanged = normalizedIncomingPhone !== normalizedCurrentPhone;

    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name,
        phone: phone ? phone : null,
        ...(phoneChanged && { phoneVerified: false }),
        ...(parsedBirthDate !== undefined && { birthDate: parsedBirthDate }),
        ...(avatarUrl !== undefined && { avatar: avatarUrl }),
        ...(pendingEmailData ? pendingEmailData : {}),
        ...(notificationPreferences !== undefined && {
          notificationPreferences: notificationPreferences as Prisma.InputJsonValue,
        }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        pendingEmail: true,
        phone: true,
        avatar: true,
        birthDate: true,
        role: true,
        emailVerified: true,
        phoneVerified: true,
        notificationPreferences: true,
      },
    });

    if (emailChanged && rawPendingToken) {
      await sendWelcomeEmail(email, name, rawPendingToken).catch((err) => {
        console.error(
          '[Profile PATCH] Failed to send pending email verification:',
          err instanceof Error ? err.message : 'Unknown'
        );
      });
    }

    // Record partner/courier account profile updates in admin-only forensic trail
    if (updatedUser.role === 'RESTAURANT_OWNER' || updatedUser.role === 'COURIER') {
      const profileChanges: Array<{ field: string; label: string; from: unknown; to: unknown }> = [];
      if (currentUser.name !== name) {
        profileChanges.push({ field: 'name', label: 'Name', from: currentUser.name, to: name });
      }
      if ((currentUser.phone || null) !== (phone || null)) {
        profileChanges.push({ field: 'phone', label: 'Phone', from: currentUser.phone || '—', to: phone || '—' });
      }
      if (emailChanged) {
        profileChanges.push({ field: 'email', label: 'Pending Email', from: currentUser.email, to: email });
      }
      if (avatarUrl !== undefined && avatarUrl !== currentUser.avatar) {
        profileChanges.push({
          field: 'avatar',
          label: 'Profile Photo',
          from: currentUser.avatar ? 'Previous photo' : 'None',
          to: avatarUrl ? 'Updated photo' : 'Removed',
        });
      }
      if (profileChanges.length > 0 || notificationPreferences !== undefined) {
        const diffText =
          profileChanges.length > 0
            ? profileChanges.map((c) => `${c.label}: ${String(c.from)} → ${String(c.to)}`).join('; ')
            : 'notification preferences';
        if (updatedUser.role === 'RESTAURANT_OWNER') {
          const ownedRestaurants =
            typeof prisma.restaurant?.findMany === 'function'
              ? await prisma.restaurant.findMany({
                  where: { ownerId: session.user.id },
                  select: { id: true, city: true },
                  take: 10,
                })
              : [];
          const list = Array.isArray(ownedRestaurants) && ownedRestaurants.length > 0
            ? ownedRestaurants
            : [{ id: null as string | null, city: null as string | null }];
          for (const rest of list) {
            await recordPortalActivity({
              actorId: session.user.id,
              actorRole: 'RESTAURANT_OWNER',
              action: 'PARTNER_PROFILE_UPDATED',
              summary: `Updated owner account profile (${diffText})`,
              restaurantId: rest.id,
              city: rest.city,
              metadata: { changes: profileChanges },
              ipAddress: getClientIP(req),
            });
          }
        } else {
          const cProf =
            typeof prisma.courierProfile?.findUnique === 'function'
              ? await prisma.courierProfile.findUnique({
                  where: { userId: session.user.id },
                  select: { city: true },
                })
              : null;
          await recordPortalActivity({
            actorId: session.user.id,
            actorRole: 'COURIER',
            action: 'COURIER_PROFILE_UPDATED',
            summary: `Updated courier account profile (${diffText})`,
            city: cProf?.city ?? null,
            metadata: { changes: profileChanges },
            ipAddress: getClientIP(req),
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      pendingEmailChange: emailChanged,
      message: emailChanged
        ? `Profile saved. We sent a verification link to ${email} — your current email stays active until you confirm.`
        : 'Profile updated successfully.',
      user: {
        ...updatedUser,
        image: updatedUser.avatar,
        age: calculateAge(updatedUser.birthDate),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return NextResponse.json(
          { error: 'User account not found. Please sign in again.' },
          { status: 404 }
        );
      }
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: 'This email address is already in use by another account.' },
          { status: 409 }
        );
      }
    }
    console.error('[Profile PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}

/**
 * Soft-deactivate & anonymize account so historical orders/receipts remain intact
 * without violating foreign key constraints, and immediately revoke all active JWTs.
 */
export async function DELETE() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const inTransitDeliveries = await prisma.order.count({
      where: {
        courierId: session.user.id,
        status: { in: ['PICKED_UP', 'ON_THE_WAY'] },
      },
    });

    if (inTransitDeliveries > 0) {
      return NextResponse.json(
        {
          error:
            'You cannot delete your account while you have active in-transit deliveries. Please complete them or contact area support first.',
        },
        { status: 409 }
      );
    }

    const anonymizedEmail = `deleted_${session.user.id}_${Date.now()}@deleted.replate.local`;

    await prisma.$transaction(async (tx) => {
      // Release any pre-pickup assigned courier orders back to the city pool
      const prePickupOrders = await tx.order.findMany({
        where: {
          courierId: session.user.id,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
        },
        select: { id: true, status: true },
      });

      for (const ord of prePickupOrders) {
        await tx.order.update({
          where: { id: ord.id },
          data: { courierId: null, courierAssignedAt: null },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: ord.id,
            status: ord.status,
            note: 'Courier deactivated their account prior to pickup; order returned to available city delivery queue.',
          },
        });
      }

      if (tx.courierProfile && typeof tx.courierProfile.updateMany === 'function') {
        await tx.courierProfile.updateMany({
          where: { userId: session.user.id },
          data: { isAvailable: false },
        });
      }

      // Pause any active restaurants owned by this user so customers cannot order from an unstaffed store
      if (tx.restaurant && typeof tx.restaurant.updateMany === 'function') {
        await tx.restaurant.updateMany({
          where: { ownerId: session.user.id, isActive: true },
          data: { isActive: false, isRescueActive: false },
        });
      }

      await tx.address.updateMany({
        where: { userId: session.user.id },
        data: { isActive: false, isDefault: false },
      });

      await tx.user.update({
        where: { id: session.user.id },
        data: {
          name: 'Deleted User',
          email: anonymizedEmail,
          pendingEmail: null,
          pendingEmailToken: null,
          pendingEmailExpires: null,
          phone: null,
          avatar: null,
          fcmToken: null,
          isActive: false,
          tokenVersion: { increment: 1 },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: 'Your account has been deactivated and anonymized.',
    });
  } catch (error) {
    console.error('[Profile DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
