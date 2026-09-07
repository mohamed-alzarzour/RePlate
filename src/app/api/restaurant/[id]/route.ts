// API Route: Get restaurant by ID or slug
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Try to find by ID first, then by slug
    let restaurant = await prisma.restaurant.findUnique({
      where: { id },
      include: {
        menuItems: {
          where: { isAvailable: true },
          orderBy: { category: 'asc' },
        },
        nightlyRescueItems: {
          where: {
            status: 'ACTIVE',
            quantityAvailable: { gt: 0 },
          },
          include: {
            menuItem: true,
          },
        },
        operatingHours: true,
        owner: {
          select: {
            name: true,
          },
        },
      },
    });

    // If not found by ID, try by slug
    if (!restaurant) {
      restaurant = await prisma.restaurant.findFirst({
        where: { slug: id },
        include: {
          menuItems: {
            where: { isAvailable: true },
            orderBy: { category: 'asc' },
          },
          nightlyRescueItems: {
            where: {
              status: 'ACTIVE',
              quantityAvailable: { gt: 0 },
            },
            include: {
              menuItem: true,
            },
          },
          operatingHours: true,
          owner: {
            select: {
              name: true,
            },
          },
        },
      });
    }

    if (!restaurant) {
      return NextResponse.json(
        { error: 'Restaurant not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({ restaurant });

  } catch (error) {
    console.error('Get restaurant by ID error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch restaurant' },
      { status: 500 }
    );
  }
}
