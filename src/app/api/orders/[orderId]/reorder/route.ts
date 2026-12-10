// API Route: POST /api/orders/[orderId]/reorder - Hydrate live available items from a past order
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { orderId } = await params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        restaurant: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            isActive: true,
            isApproved: true,
            deliveryFee: true,
            minimumOrderAmount: true,
          },
        },
        items: {
          select: {
            menuItemId: true,
            name: true,
            quantity: true,
            selectedOptions: true,
            specialInstructions: true,
          },
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.customerId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!order.restaurant.isActive || !order.restaurant.isApproved) {
      return NextResponse.json(
        { error: `${order.restaurant.name} is currently unavailable for ordering.` },
        { status: 400 }
      );
    }

    const menuItemIds = order.items
      .map((i) => i.menuItemId)
      .filter((id): id is string => Boolean(id));

    const liveMenuItems = await prisma.menuItem.findMany({
      where: {
        id: { in: menuItemIds },
        restaurantId: order.restaurant.id,
        isAvailable: true,
        isVisible: true,
        approvalStatus: 'APPROVED',
      },
      select: {
        id: true,
        name: true,
        price: true,
        imageUrl: true,
        maxDailyQuantity: true,
        soldCount: true,
      },
    });

    const liveById = new Map(liveMenuItems.map((m) => [m.id, m]));

    // Revalidate all historical selected option choiceIds against live DB choices so
    // deleted choices are dropped and option prices reflect current menu pricing.
    const historicalChoiceIds = new Set<string>();
    for (const oldItem of order.items) {
      if (Array.isArray(oldItem.selectedOptions)) {
        for (const opt of oldItem.selectedOptions as Array<{ choiceId?: unknown }>) {
          if (opt && typeof opt.choiceId === 'string' && opt.choiceId.trim()) {
            historicalChoiceIds.add(opt.choiceId);
          }
        }
      }
    }

    const choiceDelegate = prisma.menuItemOptionChoice as
      | { findMany?: typeof prisma.menuItemOptionChoice.findMany }
      | undefined;
    const liveChoicesById = new Map<
      string,
      { optionId: string; optionName: string; menuItemId: string; choiceId: string; choiceName: string; priceAdd: number }
    >();
    if (historicalChoiceIds.size > 0 && choiceDelegate?.findMany) {
      const liveChoices = await choiceDelegate.findMany({
        where: {
          id: { in: Array.from(historicalChoiceIds) },
          option: { menuItemId: { in: menuItemIds } },
        },
        include: {
          option: { select: { id: true, name: true, menuItemId: true } },
        },
      });
      if (Array.isArray(liveChoices)) {
        for (const c of liveChoices) {
          liveChoicesById.set(c.id, {
            optionId: c.option.id,
            optionName: c.option.name,
            menuItemId: c.option.menuItemId,
            choiceId: c.id,
            choiceName: c.name,
            priceAdd: c.priceAdd,
          });
        }
      }
    }

    const cartItems = [];
    const unavailableItems: string[] = [];

    for (const oldItem of order.items) {
      const live = oldItem.menuItemId ? liveById.get(oldItem.menuItemId) : undefined;
      if (!live) {
        unavailableItems.push(oldItem.name);
        continue;
      }
      const remaining =
        live.maxDailyQuantity !== null ? live.maxDailyQuantity - live.soldCount : null;
      if (remaining !== null && remaining <= 0) {
        unavailableItems.push(oldItem.name);
        continue;
      }

      const liveOptions = Array.isArray(oldItem.selectedOptions)
        ? (oldItem.selectedOptions as Array<{
            optionId?: string;
            optionName?: string;
            choiceId?: string;
            choiceName?: string;
            priceAdd?: number;
          }>)
            .map((o) => {
              if (!o || typeof o.choiceId !== 'string') return null;
              const liveChoice = liveChoicesById.get(o.choiceId);
              if (liveChoice && liveChoice.menuItemId === live.id) {
                return {
                  optionId: liveChoice.optionId,
                  optionName: liveChoice.optionName,
                  choiceId: liveChoice.choiceId,
                  choiceName: liveChoice.choiceName,
                  priceAdd: liveChoice.priceAdd,
                };
              }
              return null;
            })
            .filter(
              (
                v
              ): v is {
                optionId: string;
                optionName: string;
                choiceId: string;
                choiceName: string;
                priceAdd: number;
              } => v !== null
            )
        : [];

      cartItems.push({
        menuItemId: live.id,
        restaurantId: order.restaurant.id,
        restaurantName: order.restaurant.name,
        restaurantCity: order.restaurant.city,
        restaurantDeliveryFee: order.restaurant.deliveryFee,
        restaurantMinOrder: order.restaurant.minimumOrderAmount,
        name: live.name,
        price: live.price,
        quantity: remaining !== null ? Math.min(oldItem.quantity, remaining) : oldItem.quantity,
        maxQuantity: remaining ?? undefined,
        imageUrl: live.imageUrl || undefined,
        selectedOptions: liveOptions.length > 0 ? liveOptions : undefined,
        specialInstructions: oldItem.specialInstructions || undefined,
      });
    }

    if (cartItems.length === 0) {
      return NextResponse.json(
        { error: 'None of the items from this order are currently available.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      items: cartItems,
      unavailableItems,
    });
  } catch (error) {
    console.error('[OrderReorder POST] Error:', error instanceof Error ? error.message : 'Unknown');
    return NextResponse.json({ error: 'Failed to prepare reorder' }, { status: 500 });
  }
}
