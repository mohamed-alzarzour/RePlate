// Presentation Hook: useSocket
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useOrderTrackingStore } from '../stores/orderTrackingStore';

interface UseSocketOptions {
  autoConnect?: boolean;
}

export function useSocket(options: UseSocketOptions = { autoConnect: true }) {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const { updateOrderStatus, updateDriverLocation } = useOrderTrackingStore();

  useEffect(() => {
    if (!options.autoConnect) return;

    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';
    
    socketRef.current = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    const socket = socketRef.current;

    socket.on('connect', () => {
      console.log('🔌 Socket connected:', socket.id);
      setIsConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('🔌 Socket disconnected');
      setIsConnected(false);
    });

    socket.on('order:status-update', (data) => {
      updateOrderStatus(data.orderId, data.status);
    });

    socket.on('order:driver-location', (data) => {
      const activeOrderId = useOrderTrackingStore.getState().activeOrderId;
      if (activeOrderId) {
        updateDriverLocation(activeOrderId, data);
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [options.autoConnect, updateOrderStatus, updateDriverLocation]);

  const subscribeToOrder = useCallback((orderId: string) => {
    socketRef.current?.emit('order:subscribe', orderId);
  }, []);

  const unsubscribeFromOrder = useCallback((orderId: string) => {
    socketRef.current?.emit('order:unsubscribe', orderId);
  }, []);

  return {
    isConnected,
    subscribeToOrder,
    unsubscribeFromOrder,
  };
}
