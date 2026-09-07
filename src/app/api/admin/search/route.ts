// Admin Global Search API - Search Users, Restaurants, Orders
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    
    if (!session?.user?.id || session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q')?.trim();

    if (!query || query.length < 2) {
      return NextResponse.json({ error: 'Query must be at least 2 characters' }, { status: 400 });
    }

    // Search in parallel
    const [users, restaurants, orders] = await Promise.all([
      // Search users
      prisma.user.findMany({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { email: { contains: query, mode: 'insensitive' } },
            { id: query },
          ],
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          avatar: true,
          createdAt: true,
        },
        take: 5,
      }),

      // Search restaurants
      prisma.restaurant.findMany({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { id: query },
          ],
        },
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          isApproved: true,
          rating: true,
        },
        take: 5,
      }),

      // Search orders by ID
      prisma.order.findMany({
        where: {
          OR: [
            { id: { contains: query, mode: 'insensitive' } },
          ],
        },
        include: {
          customer: {
            select: { name: true },
          },
          restaurant: {
            select: { name: true },
          },
        },
        take: 5,
      }),
    ]);

    return NextResponse.json({
      results: {
        users: users.map(u => ({ ...u, type: 'user' })),
        restaurants: restaurants.map(r => ({ ...r, type: 'restaurant' })),
        orders: orders.map(o => ({ ...o, type: 'order' })),
      },
      total: users.length + restaurants.length + orders.length,
    });

  } catch (error) {
    console.error('Global search error:', error);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
