import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { canAccessRegion } from '@/lib/admin-jurisdiction';

const updateTaskSchema = z.object({
  isCompleted: z.boolean(),
});

async function authorizeTaskAccess(taskId: string, userId: string, role: string) {
  const task = await prisma.restaurantTask.findUnique({
    where: { id: taskId },
    include: {
      restaurant: { select: { ownerId: true, city: true } },
    },
  });

  if (!task) {
    return { status: 404 as const, error: 'Task not found' };
  }

  if (role === 'ADMIN') {
    const admin = await prisma.user.findUnique({
      where: { id: userId },
      select: { adminJurisdiction: true },
    });
    if (canAccessRegion(admin?.adminJurisdiction, task.restaurant.city)) {
      return { status: 200 as const, task };
    }
    return { status: 403 as const, error: 'Forbidden' };
  }

  if (role !== 'RESTAURANT_OWNER' || task.restaurant.ownerId !== userId) {
    return { status: 403 as const, error: 'Forbidden' };
  }

  return { status: 200 as const, task };
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { taskId } = await params;
    const access = await authorizeTaskAccess(taskId, session.user.id, session.user.role);
    if (access.status !== 200) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid task payload' }, { status: 400 });
    }

    const task = await prisma.restaurantTask.update({
      where: { id: taskId },
      data: { isCompleted: parsed.data.isCompleted },
    });

    return NextResponse.json({ task });
  } catch (error) {
    console.error('[Tasks PUT] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to update task' }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { taskId } = await params;
    const access = await authorizeTaskAccess(taskId, session.user.id, session.user.role);
    if (access.status !== 200) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    await prisma.restaurantTask.delete({
      where: { id: taskId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[Tasks DELETE] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to delete task' }, { status: 500 });
  }
}
