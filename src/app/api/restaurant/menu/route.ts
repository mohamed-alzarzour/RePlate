import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const createMenuItemSchema = z.object({
  name: z.string().min(2),
  description: z.string().min(10),
  price: z.number().min(0.01),
  category: z.string().min(1),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  ingredients: z.string().optional().nullable().or(z.literal('')),
  nutritionInfo: z.string().optional().nullable().or(z.literal('')),
  maxDailyQuantity: z.number().optional().nullable(),
  restaurantId: z.string(),
});

export async function POST(request: NextRequest) {
  console.log('API Hit: POST /api/restaurant/menu');
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body;
    try {
      body = await request.json();
      console.log('Received body:', body);
    } catch (e) {
      console.error('Failed to parse request body:', e);
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const validated = createMenuItemSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { restaurantId, ...data } = validated.data;

    // Verify ownership
    const restaurant = await prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });

    if (!restaurant || restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Restaurant not found or unauthorized' }, { status: 403 });
    }

    // 2. Create Menu Item with scalar category
    const menuItem = await prisma.menuItem.create({
      data: {
        name: data.name,
        description: data.description,
        price: data.price,
        category: data.category,
        imageUrl: data.imageUrl || null,
        ingredients: data.ingredients || null,
        nutritionInfo: data.nutritionInfo || null,
        maxDailyQuantity: data.maxDailyQuantity,
        restaurantId,
        isAvailable: true,
        approvalStatus: 'PENDING',
        isVisible: false
      },
    });

    // Create Modification Request for New Item
    await prisma.modificationRequest.create({
        data: {
            restaurantId,
            type: 'NEW_MENU_ITEM',
            data: data, // Store the item details as proposed data
            targetCity: restaurant.city, 
            relatedMenuItemId: menuItem.id,
            status: 'PENDING'
        }
    });

    return NextResponse.json({ menuItem }, { status: 201 });

  } catch (error) {
    console.error('Create menu item error details:', error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: 'Failed to create menu item', details: errorMessage }, { status: 500 });
  }
}
