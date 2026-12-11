// API Route: POST /api/auth/change-password - Change password (authenticated)
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { checkRateLimit, getClientIdentifier } from '@/lib/rate-limit';
import { strongPasswordSchema } from '@/lib/security';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: strongPasswordSchema,
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIdentifier(request, session.user.id);
    const rl = await checkRateLimit({
      key: `auth:change-pw:${session.user.id}:${ip}`,
      limit: 5,
      windowMs: 15 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many password change attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const body = await request.json();
    const validated = changePasswordSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword } = validated.data;

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, passwordHash: true, isActive: true, role: true },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isValidPassword = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValidPassword) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSamePassword) {
      return NextResponse.json(
        { error: 'New password must be different from current password' },
        { status: 400 }
      );
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
      },
    });

    if (user.role === 'RESTAURANT_OWNER') {
      const owned =
        typeof prisma.restaurant?.findMany === 'function'
          ? await prisma.restaurant.findMany({
              where: { ownerId: user.id },
              select: { id: true, city: true },
              take: 10,
            })
          : [];
      const list = Array.isArray(owned) && owned.length > 0
        ? owned
        : [{ id: null as string | null, city: null as string | null }];
      for (const rest of list) {
        await recordPortalActivity({
          actorId: user.id,
          actorRole: 'RESTAURANT_OWNER',
          action: 'PARTNER_PASSWORD_CHANGED',
          summary: 'Changed owner account password and revoked other active sessions',
          restaurantId: rest.id,
          city: rest.city,
          ipAddress: getClientIP(request),
        });
      }
    } else if (user.role === 'COURIER') {
      const cProf =
        typeof prisma.courierProfile?.findUnique === 'function'
          ? await prisma.courierProfile.findUnique({
              where: { userId: user.id },
              select: { city: true },
            })
          : null;
      await recordPortalActivity({
        actorId: user.id,
        actorRole: 'COURIER',
        action: 'COURIER_PASSWORD_CHANGED',
        summary: 'Changed courier account password and revoked other active sessions',
        city: cProf?.city ?? null,
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Password changed successfully. Please sign in again on other devices.',
    });
  } catch (error) {
    console.error('[ChangePassword] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to change password' }, { status: 500 });
  }
}
