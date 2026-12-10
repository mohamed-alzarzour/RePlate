// API Route: GET /api/rescue/impact - Platform & Personal Sustainability Impact Metrics
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { computeRescueImpact } from '@/lib/rescue-utils';

export async function GET() {
  try {
    const session = await auth();
    const now = new Date();

    const [allClaims, participatingRestaurants, activeListings] = await Promise.all([
      prisma.nightlyRescueClaim.findMany({
        where: { status: { in: ['CONFIRMED', 'PICKED_UP'] } },
        select: {
          userId: true,
          quantity: true,
          rescueItem: {
            select: {
              originalPrice: true,
              rescuePrice: true,
              estimatedWasteSaved: true,
              estimatedCO2Saved: true,
            },
          },
        },
      }),
      prisma.restaurant.count({
        where: { isActive: true, isApproved: true, acceptsRescue: true },
      }),
      prisma.nightlyRescueItem.count({
        where: {
          status: 'ACTIVE',
          listingEndTime: { gt: now },
          restaurant: {
            isActive: true,
            isApproved: true,
            OR: [{ closedEarlyUntil: null }, { closedEarlyUntil: { lte: now } }],
          },
        },
      }),
    ]);

    const platformInputs = allClaims.map((c) => ({
      quantity: c.quantity,
      originalPrice: c.rescueItem.originalPrice,
      rescuePrice: c.rescueItem.rescuePrice,
      estimatedWasteSaved: c.rescueItem.estimatedWasteSaved,
      estimatedCO2Saved: c.rescueItem.estimatedCO2Saved,
    }));

    const platformStats = computeRescueImpact(platformInputs);

    let personalStats = null;
    if (session?.user?.id) {
      const userClaims = allClaims
        .filter((c) => c.userId === session.user.id)
        .map((c) => ({
          quantity: c.quantity,
          originalPrice: c.rescueItem.originalPrice,
          rescuePrice: c.rescueItem.rescuePrice,
          estimatedWasteSaved: c.rescueItem.estimatedWasteSaved,
          estimatedCO2Saved: c.rescueItem.estimatedCO2Saved,
        }));
      personalStats = computeRescueImpact(userClaims);
    }

    return NextResponse.json({
      success: true,
      platform: {
        ...platformStats,
        participatingRestaurants,
        activeListings,
      },
      personal: personalStats,
    });
  } catch (error) {
    console.error('[RescueImpact GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json(
      { success: false, error: 'Failed to load sustainability impact metrics' },
      { status: 500 }
    );
  }
}
