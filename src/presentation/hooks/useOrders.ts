// Presentation Hook: useOrders
'use client';

import { useState, useCallback } from 'react';
import { useSocket } from './useSocket';
import { useOrderTrackingStore } from '../stores/orderTrackingStore';
import { useCartStore } from '../stores/cartStore';
import type { CreateOrderRequestDTO, OrderDTO } from '@/types/order';

export function useOrders() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { subscribeToOrder, unsubscribeFromOrder } = useSocket();
  const { trackOrder, untrackOrder, getTrackedOrder } = useOrderTrackingStore();
  const { clearCart } = useCartStore();

  const createOrder = useCallback(async (input: CreateOrderRequestDTO): Promise<OrderDTO> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create order');
      }

      const order: OrderDTO = await response.json();
      
      // Start tracking the order
      trackOrder(order.id);
      subscribeToOrder(order.id);
      
      // Clear the cart after successful order
      clearCart();
      
      return order;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An error occurred';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [trackOrder, subscribeToOrder, clearCart]);

  const getOrder = useCallback(async (orderId: string): Promise<OrderDTO> => {
    const response = await fetch(`/api/orders/${orderId}`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch order');
    }
    
    return response.json();
  }, []);

  const getMyOrders = useCallback(async (): Promise<OrderDTO[]> => {
    const response = await fetch('/api/orders/my-orders');
    
    if (!response.ok) {
      throw new Error('Failed to fetch orders');
    }
    
    return response.json();
  }, []);

  const cancelOrder = useCallback(async (orderId: string): Promise<void> => {
    const response = await fetch(`/api/orders/${orderId}/cancel`, {
      method: 'POST',
    });
    
    if (!response.ok) {
      throw new Error('Failed to cancel order');
    }
    
    unsubscribeFromOrder(orderId);
    untrackOrder(orderId);
  }, [unsubscribeFromOrder, untrackOrder]);

  return {
    createOrder,
    getOrder,
    getMyOrders,
    cancelOrder,
    getTrackedOrder,
    isLoading,
    error,
  };
}
