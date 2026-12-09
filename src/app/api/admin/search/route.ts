// Admin Global Search API - Search Users, Restaurants, Orders (jurisdiction-scoped)
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  requireAdmin,
  buildScopedUserWhere,
  buildScopedRestaurantWhere,
  buildScopedOrderWhere,
} from '@/lib/admin-auth';
import { andWhere } from '@/lib/admin-jurisdiction';

export async function GET(request: NextRequest) {
  try {
    const authRes = await requireAdmin();
    if (!authRes.ok) {
      return NextResponse.json({ error: authRes.error }, { status: authRes.status });
    }
    const { ctx } = authRes;

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim();

    if (!query || query.length < 2 || query.length > 100) {
      return NextResponse.json(
        { error: 'Query must be between 2 and 100 characters' },
        { status: 400 }
      );
    }

    const userScope = buildScopedUserWhere(ctx);
    const restaurantScope = buildScopedRestaurantWhere(ctx);
    const orderScope = buildScopedOrderWhere(ctx);

    const [users, restaurants, orders] = await Promise.all([
      prisma.user.findMany({
        where: andWhere(
          {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
              { id: query },
            ],
          },
          userScope
        ),
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          avatar: true,
          createdAt: true,
        },
        take: 5,
      }),

      prisma.restaurant.findMany({
        where: andWhere(
          {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { slug: { contains: query, mode: 'insensitive' } },
              { city: { contains: query, mode: 'insensitive' } },
              { id: query },
            ],
          },
          restaurantScope
        ),
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          isActive: true,
          isApproved: true,
          rating: true,
        },
        take: 5,
      }),

      prisma.order.findMany({
        where: andWhere(
          {
            OR: [
              { id: { contains: query, mode: 'insensitive' } },
              { orderNumber: { contains: query, mode: 'insensitive' } },
              { customer: { name: { contains: query, mode: 'insensitive' } } },
              { customer: { email: { contains: query, mode: 'insensitive' } } },
            ],
          },
          orderScope
        ),
        include: {
          customer: { select: { name: true, email: true } },
          restaurant: { select: { name: true, city: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    return NextResponse.json({
      results: {
        users: users.map((u) => ({ ...u, type: 'user' })),
        restaurants: restaurants.map((r) => ({ ...r, type: 'restaurant' })),
        orders: orders.map((o) => ({ ...o, type: 'order' })),
      },
      total: users.length + restaurants.length + orders.length,
    });
  } catch (error) {
    console.error('[AdminSearch GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
