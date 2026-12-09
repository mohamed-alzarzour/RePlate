// Admin Courier Detail API - City-scoped courier delivery history & combined activity logs
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { requireAdmin, canAdminAccessCity } from '@/lib/admin-auth';

interface CourierActivityLogEntry {
  id: string;
  category: 'DELIVERY_EVENT' | 'GPS_HEARTBEAT' | 'ACCOUNT_AUDIT';
  title: string;
  description: string;
  orderNumber?: string | null;
  status?: string | null;
  city?: string | null;
  timestamp: string;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { id: courierId } = await params;

    const courier = await prisma.user.findUnique({
      where: { id: courierId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        courierProfile: {
          select: {
            city: true,
            vehicleType: true,
            licensePlate: true,
            isAvailable: true,
            currentLatitude: true,
            currentLongitude: true,
            lastLocationAt: true,
            totalDeliveries: true,
            rating: true,
          },
        },
        addresses: {
          where: { isActive: true },
          select: { city: true },
          take: 3,
        },
      },
    });

    if (!courier || courier.role !== 'COURIER') {
      return NextResponse.json({ error: 'Courier not found' }, { status: 404 });
    }

    const orders = await prisma.order.findMany({
      where: { courierId },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        items: {
          select: {
            id: true,
            name: true,
            quantity: true,
          },
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            status: true,
            note: true,
            changedBy: true,
            createdAt: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });

    const knownCities = Array.from(
      new Set(
        [
          courier.courierProfile?.city,
          ...courier.addresses.map((a) => a.city),
          ...orders.map((o) => o.restaurant.city),
          ...orders.map((o) => o.deliveryCity),
        ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      )
    );

    const hasAccess =
      ctx.isGlobal ||
      (knownCities.length > 0 && knownCities.some((city) => canAdminAccessCity(ctx, city)));

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Forbidden — This courier operates outside your city jurisdiction' },
        { status: 403 }
      );
    }

    const scopedOrders = ctx.isGlobal
      ? orders
      : orders.filter(
          (o) =>
            canAdminAccessCity(ctx, o.restaurant.city) ||
            (o.deliveryCity && canAdminAccessCity(ctx, o.deliveryCity))
        );

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        targetId: courierId,
        targetType: 'USER',
      },
      include: {
        admin: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    let deliveredCount = 0;
    let notDeliveredCount = 0;
    let activeCount = 0;
    let totalDeliveryFeesEarned = 0;
    let totalTipsEarned = 0;

    const activityLogs: CourierActivityLogEntry[] = [];

    const deliveries = scopedOrders.map((order) => {
      const isDelivered = order.status === 'DELIVERED';
      const isNotDelivered = order.status === 'CANCELLED' || order.status === 'REFUNDED';
      if (isDelivered) {
        deliveredCount += 1;
        totalDeliveryFeesEarned += order.deliveryFee || 0;
        totalTipsEarned += order.tip || 0;
      } else if (isNotDelivered) {
        notDeliveredCount += 1;
      } else {
        activeCount += 1;
      }

      for (const hist of order.statusHistory || []) {
        activityLogs.push({
          id: hist.id,
          category: 'DELIVERY_EVENT',
          title: `Order #${order.orderNumber} → ${hist.status.replace(/_/g, ' ')}`,
          description:
            hist.note ||
            `${order.restaurant.name} (${order.restaurant.city}) — ${order.customer.name}`,
          orderNumber: order.orderNumber,
          status: hist.status,
          city: order.restaurant.city,
          timestamp: hist.createdAt.toISOString(),
        });
      }

      return {
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        outcome: isDelivered
          ? ('DELIVERED' as const)
          : isNotDelivered
            ? ('NOT_DELIVERED' as const)
            : ('IN_PROGRESS' as const),
        total: order.total,
        deliveryFee: order.deliveryFee,
        tip: order.tip,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        deliveryAddress: order.deliveryAddress,
        deliveryCity: order.deliveryCity || order.restaurant.city,
        cancellationReason: order.cancellationReason,
        createdAt: order.createdAt.toISOString(),
        actualPickupTime: order.actualPickupTime ? order.actualPickupTime.toISOString() : null,
        actualDeliveryTime: order.actualDeliveryTime ? order.actualDeliveryTime.toISOString() : null,
        cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
        restaurant: order.restaurant,
        customer: order.customer,
        items: order.items,
      };
    });

    if (courier.courierProfile?.lastLocationAt) {
      activityLogs.push({
        id: `gps-${courier.id}`,
        category: 'GPS_HEARTBEAT',
        title: courier.courierProfile.isAvailable
          ? 'GPS Heartbeat (Online)'
          : 'Last Known GPS Position (Offline)',
        description:
          courier.courierProfile.currentLatitude !== null &&
          courier.courierProfile.currentLongitude !== null
            ? `Coordinates: ${courier.courierProfile.currentLatitude.toFixed(5)}, ${courier.courierProfile.currentLongitude.toFixed(5)}`
            : 'Location status updated',
        city: courier.courierProfile.city || knownCities[0] || null,
        timestamp: courier.courierProfile.lastLocationAt.toISOString(),
      });
    }

    for (const log of auditLogs) {
      activityLogs.push({
        id: log.id,
        category: 'ACCOUNT_AUDIT',
        title: log.action.replace(/_/g, ' '),
        description: `By ${log.admin.name} (${log.admin.email})`,
        timestamp: log.createdAt.toISOString(),
      });
    }

    activityLogs.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    const terminalTotal = deliveredCount + notDeliveredCount;
    const successRatePercent =
      terminalTotal > 0 ? Math.round((deliveredCount / terminalTotal) * 100) : 100;

    return NextResponse.json({
      courier: {
        id: courier.id,
        name: courier.name,
        email: courier.email,
        phone: courier.phone,
        isActive: courier.isActive,
        lastLoginAt: courier.lastLoginAt ? courier.lastLoginAt.toISOString() : null,
        createdAt: courier.createdAt.toISOString(),
        city: courier.courierProfile?.city || knownCities[0] || null,
        citiesOperated: knownCities,
        vehicleType: courier.courierProfile?.vehicleType || 'MOTORCYCLE',
        licensePlate: courier.courierProfile?.licensePlate || null,
        isAvailable: Boolean(courier.courierProfile?.isAvailable),
        currentLatitude: courier.courierProfile?.currentLatitude ?? null,
        currentLongitude: courier.courierProfile?.currentLongitude ?? null,
        lastLocationAt: courier.courierProfile?.lastLocationAt
          ? courier.courierProfile.lastLocationAt.toISOString()
          : null,
        rating: courier.courierProfile?.rating ?? 5.0,
      },
      stats: {
        activeCount,
        deliveredCount,
        notDeliveredCount,
        successRatePercent,
        totalDeliveryFeesEarned: Math.round(totalDeliveryFeesEarned * 100) / 100,
        totalTipsEarned: Math.round(totalTipsEarned * 100) / 100,
      },
      deliveries,
      activityLogs,
    });
  } catch (error) {
    console.error('[AdminCourierDetail GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to load courier details' }, { status: 500 });
  }
}
