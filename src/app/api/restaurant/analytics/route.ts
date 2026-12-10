// API Route: GET /api/restaurant/analytics
// Multi-restaurant scoped analytics with DoS date-range guard, real financial payouts, and overview KPIs
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { startOfDay, endOfDay, subDays, getHours, differenceInCalendarDays } from 'date-fns';

const MAX_RANGE_DAYS = 365;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const requestedRestaurantId = searchParams.get('restaurantId') || undefined;

    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
        ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
      },
      select: {
        id: true,
        name: true,
        commissionRate: true,
        rating: true,
        reviewCount: true,
      },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');

    const now = new Date();
    const to = toParam ? endOfDay(new Date(toParam)) : endOfDay(now);
    const from = fromParam ? startOfDay(new Date(fromParam)) : startOfDay(subDays(to, 29));

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return NextResponse.json({ error: 'Invalid date range parameters' }, { status: 400 });
    }
    if (from > to) {
      return NextResponse.json({ error: '`from` date cannot be after `to` date' }, { status: 400 });
    }
    if (differenceInCalendarDays(to, from) > MAX_RANGE_DAYS) {
      return NextResponse.json(
        { error: `Date range cannot exceed ${MAX_RANGE_DAYS} days` },
        { status: 400 }
      );
    }

    const restaurantId = restaurant.id;
    const commissionRate =
      typeof restaurant.commissionRate === 'number' && restaurant.commissionRate >= 0
        ? restaurant.commissionRate
        : 0.15;

    const [orders, allOrders, rescueListings, menuItemCount] = await Promise.all([
      prisma.order.findMany({
        where: {
          restaurantId,
          createdAt: { gte: from, lte: to },
          paymentStatus: { not: 'PROCESSING' },
          status: { notIn: ['CANCELLED', 'REFUNDED'] },
        },
        include: {
          items: true,
          statusHistory: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.order.findMany({
        where: {
          restaurantId,
          createdAt: { gte: from, lte: to },
          paymentStatus: { not: 'PROCESSING' },
        },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          total: true,
          subtotal: true,
          currency: true,
          isRescueOrder: true,
          createdAt: true,
          items: { select: { name: true, quantity: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.nightlyRescueItem.count({
        where: {
          restaurantId,
          createdAt: { gte: from, lte: to },
        },
      }),
      prisma.menuItem.count({
        where: { restaurantId, isAvailable: true },
      }),
    ]);

    // Real financial breakdown + COD (CASH) vs Stripe Card settlement split
    const currency = orders[0]?.currency || allOrders[0]?.currency || 'TRY';
    const grossRevenue = round2(orders.reduce((sum, o) => sum + (o.subtotal || 0), 0));
    const discounts = round2(orders.reduce((sum, o) => sum + (o.discount || 0), 0));
    const deliveryAndTax = round2(
      orders.reduce(
        (sum, o) => sum + (o.deliveryFee || 0) + (o.serviceFee || 0) + (o.tax || 0),
        0
      )
    );
    const tips = round2(orders.reduce((sum, o) => sum + (o.tip || 0), 0));
    const customerTotal = round2(orders.reduce((sum, o) => sum + (o.total || 0), 0));
    const commission = round2(grossRevenue * commissionRate);
    const netPayout = round2(Math.max(0, grossRevenue - discounts - commission));
    const totalOrders = orders.length;

    const codOrders = orders.filter((o) => o.paymentMethod === 'CASH');
    const cardOrders = orders.filter((o) => o.paymentMethod !== 'CASH');
    const codRevenue = round2(codOrders.reduce((s, o) => s + (o.subtotal || 0), 0));
    const codCustomerTotal = round2(codOrders.reduce((s, o) => s + (o.total || 0), 0));
    const codCommissionOwed = round2(codRevenue * commissionRate);
    const cardRevenue = round2(cardOrders.reduce((s, o) => s + (o.subtotal || 0), 0));
    const cardDiscounts = round2(cardOrders.reduce((s, o) => s + (o.discount || 0), 0));
    const cardCustomerTotal = round2(cardOrders.reduce((s, o) => s + (o.total || 0), 0));
    const cardCommission = round2(cardRevenue * commissionRate);
    const cardNetPayout = round2(Math.max(0, cardRevenue - cardDiscounts - cardCommission));
    const netPlatformSettlement = round2(cardNetPayout - codCommissionOwed);

    // Overview KPIs (today & 7-day rolling windows)
    const todayStart = startOfDay(now);
    const weekStart = startOfDay(subDays(now, 6));

    const nonCancelledAll = allOrders.filter(
      (o) => o.status !== 'CANCELLED' && o.status !== 'REFUNDED'
    );
    const todayOrders = nonCancelledAll.filter((o) => new Date(o.createdAt) >= todayStart);
    const weekOrders = nonCancelledAll.filter((o) => new Date(o.createdAt) >= weekStart);
    const pendingOrders = allOrders.filter((o) =>
      ['PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY'].includes(
        o.status
      )
    ).length;
    const completedOrders = allOrders.filter((o) => o.status === 'DELIVERED').length;
    const rescueOrderCount = nonCancelledAll.filter((o) => o.isRescueOrder).length;

    const rescueItemsSold = orders.reduce(
      (sum, o) =>
        sum +
        o.items
          .filter((i) => i.nightlyRescueItemId)
          .reduce((qSum, i) => qSum + i.quantity, 0),
      0
    );

    const rescueEfficiency = {
      listed: rescueListings,
      sold: rescueItemsSold,
      rate: rescueListings > 0 ? Math.min(100, round2((rescueItemsSold / rescueListings) * 100)) : 0,
    };

    // Item performance
    const itemMap = new Map<string, { name: string; revenue: number; quantity: number }>();
    for (const order of orders) {
      for (const item of order.items) {
        const current = itemMap.get(item.name) || { name: item.name, revenue: 0, quantity: 0 };
        current.revenue = round2(current.revenue + item.totalPrice);
        current.quantity += item.quantity;
        itemMap.set(item.name, current);
      }
    }

    const itemsArray = Array.from(itemMap.values());
    const topByRevenue = [...itemsArray].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    const topByQuantity = [...itemsArray].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

    // Peak times
    const ordersByHour = new Array<number>(24).fill(0);
    for (const order of orders) {
      const hour = getHours(new Date(order.createdAt));
      ordersByHour[hour] += 1;
    }
    const peakTimes = ordersByHour.map((count, hour) => ({
      hour: `${String(hour).padStart(2, '0')}:00`,
      orders: count,
    }));

    // Average kitchen prep time (CONFIRMED -> READY_FOR_PICKUP)
    let totalPrepTime = 0;
    let prepCount = 0;
    for (const order of orders) {
      const confirmed = order.statusHistory.find((h) => h.status === 'CONFIRMED')?.createdAt;
      const ready = order.statusHistory.find((h) => h.status === 'READY_FOR_PICKUP')?.createdAt;
      if (confirmed && ready) {
        const diff = (new Date(ready).getTime() - new Date(confirmed).getTime()) / 60000;
        if (diff > 0 && diff < 300) {
          totalPrepTime += diff;
          prepCount += 1;
        }
      }
    }
    const avgPrepTime = prepCount > 0 ? Math.round(totalPrepTime / prepCount) : 0;

    // Daily trend series (bounded by MAX_RANGE_DAYS)
    const trendMap = new Map<string, { revenue: number; netPayout: number; orders: number }>();
    const cursor = new Date(from);
    while (cursor <= to) {
      const key = cursor.toISOString().split('T')[0];
      trendMap.set(key, { revenue: 0, netPayout: 0, orders: 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    for (const order of orders) {
      const dateKey = new Date(order.createdAt).toISOString().split('T')[0];
      const current = trendMap.get(dateKey) || { revenue: 0, netPayout: 0, orders: 0 };
      const orderGross = order.subtotal || 0;
      const orderNet = Math.max(0, orderGross - (order.discount || 0) - orderGross * commissionRate);
      current.revenue = round2(current.revenue + orderGross);
      current.netPayout = round2(current.netPayout + orderNet);
      current.orders += 1;
      trendMap.set(dateKey, current);
    }

    const trend = Array.from(trendMap.entries()).map(([date, vals]) => ({
      date,
      revenue: vals.revenue,
      netPayout: vals.netPayout,
      orders: vals.orders,
    }));

    const recentOrders = allOrders.slice(0, 8).map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      total: o.total,
      createdAt: new Date(o.createdAt).toISOString(),
      isRescueOrder: o.isRescueOrder,
      items: o.items,
    }));

    return NextResponse.json({
      period: { from: from.toISOString(), to: to.toISOString() },
      currency,
      sales: {
        gross: grossRevenue,
        net: netPayout,
        netPayout,
        commission,
        commissionRate,
        discounts,
        deliveryAndTax,
        tips,
        customerTotal,
        count: totalOrders,
        codRevenue,
        codCustomerTotal,
        codOrdersCount: codOrders.length,
        codCommissionOwed,
        cardRevenue,
        cardCustomerTotal,
        cardOrdersCount: cardOrders.length,
        cardNetPayout,
        netPlatformSettlement,
      },
      rescue: rescueEfficiency,
      topItems: { byRevenue: topByRevenue, byQuantity: topByQuantity },
      peakTimes,
      avgPrepTime,
      trend,
      cancelledCount: allOrders.filter((o) => o.status === 'CANCELLED').length,
      stats: {
        orders: {
          total: allOrders.length,
          today: todayOrders.length,
          week: weekOrders.length,
          pending: pendingOrders,
          completed: completedOrders,
          rescue: rescueOrderCount,
        },
        revenue: {
          total: grossRevenue,
          netPayout,
          today: round2(todayOrders.reduce((s, o) => s + (o.subtotal || o.total || 0), 0)),
          week: round2(weekOrders.reduce((s, o) => s + (o.subtotal || o.total || 0), 0)),
        },
        menu: {
          itemCount: menuItemCount,
        },
        reviews: {
          average: restaurant.rating || 0,
          count: restaurant.reviewCount || 0,
        },
      },
      recentOrders,
    });
  } catch (error) {
    console.error('[RestaurantAnalytics GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
