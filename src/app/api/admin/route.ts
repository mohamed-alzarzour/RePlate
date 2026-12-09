// Admin API Routes - Regional jurisdiction enforced & all mutations audit-logged
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';
import {
  requireAdmin,
  canAdminAccessCity,
  buildScopedRestaurantWhere,
  buildScopedOrderWhere,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';
import { paymentService } from '@/lib/payment';
import { releaseOrderInventory } from '@/lib/services/order-inventory';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const restaurantScope = buildScopedRestaurantWhere(ctx);
    const orderScope = buildScopedOrderWhere(ctx);

    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'pending';

    switch (tab) {
      case 'pending': {
        const pendingRestaurants = await prisma.restaurant.findMany({
          where: andWhere({ isApproved: false, isActive: true }, restaurantScope),
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { menuItems: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json({ pendingRestaurants });
      }

      case 'restaurants': {
        const restaurants = await prisma.restaurant.findMany({
          where: restaurantScope,
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { menuItems: true, orders: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        return NextResponse.json({ restaurants });
      }

      case 'orders': {
        const orders = await prisma.order.findMany({
          where: orderScope,
          include: {
            customer: { select: { id: true, name: true, email: true } },
            restaurant: { select: { id: true, name: true, city: true } },
            items: { select: { name: true, quantity: true, totalPrice: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        return NextResponse.json({ orders });
      }

      case 'users': {
        const users = await prisma.user.findMany({
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            emailVerified: true,
            createdAt: true,
            lastLoginAt: true,
            _count: { select: { orders: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        return NextResponse.json({ users });
      }

      case 'contacts': {
        const [users, restaurants] = await Promise.all([
          prisma.user.findMany({
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
          prisma.restaurant.findMany({
            where: restaurantScope,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              city: true,
              owner: { select: { name: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
          }),
        ]);
        return NextResponse.json({ users, restaurants });
      }

      case 'stats': {
        const allCities = await prisma.restaurant.findMany({
          where: { isActive: true },
          select: { city: true },
          distinct: ['city'],
        });
        const activeRegions = allCities.map((r) => r.city).filter(Boolean);
        const coveredLower = new Set(
          ctx.allCoveredRegions.map((r) => r.trim().toLocaleLowerCase('tr-TR'))
        );
        const uncoveredRegions = ctx.isGlobal
          ? []
          : activeRegions.filter((region) => !coveredLower.has(region.trim().toLocaleLowerCase('tr-TR')));

        const [totalUsers, totalRestaurants, pendingCount, totalOrders, totalRevenue] =
          await Promise.all([
            prisma.user.count(),
            prisma.restaurant.count({ where: restaurantScope }),
            prisma.restaurant.count({
              where: andWhere({ isApproved: false, isActive: true }, restaurantScope),
            }),
            prisma.order.count({ where: orderScope }),
            prisma.order.aggregate({
              where: andWhere({ paymentStatus: 'COMPLETED' }, orderScope),
              _sum: { total: true },
            }),
          ]);

        return NextResponse.json({
          stats: {
            totalUsers,
            totalRestaurants,
            pendingApprovals: pendingCount,
            totalOrders,
            totalRevenue: totalRevenue._sum.total || 0,
            adminJurisdiction: ctx.adminJurisdiction,
            uncoveredRegions,
          },
        });
      }

      case 'changes':
        return NextResponse.json({ success: true });

      default:
        return NextResponse.json({ error: 'Invalid tab' }, { status: 400 });
    }
  } catch (error) {
    console.error('[Admin GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
  }
}

const adminActionSchema = z.object({
  action: z.enum([
    'approve_restaurant',
    'reject_restaurant',
    'suspend_restaurant',
    'reinstate_restaurant',
    'cancel_order',
    'refund_order',
  ]),
  id: z.string().min(1, 'Target ID is required'),
  reason: z.string().trim().max(500).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const body = await request.json();
    const parsed = adminActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid action payload' },
        { status: 400 }
      );
    }

    const { action, id, reason } = parsed.data;
    const clientIp = getClientIP(request);

    if (
      action === 'approve_restaurant' ||
      action === 'reject_restaurant' ||
      action === 'suspend_restaurant' ||
      action === 'reinstate_restaurant'
    ) {
      const targetRestaurant = await prisma.restaurant.findUnique({
        where: { id },
        select: { id: true, name: true, slug: true, city: true, ownerId: true },
      });
      if (!targetRestaurant) {
        return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
      }
      if (!canAdminAccessCity(ctx, targetRestaurant.city)) {
        return NextResponse.json(
          { error: 'Restaurant is outside your administrative jurisdiction' },
          { status: 403 }
        );
      }

      if (action === 'approve_restaurant') {
        // Set BOTH isApproved and isVerified so restaurant immediately appears on homepage & search
        const approved = await prisma.$transaction(async (tx) => {
          const rest = await tx.restaurant.update({
            where: { id },
            data: { isApproved: true, isVerified: true, isActive: true },
          });
          await tx.notification.create({
            data: {
              userId: targetRestaurant.ownerId,
              type: 'SYSTEM',
              title: 'Restaurant Approved!',
              message: `${targetRestaurant.name} has been approved and is now live on RePlate.`,
              region: targetRestaurant.city,
              data: { restaurantId: id, url: '/restaurant/dashboard' },
            },
          });
          return rest;
        });

        await createAuditLog({
          action: 'RESTAURANT_APPROVED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: { restaurantName: approved.name, city: targetRestaurant.city },
          ipAddress: clientIp,
        });

        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');

        return NextResponse.json({
          success: true,
          message: 'Restaurant approved and verified',
          restaurant: approved,
        });
      }

      if (action === 'reject_restaurant') {
        const rejected = await prisma.$transaction(async (tx) => {
          const rest = await tx.restaurant.update({
            where: { id },
            data: { isApproved: false, isVerified: false, isActive: false },
          });
          await tx.notification.create({
            data: {
              userId: targetRestaurant.ownerId,
              type: 'SYSTEM',
              title: 'Restaurant Application Rejected',
              message: reason
                ? `${targetRestaurant.name} was not approved: ${reason}`
                : `${targetRestaurant.name} was not approved. Please contact support for details.`,
              region: targetRestaurant.city,
              data: { restaurantId: id, url: '/restaurant/dashboard' },
            },
          });
          return rest;
        });

        await createAuditLog({
          action: 'RESTAURANT_REJECTED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: { restaurantName: rejected.name, reason: reason ?? null },
          ipAddress: clientIp,
        });

        return NextResponse.json({
          success: true,
          message: 'Restaurant rejected',
          restaurant: rejected,
        });
      }

      if (action === 'suspend_restaurant') {
        const suspended = await prisma.restaurant.update({
          where: { id },
          data: { isActive: false },
        });
        await createAuditLog({
          action: 'RESTAURANT_SUSPENDED',
          adminId: ctx.adminId,
          targetId: id,
          targetType: 'RESTAURANT',
          details: { restaurantName: suspended.name, reason: reason ?? null },
          ipAddress: clientIp,
        });
        revalidateTag('homepage', 'default');
        revalidateTag('restaurants', 'default');
        return NextResponse.json({ success: true, message: 'Restaurant suspended', restaurant: suspended });
      }

      const reinstated = await prisma.restaurant.update({
        where: { id },
        data: { isActive: true, isApproved: true, isVerified: true },
      });
      await createAuditLog({
        action: 'RESTAURANT_REINSTATED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'RESTAURANT',
        details: { restaurantName: reinstated.name },
        ipAddress: clientIp,
      });
      revalidateTag('homepage', 'default');
      revalidateTag('restaurants', 'default');
      return NextResponse.json({ success: true, message: 'Restaurant reinstated', restaurant: reinstated });
    }

    // Order actions
    const targetOrder = await prisma.order.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true } },
        restaurant: { select: { id: true, name: true, city: true } },
        items: { select: { menuItemId: true, nightlyRescueItemId: true, quantity: true } },
      },
    });

    if (!targetOrder) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (!canAdminAccessCity(ctx, targetOrder.restaurant.city)) {
      return NextResponse.json(
        { error: 'Order is outside your administrative jurisdiction' },
        { status: 403 }
      );
    }

    if (action === 'cancel_order') {
      if (targetOrder.status === 'DELIVERED' || targetOrder.status === 'CANCELLED' || targetOrder.status === 'REFUNDED') {
        return NextResponse.json(
          { error: `Cannot cancel an order in ${targetOrder.status} state` },
          { status: 400 }
        );
      }

      const cancelledOrder = await prisma.$transaction(async (tx) => {
        await releaseOrderInventory(
          tx,
          id,
          targetOrder.items,
          reason || 'Cancelled by administrator',
          new Date()
        );

        const updated = await tx.order.update({
          where: { id },
          data: {
            status: 'CANCELLED',
            cancelledAt: new Date(),
            cancelledBy: ctx.adminId,
            cancellationReason: reason || 'Cancelled by administrator',
            statusHistory: {
              create: {
                status: 'CANCELLED',
                note: reason || 'Cancelled by administrator',
                changedBy: ctx.adminId,
              },
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: targetOrder.customerId,
            type: 'ORDER_UPDATE',
            title: 'Order Cancelled',
            message: `Your order ${targetOrder.orderNumber} from ${targetOrder.restaurant.name} has been cancelled.`,
            region: targetOrder.restaurant.city,
            data: { orderId: id, url: `/tracking/${id}` },
          },
        });

        return updated;
      });

      await createAuditLog({
        action: 'ORDER_CANCELLED',
        adminId: ctx.adminId,
        targetId: id,
        targetType: 'ORDER',
        details: { orderNumber: cancelledOrder.orderNumber, total: cancelledOrder.total, reason: reason ?? null },
        ipAddress: clientIp,
      });

      return NextResponse.json({
        success: true,
        message: 'Order cancelled',
        order: cancelledOrder,
      });
    }

    // refund_order — calls real Stripe Refund API when order was paid via Stripe
    if (targetOrder.paymentStatus === 'REFUNDED') {
      return NextResponse.json({ error: 'Order already refunded' }, { status: 400 });
    }

    let stripeRefundId: string | null = null;
    if (
      targetOrder.paymentIntentId &&
      targetOrder.paymentStatus === 'COMPLETED' &&
      (targetOrder.paymentMethod === 'CREDIT_CARD' || targetOrder.paymentMethod === 'DEBIT_CARD')
    ) {
      try {
        const refund = await paymentService.refundPayment({
          paymentIntentId: targetOrder.paymentIntentId,
          amountTry: targetOrder.total,
          reason: 'requested_by_customer',
          idempotencyKey: `admin-refund-${targetOrder.id}`,
        });
        stripeRefundId = refund.refundId;
      } catch (err) {
        console.error(
          '[Admin Refund] Stripe refund failed:',
          err instanceof Error ? err.message : 'Unknown'
        );
        return NextResponse.json(
          {
            error:
              'Stripe refund failed. Verify Stripe keys and PaymentIntent status before retrying.',
          },
          { status: 502 }
        );
      }
    }

    const refundedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id },
        data: {
          status: 'REFUNDED',
          paymentStatus: 'REFUNDED',
          statusHistory: {
            create: {
              status: 'REFUNDED',
              note: stripeRefundId
                ? `Stripe refund ${stripeRefundId} processed by admin (₺${targetOrder.total.toFixed(2)})${reason ? `: ${reason}` : ''}`
                : reason
                  ? `Refund processed by admin (₺${targetOrder.total.toFixed(2)}): ${reason}`
                  : `Refund processed by admin (₺${targetOrder.total.toFixed(2)})`,
              changedBy: ctx.adminId,
            },
          },
        },
      });

      if (stripeRefundId) {
        await tx.payment.create({
          data: {
            orderId: id,
            provider: 'STRIPE',
            externalId: stripeRefundId,
            amount: targetOrder.total,
            currency: targetOrder.currency || 'TRY',
            status: 'REFUNDED',
            metadata: {
              paymentIntentId: targetOrder.paymentIntentId,
              adminId: ctx.adminId,
              reason: reason ?? null,
            },
          },
        });
      }

      await tx.notification.create({
        data: {
          userId: targetOrder.customerId,
          type: 'ORDER_UPDATE',
          title: 'Refund Processed',
          message: `Your refund of ₺${targetOrder.total.toFixed(2)} for order from ${targetOrder.restaurant.name} has been processed.`,
          data: { orderId: id, type: 'refund', refundId: stripeRefundId, url: `/tracking/${id}` },
          region: targetOrder.restaurant.city,
        },
      });

      return updated;
    });

    await createAuditLog({
      action: 'ORDER_REFUNDED',
      adminId: ctx.adminId,
      targetId: id,
      targetType: 'ORDER',
      details: {
        orderNumber: refundedOrder.orderNumber,
        total: refundedOrder.total,
        stripeRefundId,
        customerName: targetOrder.customer.name,
        restaurantName: targetOrder.restaurant.name,
      },
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      refundId: stripeRefundId,
      message: `Refund of ₺${targetOrder.total.toFixed(2)} processed`,
      order: refundedOrder,
    });
  } catch (error) {
    console.error('[Admin POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Action failed' }, { status: 500 });
  }
}
