import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { startOfDay, endOfDay, subDays, format, getHours } from 'date-fns';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get restaurant
    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
      select: { id: true }
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const restaurantId = restaurant.id;
    
    // Parse Date Range
    const { searchParams } = new URL(request.url);
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');

    const to = toParam ? endOfDay(new Date(toParam)) : endOfDay(new Date());
    const from = fromParam ? startOfDay(new Date(fromParam)) : subDays(to, 30);

    // =========================================================================
    // 1. Fetch Core Data
    // =========================================================================
    
    // Fetch Orders in range (Authorized & Not Cancelled for revenue)
    const orders = await prisma.order.findMany({
      where: {
        restaurantId,
        createdAt: { gte: from, lte: to },
        status: { not: 'CANCELLED' }
      },
      include: {
        items: true,
        statusHistory: true
      }
    });

    // Fetch All Orders (including cancelled) for count metrics
    const allOrders = await prisma.order.findMany({
      where: {
        restaurantId,
        createdAt: { gte: from, lte: to },
      },
      select: { status: true, isRescueOrder: true }
    });

    // Fetch Rescue Items listed in range
    const rescueListings = await prisma.nightlyRescueItem.count({
        where: {
            restaurantId,
            createdAt: { gte: from, lte: to }
        }
    });

    // =========================================================================
    // 2. Compute Aggregates
    // =========================================================================

    // --- Financials ---
    // Gross = Subtotal, Net = Total (after discount/fees)
    const grossRevenue = orders.reduce((sum, o) => sum + o.subtotal, 0);
    const netRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const totalOrders = orders.length;

    // --- Rescue Performance ---
    const rescueSold = allOrders.filter(o => o.isRescueOrder && o.status !== 'CANCELLED').length;
    // Efficiency = Sold / Listed (Note: Listed count might be lower than sold if listed previously? 
    // Just use count in period for approximation or ratio of rescue orders vs total orders?)
    // User asked: "Count of items sold via Rescue vs Total Items listed"
    // We fetched `rescueListings`. `rescueSold` is orders. Rescue Items sold count:
    const rescueItemsSold = orders.reduce((sum, o) => 
        sum + o.items.filter(i => i.nightlyRescueItemId).reduce((qSum, i) => qSum + i.quantity, 0)
    , 0);

    const rescueEfficiency = {
        listed: rescueListings,
        sold: rescueItemsSold,
        rate: rescueListings > 0 ? (rescueItemsSold / rescueListings) * 100 : 0
    };

    // --- Item Performance ---
    const itemMap = new Map<string, { name: string; revenue: number; quantity: number }>();

    orders.forEach(order => {
        order.items.forEach(item => {
            const current = itemMap.get(item.name) || { name: item.name, revenue: 0, quantity: 0 };
            current.revenue += item.totalPrice;
            current.quantity += item.quantity;
            itemMap.set(item.name, current);
        });
    });

    const itemsArray = Array.from(itemMap.values());
    const topByRevenue = [...itemsArray].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    const topByQuantity = [...itemsArray].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

    // --- Peak Times (Heatmap) ---
    const ordersByHour = new Array(24).fill(0);
    orders.forEach(order => {
        const hour = getHours(new Date(order.createdAt));
        ordersByHour[hour]++;
    });

    const peakTimes = ordersByHour.map((count, hour) => ({
        hour: `${hour}:00`,
        orders: count
    }));

    // --- Prep Time ---
    // Avg time between CONFIRMED and READY_FOR_PICKUP
    let totalPrepTime = 0;
    let prepCount = 0;

    orders.forEach(order => {
        const confirmed = order.statusHistory.find(h => h.status === 'CONFIRMED')?.createdAt;
        const ready = order.statusHistory.find(h => h.status === 'READY_FOR_PICKUP')?.createdAt;

        if (confirmed && ready) {
            const diff = (new Date(ready).getTime() - new Date(confirmed).getTime()) / (1000 * 60); // minutes
            if (diff > 0 && diff < 300) { // Filter outliers > 5 hours
                totalPrepTime += diff;
                prepCount++;
            }
        }
    });

    const avgPrepTime = prepCount > 0 ? Math.round(totalPrepTime / prepCount) : 0;

    // --- Trend Data ---
    const trendMap = new Map<string, { revenue: number, orders: number }>();
    
    // Fill all days in range
    let curr = new Date(from);
    while (curr <= to) {
        trendMap.set(curr.toISOString().split('T')[0], { revenue: 0, orders: 0 });
        curr.setDate(curr.getDate() + 1);
    }

    orders.forEach(order => {
        const date = order.createdAt.toISOString().split('T')[0];
        const current = trendMap.get(date) || { revenue: 0, orders: 0 };
        current.revenue += order.total;
        current.orders += 1;
        trendMap.set(date, current);
    });

    const trend = Array.from(trendMap.entries()).map(([date, data]) => ({
        date,
        revenue: data.revenue,
        orders: data.orders
    }));


    return NextResponse.json({
        period: { from, to },
        sales: { gross: grossRevenue, net: netRevenue, count: totalOrders },
        rescue: rescueEfficiency,
        topItems: { byRevenue: topByRevenue, byQuantity: topByQuantity },
        peakTimes,
        avgPrepTime,
        trend,
        cancelledCount: allOrders.filter(o => o.status === 'CANCELLED').length
    });

  } catch (error) {
    console.error('Analytics error:', error);
    return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
  }
}
