// Shared Order Status State Machine & In-Process Real-Time Event Bus (SSE Pub/Sub)
import { EventEmitter } from 'node:events';
import type { OrderStatus } from '@prisma/client';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLED'],
  READY_FOR_PICKUP: ['PICKED_UP', 'ON_THE_WAY', 'DELIVERED', 'CANCELLED'],
  PICKED_UP: ['ON_THE_WAY', 'DELIVERED'],
  ON_THE_WAY: ['DELIVERED'],
  DELIVERED: ['REFUNDED'],
  CANCELLED: ['REFUNDED'],
  REFUNDED: [],
};

export function isValidOrderTransition(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function isValidOrderTransitionForDeliveryType(
  from: OrderStatus,
  to: OrderStatus,
  deliveryType: 'DELIVERY' | 'PICKUP',
  actorRole: 'RESTAURANT_OWNER' | 'COURIER' | 'ADMIN' = 'ADMIN'
): boolean {
  if (!isValidOrderTransition(from, to)) return false;
  if (from === to) return true;

  if (deliveryType === 'PICKUP') {
    // Self-pickup orders never enter courier transit states
    if (to === 'PICKED_UP' || to === 'ON_THE_WAY') {
      return false;
    }
    return true;
  }

  // Delivery orders cannot be marked PICKED_UP / ON_THE_WAY / DELIVERED directly by restaurant staff
  if (
    actorRole === 'RESTAURANT_OWNER' &&
    (to === 'PICKED_UP' || to === 'ON_THE_WAY' || to === 'DELIVERED')
  ) {
    return false;
  }

  return true;
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Pending Confirmation';
    case 'CONFIRMED':
      return 'Order Confirmed';
    case 'PREPARING':
      return 'Preparing Your Food';
    case 'READY_FOR_PICKUP':
      return 'Ready for Pickup';
    case 'PICKED_UP':
      return 'Picked Up by Courier';
    case 'ON_THE_WAY':
      return 'On the Way';
    case 'DELIVERED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    case 'REFUNDED':
      return 'Refunded';
    default:
      return status;
  }
}

export type OrderRealtimeEvent =
  | {
      type: 'new_order';
      orderId: string;
      orderNumber?: string;
      restaurantId: string;
      total?: number;
      timestamp: string;
    }
  | {
      type: 'status_updated';
      orderId: string;
      restaurantId: string;
      status: OrderStatus;
      note?: string;
      timestamp: string;
    }
  | {
      type: 'courier_assigned';
      orderId: string;
      restaurantId: string;
      courier: {
        id: string;
        name: string;
        phone: string | null;
        vehicleType: string | null;
        latitude: number | null;
        longitude: number | null;
      };
      timestamp: string;
    }
  | {
      type: 'courier_location';
      orderId: string;
      restaurantId: string;
      latitude: number;
      longitude: number;
      timestamp: string;
    };

const globalForOrderBus = globalThis as unknown as { __replateOrderBus?: EventEmitter };

function getOrderBus(): EventEmitter {
  if (!globalForOrderBus.__replateOrderBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    globalForOrderBus.__replateOrderBus = emitter;
  }
  return globalForOrderBus.__replateOrderBus;
}

export function emitOrderEvent(event: OrderRealtimeEvent): void {
  const bus = getOrderBus();
  bus.emit(`order:${event.orderId}`, event);
  bus.emit(`restaurant:${event.restaurantId}`, event);
}

export function subscribeToOrder(
  orderId: string,
  listener: (event: OrderRealtimeEvent) => void
): () => void {
  const bus = getOrderBus();
  const channel = `order:${orderId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}

export function subscribeToRestaurantOrders(
  restaurantId: string,
  listener: (event: OrderRealtimeEvent) => void
): () => void {
  const bus = getOrderBus();
  const channel = `restaurant:${restaurantId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
