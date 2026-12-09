import { describe, it, expect, vi } from 'vitest';
import {
  isValidOrderTransition,
  emitOrderEvent,
  subscribeToOrder,
  subscribeToRestaurantOrders,
} from '../order-status';

describe('order-status service', () => {
  it('enforces valid order state-machine transitions and blocks illegal jumps', () => {
    expect(isValidOrderTransition('PENDING', 'CONFIRMED')).toBe(true);
    expect(isValidOrderTransition('CONFIRMED', 'PREPARING')).toBe(true);
    expect(isValidOrderTransition('PREPARING', 'READY_FOR_PICKUP')).toBe(true);
    expect(isValidOrderTransition('READY_FOR_PICKUP', 'PICKED_UP')).toBe(true);
    expect(isValidOrderTransition('PICKED_UP', 'ON_THE_WAY')).toBe(true);
    expect(isValidOrderTransition('ON_THE_WAY', 'DELIVERED')).toBe(true);

    // Illegal jumps
    expect(isValidOrderTransition('PENDING', 'DELIVERED')).toBe(false);
    expect(isValidOrderTransition('DELIVERED', 'PREPARING')).toBe(false);
    expect(isValidOrderTransition('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(isValidOrderTransition('REFUNDED', 'DELIVERED')).toBe(false);
  });

  it('delivers real-time events to subscribed order & restaurant listeners and stops after unsubscribe', () => {
    const orderListener = vi.fn();
    const restListener = vi.fn();

    const unsubOrder = subscribeToOrder('ord_42', orderListener);
    const unsubRest = subscribeToRestaurantOrders('rest_99', restListener);

    emitOrderEvent({
      type: 'courier_location',
      orderId: 'ord_42',
      restaurantId: 'rest_99',
      latitude: 41.205,
      longitude: 32.621,
      timestamp: '2026-09-10T18:00:00.000Z',
    });

    expect(orderListener).toHaveBeenCalledTimes(1);
    expect(restListener).toHaveBeenCalledTimes(1);

    unsubOrder();
    unsubRest();

    emitOrderEvent({
      type: 'status_updated',
      orderId: 'ord_42',
      restaurantId: 'rest_99',
      status: 'DELIVERED',
      timestamp: '2026-09-10T18:05:00.000Z',
    });

    expect(orderListener).toHaveBeenCalledTimes(1);
    expect(restListener).toHaveBeenCalledTimes(1);
  });
});
