// Real-Time Order Tracking SSE Stream (GET /api/orders/[orderId]/stream)
// Pushes instant status & live courier GPS updates via Server-Sent Events + serverless DB sync fallback.
import { NextRequest } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/infrastructure/database/prisma/client';
import { canAccessRegion } from '@/lib/admin-jurisdiction';
import { subscribeToOrder, type OrderRealtimeEvent } from '@/lib/services/order-status';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ orderId: string }>;
}

async function fetchOrderSnapshot(orderId: string) {
  const order = await prisma.order.findFirst({
    where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    include: {
      restaurant: {
        select: { id: true, name: true, ownerId: true, city: true, latitude: true, longitude: true },
      },
      courier: {
        select: {
          id: true,
          name: true,
          phone: true,
          courierProfile: {
            select: {
              vehicleType: true,
              currentLatitude: true,
              currentLongitude: true,
              rating: true,
            },
          },
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
    },
  });

  if (!order) return null;

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    paymentStatus: order.paymentStatus,
    deliveryType: order.deliveryType,
    estimatedDeliveryTime: order.estimatedDeliveryTime,
    actualPickupTime: order.actualPickupTime,
    actualDeliveryTime: order.actualDeliveryTime,
    updatedAt: order.updatedAt.toISOString(),
    restaurantId: order.restaurant.id,
    restaurantOwnerId: order.restaurant.ownerId,
    restaurantCity: order.restaurant.city,
    customerId: order.customerId,
    courierId: order.courierId,
    courier: order.courier
      ? {
          id: order.courier.id,
          name: order.courier.name,
          phone: order.courier.phone,
          vehicleType: order.courier.courierProfile?.vehicleType ?? null,
          latitude: order.courier.courierProfile?.currentLatitude ?? null,
          longitude: order.courier.courierProfile?.currentLongitude ?? null,
          rating: order.courier.courierProfile?.rating ?? 5.0,
        }
      : null,
    statusHistory: order.statusHistory,
  };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { orderId } = await params;
  const initial = await fetchOrderSnapshot(orderId);
  if (!initial) {
    return new Response(JSON.stringify({ error: 'Order not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const isCustomer = initial.customerId === session.user.id;
  const isOwner = initial.restaurantOwnerId === session.user.id;
  const isCourier = initial.courierId === session.user.id;

  let isAdmin = false;
  if (session.user.role === 'ADMIN') {
    const adminUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { adminJurisdiction: true },
    });
    isAdmin = canAccessRegion(adminUser?.adminJurisdiction, initial.restaurantCity);
  }

  if (!isCustomer && !isOwner && !isCourier && !isAdmin) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  const realOrderId = initial.id;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastSignature = `${initial.status}:${initial.courier?.latitude ?? ''}:${initial.courier?.longitude ?? ''}:${initial.updatedAt}`;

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

      const sendHeartbeat = () => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`));
        } catch {
          closed = true;
        }
      };

      // Push initial snapshot immediately
      sendEvent('snapshot', {
        status: initial.status,
        paymentStatus: initial.paymentStatus,
        estimatedDeliveryTime: initial.estimatedDeliveryTime,
        courier: initial.courier,
        statusHistory: initial.statusHistory,
        timestamp: new Date().toISOString(),
      });

      // Instant in-process pub/sub updates
      const unsubscribe = subscribeToOrder(realOrderId, (evt: OrderRealtimeEvent) => {
        sendEvent(evt.type, evt);
      });

      // Cross-instance serverless DB sync every 8s
      const pollInterval = setInterval(async () => {
        if (closed) return;
        try {
          const latest = await fetchOrderSnapshot(realOrderId);
          if (!latest) return;
          const sig = `${latest.status}:${latest.courier?.latitude ?? ''}:${latest.courier?.longitude ?? ''}:${latest.updatedAt}`;
          if (sig !== lastSignature) {
            lastSignature = sig;
            sendEvent('snapshot', {
              status: latest.status,
              paymentStatus: latest.paymentStatus,
              estimatedDeliveryTime: latest.estimatedDeliveryTime,
              courier: latest.courier,
              statusHistory: latest.statusHistory,
              timestamp: new Date().toISOString(),
            });
          }
        } catch {
          // Keep stream alive across transient DB blips
        }
      }, 8000);

      // Keep-alive comment every 20s to prevent proxy idle timeout
      const heartbeatInterval = setInterval(sendHeartbeat, 20000);

      const cleanup = () => {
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
      };

      request.signal.addEventListener('abort', cleanup);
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
