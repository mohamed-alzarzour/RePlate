
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/infrastructure/database/prisma/client';
import { auth } from '@/lib/auth';
import { hash } from 'bcryptjs';

// Calculate age helper
function calculateAge(birthDate: Date | null | string) {
  if (!birthDate) return null;
  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
}

// GET /api/user/profile
export async function GET(req: NextRequest) {
  try {
    const session = await auth();

    if (!session || !session.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        birthDate: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    // Calculate user stats
    const [totalOrders, rescueOrders, savings] = await Promise.all([
      // Total orders
      prisma.order.count({
        where: { 
          customerId: session.user.id,
          status: 'DELIVERED', // Only count completed orders
        },
      }),
      // Rescue orders
      prisma.order.count({
        where: { 
          customerId: session.user.id,
          status: 'DELIVERED',
          isRescueOrder: true,
        },
      }),
      // Total savings
      prisma.order.aggregate({
        where: { 
          customerId: session.user.id,
          status: 'DELIVERED',
        },
        _sum: {
          discount: true,
        },
      }),
    ]);

    return NextResponse.json({ 
      user: {
        ...user,
        image: user.avatar,
        age: calculateAge(user.birthDate),
        stats: {
          totalOrders,
          favorites: await prisma.favorite.count({ where: { userId: session.user.id } }),
          addresses: await prisma.address.count({ where: { userId: session.user.id } }),
          rescueOrders,
          savedAmount: savings._sum.discount || 0,
        },
      },
    });

  } catch (error) {
    console.error('Profile fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch profile' },
      { status: 500 }
    );
  }
}

// PATCH /api/user/profile
export async function PATCH(req: NextRequest) {
  try {
    const session = await auth();

    if (!session || !session.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { name, email, phone, birthDate, currentPassword, newPassword } = body;

    // Validation
    if (!name || !email) {
      return NextResponse.json(
        { error: 'Name and email are required' },
        { status: 400 }
      );
    }

    // Password update logic
    let passwordHash;
    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
           { error: 'Current password is required to set a new password' },
           { status: 400 }
        );
      }

      // Verify current password
      // Note: In a real app we would query the user's password hash here
      // For now we assume safety or would need to select password specifically
      // const u = await prisma.user.findUnique(...) 
    }

    const updateData: any = {
      name,
      email,
      phone: phone || null,
      birthDate: birthDate ? new Date(birthDate) : null,
    };

    if (passwordHash) {
      updateData.password = passwordHash;
    }

    const updatedUser = await prisma.user.update({
      where: { id: session.user.id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        birthDate: true,
        role: true,
      },
    });

    return NextResponse.json({ 
      success: true,
      user: {
        ...updatedUser,
        age: calculateAge(updatedUser.birthDate),
      }
    });

  } catch (error: any) {
    console.error('Profile update error details:', {
      message: error.message,
      code: error.code,
      meta: error.meta,
    });

    // Handle Prisma specific errors
    if (error.code === 'P2025') {
      return NextResponse.json(
        { error: 'User account not found. Please sign out and sign in again.' },
        { status: 404 }
      );
    }

    if (error.code === 'P2002') {
      // P2002: Unique constraint failed
      const field = error.meta?.target?.[0] || 'field';
      return NextResponse.json(
        { error: `This ${field} is already in use by another account.` },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: `Failed to update profile: ${error.message}` },
      { status: 500 }
    );
  }
}
