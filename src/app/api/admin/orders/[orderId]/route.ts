// API Route: GET / PATCH /api/admin/orders/[orderId]
// Detailed order breakdown + Tier-3 City / Tier-2 Regional Admin order intervention toolkit
// (unassign_courier, reassign_courier, force_status, partial_refund, resolve_dispute)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  requireOperationalAdmin,
  canAdminAccessCity,
} from '@/lib/admin-auth';
import { areCitiesMatching } from '@/lib/city-match';
import { paymentService } from '@/lib/payment';
import {
  cancelOrderWithRefund,
  recomputeOrderGroupStatus,
  OrderCancellationError,
} from '@/lib/services/order-cancellation';
import { emitOrderEvent } from '@/lib/services/order-status';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import { buildRichAuditDetails } from '@/lib/audit-log-formatter';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const patchOrderSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('unassign_courier'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('reassign_courier'),
    courierId: z.string().trim().min(1, 'Select a target courier'),
    reason: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('force_status'),
    status: z.enum(['DELIVERED', 'CANCELLED']),
    reason: z.string().trim().min(5, 'Provide a clear reason (at least 5 characters)').max(500),
  }),
  z.object({
    action: z.literal('partial_refund'),
    amount: z.coerce.number().positive('Refund amount must be greater than 0'),
    reason: z.string().trim().min(5, 'Provide a clear refund reason (at least 5 characters)').max(500),
  }),
  z.object({
    action: z.literal('resolve_dispute'),
    resolutionNote: z
      .string()
      .trim()
      .min(5, 'Enter a dispute resolution note (at least 5 characters)')
      .max(1000),
    refundAmount: z.coerce.number().min(0).optional(),
  }),
]);

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { orderId } = await params;
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
      },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            phone: true,
            owner: { select: { id: true, name: true, email: true, role: true } },
          },
        },
        courier: { select: { id: true, name: true, email: true, phone: true, role: true } },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
            unitPrice: true,
            totalPrice: true,
            selectedOptions: true,
            specialInstructions: true,
          },
        },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 20 },
        payments: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, order.restaurant.city)) {
      return NextResponse.json(
        { error: 'Order is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    // Load active same-city couriers for operational admins so OrderDetailModal can reassign immediately
    let availableCouriers: Array<{
      id: string;
      name: string;
      phone: string | null;
      city: string | null;
      vehicleType: string;
      isAvailable: boolean;
    }> = [];

    if (
      !ctx.isGlobal &&
      order.deliveryType === 'DELIVERY' &&
      !['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status) &&
      typeof prisma.user?.findMany === 'function'
    ) {
      const couriers = await prisma.user.findMany({
        where: { role: 'COURIER', isActive: true },
        select: {
          id: true,
          name: true,
          phone: true,
          courierProfile: { select: { city: true, vehicleType: true, isAvailable: true } },
        },
        take: 100,
      });

      availableCouriers = couriers
        .filter((c) => areCitiesMatching(c.courierProfile?.city, order.restaurant.city))
        .map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          city: c.courierProfile?.city ?? null,
          vehicleType: c.courierProfile?.vehicleType ?? 'MOTORCYCLE',
          isAvailable: Boolean(c.courierProfile?.isAvailable),
        }))
        .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable));
    }

    // Resolve statusHistory actors + order.cancelledBy + linked AuditLog & PortalActivityLog entries
    const statusHistoryList = Array.isArray(order.statusHistory) ? order.statusHistory : [];
    const actorIds = Array.from(
      new Set(
        [
          order.cancelledBy,
          ...statusHistoryList.map((h) => h.changedBy),
        ].filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      )
    );

    const actorMap = new Map<
      string,
      {
        id: string;
        name: string;
        email: string;
        role: string;
        employeeNumber: string | null;
      }
    >();

    if (actorIds.length > 0 && typeof prisma.user?.findMany === 'function') {
      const actors = await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true, role: true, employeeNumber: true },
      });
      if (Array.isArray(actors)) {
        for (const a of actors) {
          actorMap.set(a.id, {
            id: a.id,
            name: a.name,
            email: a.email,
            role: a.role,
            employeeNumber: a.employeeNumber ?? null,
          });
        }
      }
    }

    const enrichedStatusHistory = statusHistoryList.map((h) => ({
      ...h,
      actor: h.changedBy ? actorMap.get(h.changedBy) ?? null : null,
    }));

    const auditDelegate = (
      prisma as unknown as {
        auditLog?: {
          findMany?: (args: {
            where: { targetId: string; targetType: string };
            include: {
              admin: {
                select: {
                  id: true;
                  name: true;
                  email: true;
                  role: true;
                  employeeNumber: true;
                };
              };
            };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              action: string;
              details: unknown;
              createdAt: Date;
              admin: {
                id: string;
                name: string;
                email: string;
                role: string;
                employeeNumber: string | null;
              };
            }>
          >;
        };
      }
    ).auditLog;

    const rawOrderAudits =
      auditDelegate && typeof auditDelegate.findMany === 'function'
        ? await auditDelegate.findMany({
            where: { targetId: order.id, targetType: 'ORDER' },
            include: {
              admin: {
                select: { id: true, name: true, email: true, role: true, employeeNumber: true },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 30,
          })
        : [];
    const orderAudits = Array.isArray(rawOrderAudits) ? rawOrderAudits : [];

    const portalDelegate = (
      prisma as unknown as {
        portalActivityLog?: {
          findMany?: (args: {
            where: { orderId: string };
            include: {
              actor: { select: { id: true, name: true, email: true, role: true } };
            };
            orderBy: { createdAt: 'desc' };
            take: number;
          }) => Promise<
            Array<{
              id: string;
              actorRole: string;
              action: string;
              summary: string;
              createdAt: Date;
              actor: { id: string; name: string; email: string; role: string };
            }>
          >;
        };
      }
    ).portalActivityLog;

    const rawOrderPortalLogs =
      portalDelegate && typeof portalDelegate.findMany === 'function'
        ? await portalDelegate.findMany({
            where: { orderId: order.id },
            include: { actor: { select: { id: true, name: true, email: true, role: true } } },
            orderBy: { createdAt: 'desc' },
            take: 30,
          })
        : [];
    const orderPortalLogs = Array.isArray(rawOrderPortalLogs) ? rawOrderPortalLogs : [];

    // Compute structured cancellation / refund attribution so admins always see WHO cancelled & HOW
    let cancellationSummary: {
      status: string;
      channel: string;
      reason: string | null;
      cancelledAt: string | null;
      paymentStatus: string;
      paymentMethod: string | null;
      refundedAmount: number;
      total: number;
      cancelledBy: {
        id: string | null;
        name: string;
        email: string | null;
        role: string;
        employeeNumber: string | null;
      } | null;
    } | null = null;

    if (order.status === 'CANCELLED' || order.status === 'REFUNDED' || order.cancelledAt) {
      const cancelHistoryRow = enrichedStatusHistory.find(
        (h) => h.status === 'CANCELLED' || h.status === 'REFUNDED'
      );
      const cancelAuditRow = orderAudits.find(
        (a) => a.action === 'ORDER_CANCELLED' || a.action === 'ORDER_REFUNDED'
      );
      const cancelPortalRow = orderPortalLogs.find(
        (p) =>
          p.action === 'PARTNER_ORDER_CANCELLED' || p.action === 'COURIER_DELIVERY_FAILED_DISPUTE'
      );

      let cancelledBy: {
        id: string | null;
        name: string;
        email: string | null;
        role: string;
        employeeNumber: string | null;
      } | null = null;

      if (order.cancelledBy && actorMap.has(order.cancelledBy)) {
        cancelledBy = actorMap.get(order.cancelledBy)!;
      } else if (cancelHistoryRow?.actor) {
        cancelledBy = cancelHistoryRow.actor;
      } else if (cancelAuditRow?.admin) {
        cancelledBy = {
          id: cancelAuditRow.admin.id,
          name: cancelAuditRow.admin.name,
          email: cancelAuditRow.admin.email,
          role: 'ADMIN',
          employeeNumber: cancelAuditRow.admin.employeeNumber ?? null,
        };
      } else if (cancelPortalRow?.actor) {
        cancelledBy = {
          id: cancelPortalRow.actor.id,
          name: cancelPortalRow.actor.name,
          email: cancelPortalRow.actor.email,
          role: cancelPortalRow.actorRole || cancelPortalRow.actor.role,
          employeeNumber: null,
        };
      } else {
        const lowerReason = `${order.cancellationReason || ''} ${cancelHistoryRow?.note || ''}`.toLowerCase();
        if (order.disputeStatus && order.courier) {
          cancelledBy = {
            id: order.courier.id,
            name: order.courier.name,
            email: order.courier.email ?? null,
            role: 'COURIER',
            employeeNumber: null,
          };
        } else if (lowerReason.includes('courier') && order.courier) {
          cancelledBy = {
            id: order.courier.id,
            name: order.courier.name,
            email: order.courier.email ?? null,
            role: 'COURIER',
            employeeNumber: null,
          };
        } else if (lowerReason.includes('customer') && order.customer) {
          cancelledBy = {
            id: order.customer.id,
            name: order.customer.name,
            email: order.customer.email,
            role: 'CUSTOMER',
            employeeNumber: null,
          };
        } else if (
          (lowerReason.includes('restaurant') || lowerReason.includes('kitchen')) &&
          order.restaurant?.owner
        ) {
          cancelledBy = {
            id: order.restaurant.owner.id,
            name: order.restaurant.owner.name,
            email: order.restaurant.owner.email,
            role: 'RESTAURANT_OWNER',
            employeeNumber: null,
          };
        }
      }

      const roleUpper = cancelledBy?.role?.toUpperCase() || '';
      const channel =
        roleUpper === 'ADMIN'
          ? 'Area Admin Cancellation / Force-Cancel'
          : roleUpper === 'CUSTOMER'
            ? 'Customer Self-Cancellation'
            : roleUpper === 'RESTAURANT_OWNER'
              ? 'Restaurant Partner Kitchen Cancellation'
              : roleUpper === 'COURIER'
                ? 'Courier Post-Pickup Delivery Failure (Dispute)'
                : order.disputeStatus
                  ? 'Post-Pickup Delivery Failure Dispute'
                  : 'System / Recorded Cancellation';

      const auditDetails =
        cancelAuditRow?.details &&
        typeof cancelAuditRow.details === 'object' &&
        !Array.isArray(cancelAuditRow.details)
          ? (cancelAuditRow.details as Record<string, unknown>)
          : null;

      cancellationSummary = {
        status: order.status,
        channel,
        reason:
          order.cancellationReason ||
          cancelHistoryRow?.note ||
          (typeof auditDetails?.reason === 'string' ? auditDetails.reason : null) ||
          cancelPortalRow?.summary ||
          null,
        cancelledAt: order.cancelledAt
          ? order.cancelledAt.toISOString()
          : cancelHistoryRow?.createdAt
            ? cancelHistoryRow.createdAt.toISOString()
            : cancelAuditRow?.createdAt
              ? cancelAuditRow.createdAt.toISOString()
              : null,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod ?? null,
        refundedAmount: typeof order.refundedAmount === 'number' ? order.refundedAmount : 0,
        total: order.total,
        cancelledBy,
      };
    }

    const orderActivityTrail = [
      ...enrichedStatusHistory.map((h) => ({
        id: `hist-${h.id}`,
        source: 'STATUS_HISTORY' as const,
        title: `Status → ${h.status.replace(/_/g, ' ')}`,
        description: h.note || `Order moved to ${h.status.replace(/_/g, ' ')}`,
        actorName: h.actor?.name || null,
        actorRole: h.actor?.role || null,
        actorEmail: h.actor?.email || null,
        timestamp: h.createdAt.toISOString(),
      })),
      ...orderAudits.map((a) => {
        const dObj =
          a.details && typeof a.details === 'object' && !Array.isArray(a.details)
            ? (a.details as Record<string, unknown>)
            : null;
        return {
          id: `audit-${a.id}`,
          source: 'ADMIN_AUDIT' as const,
          title: a.action.replace(/_/g, ' '),
          description:
            typeof dObj?.summary === 'string' && dObj.summary.trim()
              ? dObj.summary.trim()
              : `Admin action by ${a.admin.name}`,
          actorName: a.admin.name,
          actorRole: 'ADMIN',
          actorEmail: a.admin.email,
          timestamp: a.createdAt.toISOString(),
        };
      }),
      ...orderPortalLogs.map((p) => ({
        id: `portal-${p.id}`,
        source: 'PORTAL_LOG' as const,
        title: p.action.replace(/_/g, ' '),
        description: p.summary,
        actorName: p.actor?.name || null,
        actorRole: p.actorRole || p.actor?.role || null,
        actorEmail: p.actor?.email || null,
        timestamp: p.createdAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return NextResponse.json({
      order: {
        ...order,
        statusHistory: enrichedStatusHistory,
      },
      cancellationSummary,
      orderActivityTrail,
      availableCouriers,
      isReadOnlyOversight: ctx.isGlobal,
      adminTier: ctx.adminTier,
    });
  } catch (error) {
    console.error('[AdminOrderDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch order details' }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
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

    const body = await request.json();
    const parsed = patchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid intervention payload' },
        { status: 400 }
      );
    }

    const { orderId } = await params;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
      include: {
        restaurant: { select: { id: true, name: true, city: true, ownerId: true } },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (!canAdminAccessCity(ctx, order.restaurant.city)) {
      return NextResponse.json(
        { error: 'Order is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    const data = parsed.data;
    const now = new Date();
    const clientIp = getClientIP(request);

    // 1. UNASSIGN COURIER
    if (data.action === 'unassign_courier') {
      if (['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
        return NextResponse.json(
          { error: 'Cannot unassign a courier from a finalized order.' },
          { status: 400 }
        );
      }
      if (!order.courierId) {
        return NextResponse.json(
          { error: 'This order does not currently have an assigned courier.' },
          { status: 400 }
        );
      }

      const prevCourierId = order.courierId;
      const reason = data.reason?.trim() || 'Courier unassigned by City Admin';
      const nextStatus =
        order.status === 'PICKED_UP' || order.status === 'ON_THE_WAY'
          ? 'READY_FOR_PICKUP'
          : order.status;

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.order.update({
          where: { id: order.id },
          data: {
            courierId: null,
            courierAssignedAt: null,
            status: nextStatus,
            statusHistory: {
              create: {
                status: nextStatus,
                note: `Admin unassigned courier: ${reason}`,
                changedBy: ctx.adminId,
              },
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: prevCourierId,
            type: 'ORDER_UPDATE',
            title: `Removed from Delivery — #${order.orderNumber}`,
            message: `Your area administrator unassigned you from order #${order.orderNumber}: ${reason}`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: '/courier' },
          },
        });

        if (order.restaurant.ownerId) {
          await tx.notification.create({
            data: {
              userId: order.restaurant.ownerId,
              type: 'ORDER_UPDATE',
              title: `Courier Unassigned — #${order.orderNumber}`,
              message: `Area admin returned order #${order.orderNumber} to the courier queue: ${reason}`,
              region: order.restaurant.city,
              data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
            },
          });
        }

        return res;
      });

      emitOrderEvent({
        type: 'status_updated',
        orderId: order.id,
        restaurantId: order.restaurant.id,
        status: nextStatus,
        note: `Courier unassigned by admin: ${reason}`,
        timestamp: now.toISOString(),
      });

      await createAuditLog({
        action: 'ORDER_COURIER_REASSIGNED',
        adminId: ctx.adminId,
        targetId: order.id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Unassigned courier from order #${order.orderNumber} (${order.restaurant.city})`,
          entityName: `#${order.orderNumber}`,
          city: order.restaurant.city,
          reason,
          changes: [
            { field: 'courierId', label: 'Assigned Courier', from: prevCourierId, to: null },
            ...(nextStatus !== order.status
              ? [{ field: 'status', label: 'Order Status', from: order.status, to: nextStatus }]
              : []),
          ],
          metadata: { orderId: order.id, orderNumber: order.orderNumber },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, order: updated });
    }

    // 2. REASSIGN COURIER (strictly active same-city courier)
    if (data.action === 'reassign_courier') {
      if (['DELIVERED', 'CANCELLED', 'REFUNDED'].includes(order.status)) {
        return NextResponse.json(
          { error: 'Cannot reassign a courier on a finalized order.' },
          { status: 400 }
        );
      }
      if (order.deliveryType !== 'DELIVERY') {
        return NextResponse.json(
          { error: 'Couriers can only be assigned to DELIVERY orders.' },
          { status: 400 }
        );
      }

      const targetCourier = await prisma.user.findUnique({
        where: { id: data.courierId },
        select: {
          id: true,
          name: true,
          phone: true,
          role: true,
          isActive: true,
          courierProfile: {
            select: {
              city: true,
              isAvailable: true,
              vehicleType: true,
              currentLatitude: true,
              currentLongitude: true,
            },
          },
        },
      });

      if (!targetCourier || targetCourier.role !== 'COURIER' || !targetCourier.isActive) {
        return NextResponse.json(
          { error: 'Selected user is not an active courier.' },
          { status: 400 }
        );
      }

      if (!areCitiesMatching(targetCourier.courierProfile?.city, order.restaurant.city)) {
        return NextResponse.json(
          {
            error: `Selected courier operates in ${targetCourier.courierProfile?.city || 'another city'}, outside ${order.restaurant.city}.`,
          },
          { status: 400 }
        );
      }

      const prevCourierId = order.courierId;
      const reason = data.reason?.trim() || `Reassigned to ${targetCourier.name} by City Admin`;

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.order.update({
          where: { id: order.id },
          data: {
            courierId: targetCourier.id,
            courierAssignedAt: now,
            statusHistory: {
              create: {
                status: order.status,
                note: `Admin reassigned courier to ${targetCourier.name}: ${reason}`,
                changedBy: ctx.adminId,
              },
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: targetCourier.id,
            type: 'ORDER_UPDATE',
            title: `Delivery Assigned by Admin — #${order.orderNumber}`,
            message: `You have been assigned order #${order.orderNumber} from ${order.restaurant.name}. Check your Courier Portal.`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: '/courier' },
          },
        });

        if (prevCourierId && prevCourierId !== targetCourier.id) {
          await tx.notification.create({
            data: {
              userId: prevCourierId,
              type: 'ORDER_UPDATE',
              title: `Delivery Reassigned — #${order.orderNumber}`,
              message: `Order #${order.orderNumber} was reassigned to another courier by your area admin.`,
              region: order.restaurant.city,
              data: { orderId: order.id, url: '/courier' },
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: order.customerId,
            type: 'ORDER_UPDATE',
            title: `Courier Updated — #${order.orderNumber}`,
            message: `${targetCourier.name} is now assigned to deliver your order from ${order.restaurant.name}.`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: `/tracking/${order.id}` },
          },
        });

        return res;
      });

      emitOrderEvent({
        type: 'courier_assigned',
        orderId: order.id,
        restaurantId: order.restaurant.id,
        courier: {
          id: targetCourier.id,
          name: targetCourier.name,
          phone: targetCourier.phone ?? null,
          vehicleType: targetCourier.courierProfile?.vehicleType ?? null,
          latitude: targetCourier.courierProfile?.currentLatitude ?? null,
          longitude: targetCourier.courierProfile?.currentLongitude ?? null,
        },
        timestamp: now.toISOString(),
      });

      await createAuditLog({
        action: 'ORDER_COURIER_REASSIGNED',
        adminId: ctx.adminId,
        targetId: order.id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Reassigned order #${order.orderNumber} (${order.restaurant.city}) to courier ${targetCourier.name}`,
          entityName: `#${order.orderNumber}`,
          city: order.restaurant.city,
          reason,
          changes: [
            { field: 'courierId', label: 'Assigned Courier', from: prevCourierId, to: targetCourier.id },
          ],
          metadata: { orderId: order.id, courierName: targetCourier.name },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, order: updated });
    }

    // 3. FORCE STATUS (DELIVERED or CANCELLED)
    if (data.action === 'force_status') {
      if (data.status === 'CANCELLED') {
        try {
          const result = await cancelOrderWithRefund({
            orderId: order.id,
            actorId: ctx.adminId,
            actorRole: 'ADMIN',
            reason: data.reason,
          });

          await createAuditLog({
            action: 'ORDER_CANCELLED',
            adminId: ctx.adminId,
            targetId: order.id,
            targetType: 'ORDER',
            details: buildRichAuditDetails({
              summary: `Force-cancelled order #${order.orderNumber} (${order.restaurant.city})`,
              entityName: `#${order.orderNumber}`,
              city: order.restaurant.city,
              reason: data.reason,
              changes: [
                { field: 'status', label: 'Order Status', from: order.status, to: 'CANCELLED' },
              ],
              metadata: { refundId: result.refundId, refundedAmount: result.refundedAmount },
            }),
            ipAddress: clientIp,
          });

          return NextResponse.json({ success: true, order: result.order, refundId: result.refundId });
        } catch (err) {
          if (err instanceof OrderCancellationError) {
            return NextResponse.json({ error: err.message }, { status: err.statusCode });
          }
          throw err;
        }
      }

      // Force DELIVERED (including dead-phone Nightly Rescue override)
      if (order.status === 'DELIVERED' || order.status === 'REFUNDED') {
        return NextResponse.json(
          { error: `Order is already in ${order.status} state.` },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'DELIVERED',
            actualDeliveryTime: now,
            paymentStatus: order.paymentMethod === 'CASH' ? 'COMPLETED' : order.paymentStatus,
            ...(order.disputeStatus === 'PENDING_REVIEW'
              ? { disputeStatus: 'RESOLVED', disputeResolutionNote: data.reason }
              : {}),
            statusHistory: {
              create: {
                status: 'DELIVERED',
                note: `Force-completed by area admin: ${data.reason}`,
                changedBy: ctx.adminId,
              },
            },
          },
        });

        if (order.isRescueOrder && tx.nightlyRescueClaim?.updateMany) {
          await tx.nightlyRescueClaim.updateMany({
            where: { orderId: order.id, status: { in: ['PENDING', 'CONFIRMED'] } },
            data: { status: 'PICKED_UP', pickedUpAt: now },
          });
        }

        await tx.notification.create({
          data: {
            userId: order.customerId,
            type: 'ORDER_UPDATE',
            title: `Order #${order.orderNumber} Completed`,
            message: `Your area administrator marked order #${order.orderNumber} from ${order.restaurant.name} as delivered: ${data.reason}`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: `/tracking/${order.id}` },
          },
        });

        if (order.courierId) {
          await tx.notification.create({
            data: {
              userId: order.courierId,
              type: 'ORDER_UPDATE',
              title: `Order #${order.orderNumber} Force-Completed`,
              message: `Area admin marked order #${order.orderNumber} as delivered: ${data.reason}`,
              region: order.restaurant.city,
              data: { orderId: order.id, url: '/courier' },
            },
          });
        }

        await recomputeOrderGroupStatus(tx, order.orderGroupId);
        return res;
      });

      emitOrderEvent({
        type: 'status_updated',
        orderId: order.id,
        restaurantId: order.restaurant.id,
        status: 'DELIVERED',
        note: `Force-completed by area admin: ${data.reason}`,
        timestamp: now.toISOString(),
      });

      await createAuditLog({
        action: 'ORDER_STATUS_CHANGED',
        adminId: ctx.adminId,
        targetId: order.id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Force-completed order #${order.orderNumber} (${order.restaurant.city}) to DELIVERED`,
          entityName: `#${order.orderNumber}`,
          city: order.restaurant.city,
          reason: data.reason,
          changes: [
            { field: 'status', label: 'Order Status', from: order.status, to: 'DELIVERED' },
          ],
          metadata: { isRescueOrder: order.isRescueOrder },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, order: updated });
    }

    // 4. PARTIAL REFUND (validates remaining balance & unique Stripe idempotency key)
    if (data.action === 'partial_refund') {
      const existingRefunded = typeof order.refundedAmount === 'number' ? order.refundedAmount : 0;
      const remainingRefundable = round2(Math.max(0, order.total - existingRefunded));
      const requestedAmount = round2(data.amount);

      if (requestedAmount <= 0 || requestedAmount > remainingRefundable) {
        return NextResponse.json(
          {
            error: `Partial refund amount (${requestedAmount}) exceeds the remaining refundable balance (${remainingRefundable}).`,
          },
          { status: 400 }
        );
      }

      let stripeRefundId: string | null = null;
      const isCardPaid =
        (order.paymentMethod === 'CREDIT_CARD' || order.paymentMethod === 'DEBIT_CARD') &&
        Boolean(order.paymentIntentId) &&
        order.paymentStatus === 'COMPLETED';

      if (isCardPaid && order.paymentIntentId) {
        try {
          const refund = await paymentService.refundPayment({
            paymentIntentId: order.paymentIntentId,
            amountTry: requestedAmount,
            currency: order.currency || 'TRY',
            reason: 'requested_by_customer',
            metadata: {
              orderId: order.id,
              partialRefund: 'true',
              adminId: ctx.adminId,
            },
            idempotencyKey: `partial-refund-${order.id}-${Math.round(existingRefunded * 100)}-${Math.round(requestedAmount * 100)}`,
          });
          stripeRefundId = refund.refundId;
        } catch (err) {
          console.error('[AdminOrder PATCH partial_refund] Stripe failed:', err);
          return NextResponse.json(
            { error: 'Stripe partial refund failed. No database changes were applied.' },
            { status: 502 }
          );
        }
      }

      const nextRefundedAmount = round2(existingRefunded + requestedAmount);
      const isFullyRefundedNow = nextRefundedAmount >= round2(order.total);

      const updated = await prisma.$transaction(async (tx) => {
        const res = await tx.order.update({
          where: { id: order.id },
          data: {
            refundedAmount: nextRefundedAmount,
            ...(isFullyRefundedNow ? { paymentStatus: 'REFUNDED' } : {}),
            statusHistory: {
              create: {
                status: order.status,
                note: `Partial refund of ${requestedAmount} ${order.currency || 'TRY'} issued${stripeRefundId ? ` (${stripeRefundId})` : ''}: ${data.reason}`,
                changedBy: ctx.adminId,
              },
            },
          },
        });

        await tx.payment.create({
          data: {
            orderId: order.id,
            provider: stripeRefundId ? 'STRIPE' : 'CASH',
            externalId: stripeRefundId ?? `manual-partial-${order.id}-${Date.now()}`,
            amount: requestedAmount,
            currency: order.currency || 'TRY',
            status: 'REFUNDED',
            metadata: {
              partialRefund: true,
              reason: data.reason,
              adminId: ctx.adminId,
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: order.customerId,
            type: 'ORDER_UPDATE',
            title: `Partial Refund Issued — #${order.orderNumber}`,
            message: `A refund of ${requestedAmount} ${order.currency || 'TRY'} was issued for order #${order.orderNumber}: ${data.reason}`,
            region: order.restaurant.city,
            data: { orderId: order.id, refundId: stripeRefundId, url: `/tracking/${order.id}` },
          },
        });

        return res;
      });

      await createAuditLog({
        action: 'ORDER_PARTIAL_REFUNDED',
        adminId: ctx.adminId,
        targetId: order.id,
        targetType: 'ORDER',
        details: buildRichAuditDetails({
          summary: `Issued partial refund of ${requestedAmount} ${order.currency || 'TRY'} on order #${order.orderNumber} (${order.restaurant.city})`,
          entityName: `#${order.orderNumber}`,
          city: order.restaurant.city,
          reason: data.reason,
          changes: [
            {
              field: 'refundedAmount',
              label: 'Refunded Total',
              from: existingRefunded,
              to: nextRefundedAmount,
            },
          ],
          metadata: {
            refundAmount: requestedAmount,
            currency: order.currency || 'TRY',
            stripeRefundId,
          },
        }),
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        order: updated,
        refundId: stripeRefundId,
        refundedAmount: nextRefundedAmount,
      });
    }

    // 5. RESOLVE DISPUTE (with optional partial/full refund)
    const existingRefunded = typeof order.refundedAmount === 'number' ? order.refundedAmount : 0;
    const remainingRefundable = round2(Math.max(0, order.total - existingRefunded));
    const optionalRefund = round2(data.refundAmount ?? 0);

    if (optionalRefund > remainingRefundable) {
      return NextResponse.json(
        {
          error: `Dispute refund (${optionalRefund}) exceeds remaining refundable balance (${remainingRefundable}).`,
        },
        { status: 400 }
      );
    }

    let stripeRefundId: string | null = null;
    if (
      optionalRefund > 0 &&
      (order.paymentMethod === 'CREDIT_CARD' || order.paymentMethod === 'DEBIT_CARD') &&
      order.paymentIntentId &&
      order.paymentStatus === 'COMPLETED'
    ) {
      try {
        const refund = await paymentService.refundPayment({
          paymentIntentId: order.paymentIntentId,
          amountTry: optionalRefund,
          currency: order.currency || 'TRY',
          reason: 'requested_by_customer',
          metadata: {
            orderId: order.id,
            disputeResolution: 'true',
            adminId: ctx.adminId,
          },
          idempotencyKey: `dispute-refund-${order.id}-${Math.round(existingRefunded * 100)}-${Math.round(optionalRefund * 100)}`,
        });
        stripeRefundId = refund.refundId;
      } catch (err) {
        console.error('[AdminOrder PATCH resolve_dispute] Stripe failed:', err);
        return NextResponse.json(
          { error: 'Stripe dispute refund failed. Dispute was not closed.' },
          { status: 502 }
        );
      }
    }

    const nextRefundedAmount = round2(existingRefunded + optionalRefund);
    const isFullyRefundedNow = optionalRefund > 0 && nextRefundedAmount >= round2(order.total);

    const updated = await prisma.$transaction(async (tx) => {
      const res = await tx.order.update({
        where: { id: order.id },
        data: {
          disputeStatus: 'RESOLVED',
          disputeResolutionNote: data.resolutionNote,
          ...(optionalRefund > 0 ? { refundedAmount: nextRefundedAmount } : {}),
          ...(isFullyRefundedNow ? { paymentStatus: 'REFUNDED' } : {}),
          statusHistory: {
            create: {
              status: order.status,
              note: `Dispute resolved by admin: ${data.resolutionNote}${optionalRefund > 0 ? ` (Refunded ${optionalRefund} ${order.currency || 'TRY'})` : ''}`,
              changedBy: ctx.adminId,
            },
          },
        },
      });

      if (optionalRefund > 0) {
        await tx.payment.create({
          data: {
            orderId: order.id,
            provider: stripeRefundId ? 'STRIPE' : 'CASH',
            externalId: stripeRefundId ?? `dispute-refund-${order.id}-${Date.now()}`,
            amount: optionalRefund,
            currency: order.currency || 'TRY',
            status: 'REFUNDED',
            metadata: {
              disputeResolution: true,
              resolutionNote: data.resolutionNote,
              adminId: ctx.adminId,
            },
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_UPDATE',
          title: `Dispute Resolved — #${order.orderNumber}`,
          message: `Your area administrator resolved the delivery dispute for #${order.orderNumber}: ${data.resolutionNote}`,
          region: order.restaurant.city,
          data: { orderId: order.id, url: `/tracking/${order.id}` },
        },
      });

      if (order.restaurant.ownerId) {
        await tx.notification.create({
          data: {
            userId: order.restaurant.ownerId,
            type: 'ORDER_UPDATE',
            title: `Dispute Resolved — #${order.orderNumber}`,
            message: `Area admin resolved the dispute on order #${order.orderNumber}: ${data.resolutionNote}`,
            region: order.restaurant.city,
            data: { orderId: order.id, url: '/restaurant/dashboard?tab=orders' },
          },
        });
      }

      return res;
    });

    await createAuditLog({
      action: 'ORDER_DISPUTE_RESOLVED',
      adminId: ctx.adminId,
      targetId: order.id,
      targetType: 'ORDER',
      details: buildRichAuditDetails({
        summary: `Resolved dispute on order #${order.orderNumber} (${order.restaurant.city})`,
        entityName: `#${order.orderNumber}`,
        city: order.restaurant.city,
        reason: data.resolutionNote,
        changes: [
          {
            field: 'disputeStatus',
            label: 'Dispute Status',
            from: order.disputeStatus ?? 'PENDING_REVIEW',
            to: 'RESOLVED',
          },
          ...(optionalRefund > 0
            ? [
                {
                  field: 'refundedAmount',
                  label: 'Refunded Total',
                  from: existingRefunded,
                  to: nextRefundedAmount,
                },
              ]
            : []),
        ],
        metadata: { stripeRefundId, optionalRefund },
      }),
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      order: updated,
      refundId: stripeRefundId,
    });
  } catch (error) {
    console.error('[AdminOrderDetail PATCH] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to execute order intervention' }, { status: 500 });
  }
}
