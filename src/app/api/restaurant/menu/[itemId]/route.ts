import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const updateMenuItemSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().min(10).optional(),
  price: z.number().min(0.01).optional(),
  category: z.string().min(1).optional(),
  imageUrl: z.string().optional().nullable().or(z.literal('')),
  ingredients: z.string().optional().nullable().or(z.literal('')),
  nutritionInfo: z.string().optional().nullable().or(z.literal('')),
  maxDailyQuantity: z.number().optional().nullable(),
  isAvailable: z.boolean().optional(),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { itemId } = await params;
    const body = await request.json();
    const validated = updateMenuItemSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    // Verify ownership
    const menuItem = await prisma.menuItem.findUnique({
      where: { id: itemId },
      include: { restaurant: true },
    });

    if (!menuItem) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    if (menuItem.restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    // Handle nullable maxDailyQuantity logic if passing explicitly null/undefined in body requires care?
    // zod .nullable() allows null. 
    // Prisma update should handle it.

    // Sanitize data (convert empty strings to null)
    // Sanitize data (convert empty strings to null)
    const { category: categoryName, ...otherData } = validated.data;
    const dataToUpdate: any = { ...otherData };
    
    // Use category string directly
    if (categoryName) {
       dataToUpdate.category = categoryName;
    }
    
    // Explicit null handling
    const validatedData = validated.data as any; 
    if (validatedData.imageUrl === '') dataToUpdate.imageUrl = null;
    if (validatedData.ingredients === '') dataToUpdate.ingredients = null;
    if (validatedData.nutritionInfo === '') dataToUpdate.nutritionInfo = null;

    const updatedItem = await prisma.menuItem.update({
      where: { id: itemId },
      data: dataToUpdate,
    });

    return NextResponse.json({ menuItem: updatedItem });

  } catch (error) {
    console.error('Update menu item error:', error);
    return NextResponse.json({ error: 'Failed to update menu item' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { itemId } = await params;

    // Verify ownership
    const menuItem = await prisma.menuItem.findUnique({
      where: { id: itemId },
      include: { restaurant: true },
    });

    if (!menuItem) {
      return NextResponse.json({ error: 'Menu item not found' }, { status: 404 });
    }

    if (menuItem.restaurant.ownerId !== session.user.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    await prisma.menuItem.delete({
      where: { id: itemId },
    });

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error('Delete menu item error:', error);
    return NextResponse.json({ error: 'Failed to delete menu item' }, { status: 500 });
  }
}
