// API Route: GET / PATCH /api/admin/users/[id] - Inspect or manage user account
import { NextRequest, NextResponse } from 'next/server';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  isUserInAdminScope,
} from '@/lib/admin-auth';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }

    const { id: userId } = await params;

    if (!authRes.ctx.isGlobal) {
      const inScope = await isUserInAdminScope(authRes.ctx, userId);
      if (!inScope) {
        return NextResponse.json(
          { error: 'User is outside your administrative area' },
          { status: 403 }
        );
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        surname: true,
        email: true,
        phone: true,
        avatar: true,
        role: true,
        employeeNumber: true,
        department: true,
        jobTitle: true,
        adminJurisdiction: true,
        emailVerified: true,
        isActive: true,
        bannedAt: true,
        banExpiresAt: true,
        banReason: true,
        bannedByAdminId: true,
        bannedByAdmin: {
          select: {
            id: true,
            name: true,
            email: true,
            employeeNumber: true,
          },
        },
        createdAt: true,
        lastLoginAt: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            total: true,
            createdAt: true,
            isRescueOrder: true,
            restaurant: { select: { id: true, name: true, slug: true } },
          },
        },
        addresses: {
          take: 5,
          select: {
            id: true,
            label: true,
            street: true,
            city: true,
            isDefault: true,
          },
        },
        supportTickets: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            subject: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Automatically reinstate expired temporary bans on admin inspection
    let effectiveUser = user;
    if (!user.isActive && user.banExpiresAt && new Date(user.banExpiresAt) <= new Date()) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          isActive: true,
          bannedAt: null,
          banExpiresAt: null,
          banReason: null,
          bannedByAdminId: null,
        },
      });
      effectiveUser = {
        ...user,
        isActive: true,
        bannedAt: null,
        banExpiresAt: null,
        banReason: null,
        bannedByAdminId: null,
        bannedByAdmin: null,
      };
    }

    const [totalOrders, orderStats] = await Promise.all([
      prisma.order.count({ where: { customerId: userId } }),
      prisma.order.aggregate({
        where: { customerId: userId, paymentStatus: 'COMPLETED' },
        _sum: { total: true },
        _count: true,
      }),
    ]);

    return NextResponse.json({
      callerIsGlobalAdmin: authRes.ctx.isGlobal,
      isReadOnlyOversight: authRes.ctx.isGlobal,
      user: {
        ...effectiveUser,
        stats: {
          totalOrders,
          completedOrders: orderStats._count,
          totalSpent: orderStats._sum.total || 0,
        },
      },
    });
  } catch (error) {
    console.error('[AdminUser GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch user details' }, { status: 500 });
  }
}

const patchUserSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.nativeEnum(UserRole).optional(),
  emailVerified: z.boolean().optional(),
  forceSignOut: z.boolean().optional(),
  banDuration: z.enum(['24h', '3d', '7d', '30d', 'custom', 'permanent']).optional(),
  banExpiresAt: z.string().datetime().optional().nullable(),
  reason: z.string().trim().max(500).optional(),
});

