// Admin API Routes - All actions are logged to immutable audit log
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { createAuditLog, getClientIP } from '@/lib/auditLog';

// GET: Fetch admin dashboard data
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // REGIONAL ARCHITECTURE LOGIC
    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { adminJurisdiction: true }
    });
    const adminJurisdiction = adminUser?.adminJurisdiction || [];

    const allAdmins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      select: { adminJurisdiction: true }
    });
    const allCoveredRegions = Array.from(new Set(allAdmins.flatMap(a => a.adminJurisdiction)));

    // Filters for different entities
    const restaurantRegionFilter = adminJurisdiction.length > 0 ? {
      OR: [
        { city: { in: adminJurisdiction } },
        { city: { notIn: allCoveredRegions } }
      ]
    } : {};

    const orderRegionFilter = adminJurisdiction.length > 0 ? {
      OR: [
        { deliveryCity: { in: adminJurisdiction } },
        { deliveryCity: { notIn: allCoveredRegions } },
      ]
    } : {};

    const { searchParams } = new URL(request.url);
    const tab = searchParams.get('tab') || 'pending';

    switch (tab) {
      case 'pending':
        // Fetch pending restaurant approvals
        const pendingRestaurants = await prisma.restaurant.findMany({
          where: { isApproved: false },
          include: {
            owner: {
              select: { id: true, name: true, email: true },
            },
            _count: {
              select: { menuItems: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return NextResponse.json({ pendingRestaurants });

      case 'orders':
        // Fetch all orders
        const orders = await prisma.order.findMany({
          include: {
            customer: {
              select: { id: true, name: true, email: true },
            },
            restaurant: {
              select: { id: true, name: true },
            },
            items: {
              select: { name: true, quantity: true, totalPrice: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        });
        return NextResponse.json({ orders });

      case 'contacts':
        // Fetch all contacts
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
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              owner: {
                select: { name: true, email: true },
              },
            },
            orderBy: { createdAt: 'desc' },
          }),
        ]);
        return NextResponse.json({ users, restaurants });

      case 'stats':
        // Fetch dashboard stats
        // Get all unique cities from active restaurants to find actual active regions
        const allCities = await prisma.restaurant.findMany({
          where: { isActive: true },
          select: { city: true },
          distinct: ['city']
        });
        const activeRegions = allCities.map(r => r.city).filter(Boolean);
        const uncoveredRegions = activeRegions.filter(region => !allCoveredRegions.includes(region));

        const [
          totalUsers,
          totalRestaurants,
          pendingCount,
          totalOrders,
          totalRevenue,
        ] = await Promise.all([
          prisma.user.count(),
          prisma.restaurant.count(),
          prisma.restaurant.count({ where: { isApproved: false } }),
          prisma.order.count(),
          prisma.order.aggregate({
            where: { paymentStatus: 'COMPLETED' },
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
            adminJurisdiction,
            uncoveredRegions,
          },
        });

      case 'changes':
        // Changes tab fetches from /api/admin/modification-requests directly
        // Return success to avoid "Invalid tab" error from the main fetch
        return NextResponse.json({ success: true });

      default:
        return NextResponse.json({ error: 'Invalid tab' }, { status: 400 });
    }

  } catch (error) {
    console.error('Admin API error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch data' },
      { status: 500 }
    );
  }
}

// POST: Admin actions
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const body = await request.json();
    const { action, id } = body;

    switch (action) {
      case 'approve_restaurant':
        const approvedRestaurant = await prisma.restaurant.update({
          where: { id },
          data: { isApproved: true },
        });
        
        // Log to immutable audit trail
        await createAuditLog({
          action: 'RESTAURANT_APPROVED',
          adminId: session.user.id,
          targetId: id,
          targetType: 'RESTAURANT',
          details: { restaurantName: approvedRestaurant.name },
          ipAddress: getClientIP(request.headers),
        });
        
        return NextResponse.json({ 
          success: true, 
          message: 'Restaurant approved',
          restaurant: approvedRestaurant,
        });

      case 'reject_restaurant':
        const rejectedRestaurant = await prisma.restaurant.update({
          where: { id },
          data: { isApproved: false, isActive: false },
        });
        
        // Log to immutable audit trail
        await createAuditLog({
          action: 'RESTAURANT_REJECTED',
          adminId: session.user.id,
          targetId: id,
          targetType: 'RESTAURANT',
          details: { restaurantName: rejectedRestaurant.name },
          ipAddress: getClientIP(request.headers),
        });
        
        return NextResponse.json({ 
          success: true, 
          message: 'Restaurant rejected',
          restaurant: rejectedRestaurant,
        });

      case 'cancel_order':
        const cancelledOrder = await prisma.order.update({
          where: { id },
          data: { 
            status: 'CANCELLED',
            statusHistory: {
              create: {
                status: 'CANCELLED',
                note: 'Cancelled by admin',
                changedBy: session.user.id,
              },
            },
          },
        });
        
        // Log to immutable audit trail
        await createAuditLog({
          action: 'ORDER_CANCELLED',
          adminId: session.user.id,
          targetId: id,
          targetType: 'ORDER',
          details: { orderNumber: cancelledOrder.orderNumber, total: cancelledOrder.total },
          ipAddress: getClientIP(request.headers),
        });
        
        return NextResponse.json({ 
          success: true, 
          message: 'Order cancelled',
          order: cancelledOrder,
        });


      case 'refund_order':
        // Mock refund workflow — no real payment gateway, just status tracking
        const orderToRefund = await prisma.order.findUnique({
          where: { id },
          include: { customer: { select: { id: true, name: true } }, restaurant: { select: { name: true } } }
        });

        if (!orderToRefund) {
          return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }

        if (orderToRefund.paymentStatus === 'REFUNDED') {
          return NextResponse.json({ error: 'Order already refunded' }, { status: 400 });
        }

        const refundedOrder = await prisma.order.update({
          where: { id },
          data: {
            paymentStatus: 'REFUNDED',
            statusHistory: {
              create: {
                status: orderToRefund.status,
                note: `Refund initiated by admin. Amount: ₺${orderToRefund.total.toFixed(2)} (mock — no real payment processed)`,
                changedBy: session.user.id,
              },
            },
          },
        });

        // Send notification to customer
        await prisma.notification.create({
          data: {
            userId: orderToRefund.customerId,
            type: 'ORDER_UPDATE',
            title: 'Refund Processed',
            message: `Your refund of ₺${orderToRefund.total.toFixed(2)} for order from ${orderToRefund.restaurant.name} has been processed.`,
            data: { orderId: id, type: 'refund' },
            region: orderToRefund.deliveryCity,
          },
        });

        // Log to immutable audit trail
        await createAuditLog({
          action: 'ORDER_REFUNDED',
          adminId: session.user.id,
          targetId: id,
          targetType: 'ORDER',
          details: {
            orderNumber: refundedOrder.orderNumber,
            total: refundedOrder.total,
            customerName: orderToRefund.customer.name,
            restaurantName: orderToRefund.restaurant.name,
            note: 'Mock refund — no real payment gateway',
          },
          ipAddress: getClientIP(request.headers),
        });

        return NextResponse.json({
          success: true,
          message: `Refund of ₺${orderToRefund.total.toFixed(2)} processed (mock)`,
          order: refundedOrder,
        });

      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

  } catch (error) {
    console.error('Admin action error:', error);
    return NextResponse.json(
      { error: 'Action failed' },
      { status: 500 }
    );
  }
}
