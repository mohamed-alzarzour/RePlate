// Partner Live Incoming Orders SSE Stream (GET /api/restaurant/orders/stream)
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import {
  subscribeToRestaurantOrders,
  type OrderRealtimeEvent,
} from '@/lib/services/order-status';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (session.user.role !== 'RESTAURANT_OWNER' && session.user.role !== 'ADMIN') {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const requestedRestaurantId = request.nextUrl.searchParams.get('restaurantId');
  const restaurant = await prisma.restaurant.findFirst({
    where: {
      ...(requestedRestaurantId ? { id: requestedRestaurantId } : {}),
      ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
    },
    select: { id: true, name: true },
  });

  if (!restaurant) {
    return new Response(JSON.stringify({ error: 'Restaurant not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const getOrderCounts = async () => {
    const [pendingCount, latestOrder] = await Promise.all([
      prisma.order.count({
        where: {
          restaurantId: restaurant.id,
          status: 'PENDING',
          paymentStatus: { not: 'PROCESSING' },
        },
      }),
      prisma.order.findFirst({
        where: {
          restaurantId: restaurant.id,
          paymentStatus: { not: 'PROCESSING' },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, orderNumber: true, status: true, total: true, createdAt: true },
      }),
    ]);
    return { pendingCount, latestOrder };
  };

  const initial = await getOrderCounts();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastSeenOrderId = initial.latestOrder?.id ?? null;
      let lastPendingCount = initial.pendingCount;

      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          closed = true;
        }
      };

      sendEvent('snapshot', {
        restaurantId: restaurant.id,
        pendingCount: initial.pendingCount,
        latestOrderId: lastSeenOrderId,
        timestamp: new Date().toISOString(),
      });

      const unsubscribe = subscribeToRestaurantOrders(
        restaurant.id,
        (evt: OrderRealtimeEvent) => {
          sendEvent(evt.type, evt);
        }
      );

      // Cross-instance serverless DB sync every 8s
      const pollInterval = setInterval(async () => {
        if (closed) return;
        try {
          const current = await getOrderCounts();
          if (current.latestOrder && current.latestOrder.id !== lastSeenOrderId) {
            lastSeenOrderId = current.latestOrder.id;
            lastPendingCount = current.pendingCount;
            sendEvent('new_order', {
              type: 'new_order',
              orderId: current.latestOrder.id,
              orderNumber: current.latestOrder.orderNumber,
              restaurantId: restaurant.id,
              total: current.latestOrder.total,
              pendingCount: current.pendingCount,
              timestamp: current.latestOrder.createdAt.toISOString(),
            });
          } else if (current.pendingCount !== lastPendingCount) {
            lastPendingCount = current.pendingCount;
            sendEvent('snapshot', {
              restaurantId: restaurant.id,
              pendingCount: current.pendingCount,
              latestOrderId: lastSeenOrderId,
              timestamp: new Date().toISOString(),
            });
          }
        } catch {
          // Keep stream alive
        }
      }, 8000);

      const heartbeatInterval = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
        } catch {
          closed = true;
        }
      }, 20000);

      request.signal.addEventListener('abort', () => {
        if (closed) return;
        closed = true;
        unsubscribe();
        clearInterval(pollInterval);
        clearInterval(heartbeatInterval);
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