function resolveBanExpiry(
  now: Date,
  banDuration?: '24h' | '3d' | '7d' | '30d' | 'custom' | 'permanent',
  customIso?: string | null
): { ok: true; expiresAt: Date | null; label: string } | { ok: false; error: string } {
  if (!banDuration || banDuration === 'permanent') {
    return { ok: true, expiresAt: null, label: 'Permanent (Forever)' };
  }
  const hourMs = 60 * 60 * 1000;
  const dayMs = 24 * hourMs;
  if (banDuration === '24h') {
    return { ok: true, expiresAt: new Date(now.getTime() + 24 * hourMs), label: '24 Hours' };
  }
  if (banDuration === '3d') {
    return { ok: true, expiresAt: new Date(now.getTime() + 3 * dayMs), label: '3 Days' };
  }
  if (banDuration === '7d') {
    return { ok: true, expiresAt: new Date(now.getTime() + 7 * dayMs), label: '7 Days' };
  }
  if (banDuration === '30d') {
    return { ok: true, expiresAt: new Date(now.getTime() + 30 * dayMs), label: '30 Days' };
  }
  if (!customIso) {
    return { ok: false, error: 'Custom ban duration requires a valid future expiry date' };
  }
  const customDate = new Date(customIso);
  if (Number.isNaN(customDate.getTime()) || customDate.getTime() <= now.getTime()) {
    return { ok: false, error: 'Custom ban expiry must be in the future' };
  }
  return { ok: true, expiresAt: customDate, label: `Until ${customDate.toISOString()}` };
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

    const opGuard = requireOperationalAdmin(ctx);
    if (!opGuard.ok) {
      return NextResponse.json({ error: opGuard.error }, { status: opGuard.status });
    }

    const { id: userId } = await params;

    const inScope = await isUserInAdminScope(ctx, userId);
    if (!inScope) {
      return NextResponse.json(
        { error: 'User is outside your administrative area' },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid user update' },
        { status: 400 }
      );
    }

    if (userId === ctx.adminId && (parsed.data.isActive === false || parsed.data.role)) {
      return NextResponse.json(
        { error: 'You cannot ban or demote your own account' },
        { status: 400 }
      );
    }

    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        role: true,
        isActive: true,
        emailVerified: true,
        email: true,
        phone: true,
        courierProfile: {
          select: { city: true, vehicleType: true, licensePlate: true },
        },
        addresses: {
          where: { isActive: true },
          take: 1,
          select: { city: true },
        },
      },
    });

    if (!target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Only global admins can promote to ADMIN or modify existing ADMIN accounts
    if ((target.role === 'ADMIN' || parsed.data.role === 'ADMIN') && !ctx.isGlobal) {
      return NextResponse.json(
        { error: 'Only global administrators can assign or modify admin roles' },
        { status: 403 }
      );
    }

    const isCourierSuspension = target.role === 'COURIER' && parsed.data.role === 'CUSTOMER';
    const isCourierReinstatement = target.role !== 'COURIER' && parsed.data.role === 'COURIER';
    const isAccountBan = parsed.data.isActive === false && target.isActive;
    const isAccountUnban = parsed.data.isActive === true && !target.isActive;
    const now = new Date();

    let resolvedBanExpiresAt: Date | null = null;
    let banDurationLabel = 'Permanent (Forever)';
    if (isAccountBan) {
      const resolved = resolveBanExpiry(now, parsed.data.banDuration, parsed.data.banExpiresAt);
      if (!resolved.ok) {
        return NextResponse.json({ error: resolved.error }, { status: 400 });
      }
      resolvedBanExpiresAt = resolved.expiresAt;
      banDurationLabel = resolved.label;
    }

    const banFieldsUpdate = isAccountBan
      ? {
          bannedAt: now,
          banExpiresAt: resolvedBanExpiresAt,
          banReason: parsed.data.reason?.trim() || 'Suspended by administrator',
          bannedByAdminId: ctx.adminId,
        }
      : isAccountUnban
        ? {
            bannedAt: null,
            banExpiresAt: null,
            banReason: null,
            bannedByAdminId: null,
          }
        : {};

    // Prevent suspending or banning a courier who is currently carrying picked-up food
    if (isCourierSuspension || (isAccountBan && target.role === 'COURIER')) {
      const activeTransitCount = await prisma.order.count({
        where: {
          courierId: userId,
          status: { in: ['PICKED_UP', 'ON_THE_WAY'] },
        },
      });
      if (activeTransitCount > 0) {
        return NextResponse.json(
          {
            error: isAccountBan
              ? 'Cannot ban courier while they have an active order already picked up or on the way. Unassign or resolve the in-transit delivery first.'
              : 'Cannot suspend courier while they have an active order already picked up or on the way. Resolve the in-transit delivery first.',
          },
          { status: 409 }
        );
      }
    }

    const shouldRevokeJwt =
      Boolean(parsed.data.forceSignOut) ||
      (parsed.data.isActive !== undefined && parsed.data.isActive !== target.isActive) ||
      (parsed.data.role !== undefined &&
        parsed.data.role !== target.role &&
        !isCourierSuspension &&
        !isCourierReinstatement);

    const primaryCity =
      target.courierProfile?.city ||
      target.addresses?.[0]?.city ||
      ctx.adminJurisdiction[0] ||
      ctx.adminScopeRegion ||
      'Unknown';

    let updated: {
      id: string;
      name: string | null;
      email: string;
      role: UserRole;
      isActive: boolean;
      emailVerified: boolean;
      bannedAt?: Date | null;
      banExpiresAt?: Date | null;
      banReason?: string | null;
      bannedByAdmin?: {
        id: string;
        name: string;
        email: string;
        employeeNumber: string | null;
      } | null;
    };

    if (isCourierSuspension || isCourierReinstatement || isAccountBan) {
      updated = await prisma.$transaction(async (tx) => {
        if (isAccountBan) {
          // Release any pre-pickup assigned courier orders so customers are never stranded
          if (tx.order?.findMany) {
            const prePickupOrders =
              (await tx.order.findMany({
                where: {
                  courierId: userId,
                  status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
                },
                select: { id: true, status: true },
              })) ?? [];
            for (const ord of prePickupOrders) {
              await tx.order.update({
                where: { id: ord.id },
                data: {
                  courierId: null,
                  courierAssignedAt: null,
                  statusHistory: {
                    create: {
                      status: ord.status,
                      note: 'Courier account banned before pickup — order returned to available queue',
                      changedBy: ctx.adminId,
                    },
                  },
                },
              });
            }
          }
          if (target.courierProfile && tx.courierProfile?.update) {
            await tx.courierProfile.update({
              where: { userId },
              data: { isAvailable: false },
            });
          }
          // Pause any live restaurants owned by this user so banned owners cannot receive new orders
          if (tx.restaurant?.updateMany) {
            await tx.restaurant.updateMany({
              where: { ownerId: userId, isActive: true },
              data: { isActive: false, isRescueActive: false },
            });
          }
        }

        if (isCourierSuspension) {
          // Release any pre-pickup orders so another courier can take them
          const prePickupOrders = await tx.order.findMany({
            where: {
              courierId: userId,
              status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
            },
            select: { id: true, status: true },
          });
          for (const ord of prePickupOrders) {
            await tx.order.update({
              where: { id: ord.id },
              data: {
                courierId: null,
                statusHistory: {
                  create: {
                    status: ord.status,
                    note: 'Courier suspended before pickup — order returned to available courier queue',
                    changedBy: ctx.adminId,
                  },
                },
              },
            });
          }

          if (target.courierProfile) {
            await tx.courierProfile.update({
              where: { userId },
              data: { isAvailable: false },
            });
          }

          const suspensionReason =
            parsed.data.reason?.trim() ||
            'Your courier privileges were suspended by an area administrator. Contact your area admin below for details.';

          const latestApp = await tx.courierApplication.findFirst({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            select: { id: true },
          });

          let applicationId: string;
          if (latestApp) {
            const app = await tx.courierApplication.update({
              where: { id: latestApp.id },
              data: {
                status: 'SUSPENDED',
                reviewNote: suspensionReason,
                reviewedByAdminId: ctx.adminId,
                reviewedAt: now,
              },
            });
            applicationId = app.id;
            await tx.courierApplicationMessage.create({
              data: {
                applicationId,
                senderId: ctx.adminId,
                isFromAdmin: true,
                content: `Courier access suspended: ${suspensionReason}`,
              },
            });
          } else {
            const app = await tx.courierApplication.create({
              data: {
                userId,
                city: primaryCity,
                phone: target.phone || 'Not provided',
                vehicleType: target.courierProfile?.vehicleType || 'MOTORCYCLE',
                licensePlate: target.courierProfile?.licensePlate || null,
                status: 'SUSPENDED',
                reviewNote: suspensionReason,
                reviewedByAdminId: ctx.adminId,
                reviewedAt: now,
                messages: {
                  create: {
                    senderId: ctx.adminId,
                    isFromAdmin: true,
                    content: `Courier access suspended: ${suspensionReason}`,
                  },
                },
              },
            });
            applicationId = app.id;
          }

          await tx.notification.create({
            data: {
              userId,
              type: 'SYSTEM',
              title: 'Courier Access Suspended',
              message: `Your courier privileges were suspended: ${suspensionReason} Open "Become a Courier" in your profile for details or to contact your area admin.`,
              region: primaryCity,
              data: { applicationId, url: '/profile/become-courier' },
            },
          });
        } else if (isCourierReinstatement) {
          const latestApp = await tx.courierApplication.findFirst({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            select: { id: true, city: true, status: true, vehicleType: true, licensePlate: true },
          });

          await tx.courierProfile.upsert({
            where: { userId },
            create: {
              userId,
              city: latestApp?.city || (primaryCity !== 'Unknown' ? primaryCity : null),
              vehicleType: latestApp?.vehicleType || 'MOTORCYCLE',
              licensePlate: latestApp?.licensePlate || null,
              isAvailable: false,
            },
            update: { isAvailable: false },
          });

          if (latestApp && latestApp.status === 'SUSPENDED') {
            const reinstateNote =
              parsed.data.reason?.trim() || 'Courier access reinstated by area administrator.';
            await tx.courierApplication.update({
              where: { id: latestApp.id },
              data: {
                status: 'APPROVED',
                reviewNote: reinstateNote,
                reviewedByAdminId: ctx.adminId,
                reviewedAt: now,
              },
            });
            await tx.courierApplicationMessage.create({
              data: {
                applicationId: latestApp.id,
                senderId: ctx.adminId,
                isFromAdmin: true,
                content: `Courier access reinstated: ${reinstateNote}`,
              },
            });
          }

          await tx.notification.create({
            data: {
              userId,
              type: 'SYSTEM',
              title: 'Courier Access Reinstated',
              message: `Your courier privileges for ${primaryCity} are now active. You can open the Courier Portal.`,
              region: primaryCity,
              data: { url: '/courier' },
            },
          });
        }

        return tx.user.update({
          where: { id: userId },
          data: {
            ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
            ...banFieldsUpdate,
            ...(parsed.data.role !== undefined && { role: parsed.data.role }),
            ...(parsed.data.emailVerified !== undefined && {
              emailVerified: parsed.data.emailVerified,
            }),
            ...(shouldRevokeJwt && { tokenVersion: { increment: 1 } }),
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            emailVerified: true,
            bannedAt: true,
            banExpiresAt: true,
            banReason: true,
            bannedByAdmin: {
              select: { id: true, name: true, email: true, employeeNumber: true },
            },
          },
        });
      });
    } else {
      updated = await prisma.user.update({
        where: { id: userId },
        data: {
          ...(parsed.data.isActive !== undefined && { isActive: parsed.data.isActive }),
          ...banFieldsUpdate,
          ...(parsed.data.role !== undefined && { role: parsed.data.role }),
          ...(parsed.data.emailVerified !== undefined && {
            emailVerified: parsed.data.emailVerified,
          }),
          ...(shouldRevokeJwt && { tokenVersion: { increment: 1 } }),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          emailVerified: true,
          bannedAt: true,
          banExpiresAt: true,
          banReason: true,
          bannedByAdmin: {
            select: { id: true, name: true, email: true, employeeNumber: true },
          },
        },
      });
    }

    const clientIp = getClientIP(request);

    if (parsed.data.isActive !== undefined && parsed.data.isActive !== target.isActive) {
      await createAuditLog({
        action: parsed.data.isActive ? 'USER_UNBANNED' : 'USER_BANNED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: parsed.data.isActive
            ? `Reinstated user account ${target.name || target.email} (${target.email})`
            : `Banned user account ${target.name || target.email} (${target.email}) [${banDurationLabel}]${parsed.data.reason ? ` — ${parsed.data.reason}` : ''}`,
          entityName: target.name || target.email,
          city: ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null,
          reason: parsed.data.reason ?? null,
          changes: [
            { field: 'isActive', label: 'Account Active', from: target.isActive, to: parsed.data.isActive },
            ...(isAccountBan
              ? [{ field: 'banExpiresAt', label: 'Ban Duration', from: null, to: banDurationLabel }]
              : []),
          ],
          metadata: {
            email: target.email,
            ...(isAccountBan
              ? {
                  banDuration: parsed.data.banDuration || 'permanent',
                  banExpiresAt: resolvedBanExpiresAt ? resolvedBanExpiresAt.toISOString() : null,
                }
              : {}),
          },
        }),
        ipAddress: clientIp,
      });
    }

    if (parsed.data.role !== undefined && parsed.data.role !== target.role) {
      await createAuditLog({
        action: isCourierSuspension
          ? 'COURIER_SUSPENDED'
          : isCourierReinstatement
            ? 'COURIER_REINSTATED'
            : 'USER_ROLE_CHANGED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: isCourierSuspension
            ? `Suspended courier ${target.name || target.email} (${target.email}) in ${primaryCity} and reverted account to CUSTOMER`
            : isCourierReinstatement
              ? `Reinstated courier privileges for ${target.name || target.email} (${target.email}) in ${primaryCity}`
              : `Changed role of ${target.name || target.email} (${target.email}) from ${target.role} to ${parsed.data.role}`,
          entityName: target.name || target.email,
          city: primaryCity !== 'Unknown' ? primaryCity : (ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null),
          reason: parsed.data.reason ?? null,
          changes: [
            { field: 'role', label: 'Account Role', from: target.role, to: parsed.data.role },
            ...(isCourierSuspension
              ? [{ field: 'courierStatus', label: 'Courier Status', from: 'APPROVED', to: 'SUSPENDED' }]
              : []),
          ],
          metadata: { email: target.email, from: target.role, to: parsed.data.role },
        }),
        ipAddress: clientIp,
      });
    }

    if (
      parsed.data.emailVerified !== undefined &&
      parsed.data.emailVerified !== target.emailVerified
    ) {
      await createAuditLog({
        action: 'USER_EMAIL_VERIFIED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: parsed.data.emailVerified
            ? `Manually verified email for ${target.name || target.email} (${target.email})`
            : `Marked email unverified for ${target.name || target.email} (${target.email})`,
          entityName: target.name || target.email,
          city: primaryCity !== 'Unknown' ? primaryCity : (ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null),
          reason: parsed.data.reason ?? null,
          changes: [
            {
              field: 'emailVerified',
              label: 'Email Verified',
              from: Boolean(target.emailVerified),
              to: parsed.data.emailVerified,
            },
          ],
          metadata: { email: target.email },
        }),
        ipAddress: clientIp,
      });
    }

    if (parsed.data.forceSignOut) {
      await createAuditLog({
        action: 'USER_SESSIONS_REVOKED',
        adminId: ctx.adminId,
        targetId: userId,
        targetType: 'USER',
        details: buildRichAuditDetails({
          summary: `Revoked all active sessions (force sign-out) for ${target.name || target.email} (${target.email})`,
          entityName: target.name || target.email,
          city: primaryCity !== 'Unknown' ? primaryCity : (ctx.adminJurisdiction[0] || ctx.adminScopeRegion || null),
          reason: parsed.data.reason ?? null,
          metadata: { email: target.email },
        }),
        ipAddress: clientIp,
      });
    }

    return NextResponse.json({ success: true, user: updated });
  } catch (error) {
    console.error('[AdminUser PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}
