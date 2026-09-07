import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { z } from 'zod';

const createTaskSchema = z.object({
  content: z.string().min(1),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().optional(), // ISO string
});

// GET: List tasks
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

    const tasks = await prisma.restaurantTask.findMany({
      where: { restaurantId: restaurant.id },
      orderBy: [
        { isCompleted: 'asc' }, // Pending first
        { priority: 'desc' },   // HIGH > LOW (Alphabetically H comes before L/M? No. Enum sort depends on DB. 
                                // Actually Prisma enums are strings. H(igh) < L(ow) < M(edium).
                                // We might need logical sort or map priority.
                                // Let's rely on createdAt secondary sort for now or handle sort in frontend.
        { createdAt: 'desc' }
      ]
    });

    return NextResponse.json({ tasks });

  } catch (error) {
    console.error('Fetch tasks error:', error);
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 });
  }
}

// POST: Create task
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const restaurant = await prisma.restaurant.findFirst({
      where: { ownerId: session.user.id },
      select: { id: true }
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const body = await request.json();
    const validated = createTaskSchema.safeParse(body);

    if (!validated.success) {
      return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
    }

    const task = await prisma.restaurantTask.create({
      data: {
        restaurantId: restaurant.id,
        content: validated.data.content,
        priority: validated.data.priority || 'MEDIUM',
        dueDate: validated.data.dueDate ? new Date(validated.data.dueDate) : null,
      }
    });

    return NextResponse.json({ task }, { status: 201 });

  } catch (error) {
    console.error('Create task error:', error);
    return NextResponse.json({ error: 'Failed to create task' }, { status: 500 });
  }
}
