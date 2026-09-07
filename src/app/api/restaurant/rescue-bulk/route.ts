import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { items, restaurantId } = await request.json();

    if (!items || !Array.isArray(items) || !restaurantId) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
    }

    // Verify ownership
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });

    if (!restaurant || restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    // Process bulk updates in transaction
    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const { menuItemId, enabled, discount, quantity } = item;
        
        // Get original item price and max limit
        const menuItem = await tx.menuItem.findUnique({
          where: { id: menuItemId },
          select: { price: true, maxDailyQuantity: true }
        });

        if (!menuItem) continue;

        // Validation: Rescue quantity cannot exceed max daily limit
        if (enabled && typeof quantity === 'number' && menuItem.maxDailyQuantity && quantity > menuItem.maxDailyQuantity) {
            throw new Error(`Rescue quantity for item ${menuItemId} cannot exceed the maximum daily stock limit of ${menuItem.maxDailyQuantity}`);
        }

        if (!menuItem) continue;

        if (enabled) {
            // Upsert rescue item
            const listingDate = new Date();
            listingDate.setHours(0, 0, 0, 0); // Normalize to start of day

            // Set rescue window (9 PM - 2 AM next day)
            const startTime = new Date();
            startTime.setHours(21, 0, 0, 0);
            
            const endTime = new Date(startTime);
            endTime.setHours(startTime.getHours() + 5); // 2 AM

            const rescuePrice = menuItem.price * (1 - discount / 100);

            // Check if rescue item already exists for this menuItem
             const existingRescueItem = await tx.nightlyRescueItem.findFirst({
                where: { menuItemId: menuItemId }
            });

            if (existingRescueItem) {
                 await tx.nightlyRescueItem.update({
                    where: { id: existingRescueItem.id },
                    data: {
                        discountPercent: discount,
                        rescuePrice: rescuePrice,
                        quantityAvailable: quantity || 999,
                        status: 'SCHEDULED'
                    }
                });
            } else {
                 await tx.nightlyRescueItem.create({
                    data: {
                        restaurantId,
                        menuItemId,
                        originalPrice: menuItem.price,
                        rescuePrice: rescuePrice,
                        discountPercent: discount,
                        quantityAvailable: quantity || 999,
                        listingDate: listingDate,
                        listingStartTime: startTime,
                        listingEndTime: endTime,
                        pickupWindowStart: startTime,
                        pickupWindowEnd: endTime,
                        reason: 'END_OF_DAY',
                        status: 'SCHEDULED'
                    }
                });
            }
        }
      }
      
      // Update restaurant rescue active status if needed
      await tx.restaurant.update({
        where: { id: restaurantId },
        data: { isRescueActive: true } // Assuming setting up bulk rescue implies active participation
      });
    });

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Bulk rescue update error:', error);
    const message = error instanceof Error ? error.message : 'Internal server error';
    if (message.includes('stock limit')) {
        return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
