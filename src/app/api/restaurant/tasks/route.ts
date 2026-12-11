// API Route: GET / POST /api/restaurant/tasks (multi-restaurant scoped)
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { getClientIP } from '@/lib/auditLog';
import { recordPortalActivity } from '@/lib/portal-activity-log';

const createTaskSchema = z.object({
  restaurantId: z.string().optional(),
  content: z.string().trim().min(1, 'Task content is required').max(300),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
  dueDate: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const requestedRestaurantId = request.nextUrl.searchParams.get('restaurantId') || undefined;
    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
        ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
      },
      select: { id: true },
    });

    if (!restaurant) {
      return NextResponse.json({ tasks: [] });
    }

    const tasks = await prisma.restaurantTask.findMany({
      where: { restaurantId: restaurant.id },
      orderBy: [{ isCompleted: 'asc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ tasks });
  } catch (error) {
    console.error('[RestaurantTasks GET] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to fetch tasks' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const validated = createTaskSchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const restaurant = await prisma.restaurant.findFirst({
      where: {
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
        ...(validated.data.restaurantId ? { id: validated.data.restaurantId } : {}),
      },
      select: { id: true, city: true, name: true },
    });

    if (!restaurant) {
      return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
    }

    const task = await prisma.restaurantTask.create({
      data: {
        restaurantId: restaurant.id,
        content: validated.data.content,
        priority: validated.data.priority || 'MEDIUM',
        dueDate: validated.data.dueDate ? new Date(validated.data.dueDate) : null,
      },
    });

    if (session.user.role === 'RESTAURANT_OWNER') {
      await recordPortalActivity({
        actorId: session.user.id,
        actorRole: 'RESTAURANT_OWNER',
        action: 'PARTNER_TASK_CREATED',
        summary: `Created kitchen task "${task.content}" (Priority: ${task.priority}${task.dueDate ? `, due ${task.dueDate.toISOString().slice(0, 10)}` : ''})`,
        restaurantId: restaurant.id,
        city: restaurant.city,
        metadata: {
          taskId: task.id,
          content: task.content,
          priority: task.priority,
          dueDate: task.dueDate ? task.dueDate.toISOString() : null,
        },
        ipAddress: getClientIP(request),
      });
    }

    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error('[RestaurantTasks POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to create task' }, { status: 500 });
  }
}
