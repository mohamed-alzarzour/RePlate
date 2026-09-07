// Infrastructure: Socket.io Server Configuration
import { Server as HttpServer } from 'http';
import { Server as SocketServer, Socket } from 'socket.io';

export interface OrderTrackingUpdate {
  orderId: string;
  status: string;
  driverLocation?: {
    latitude: number;
    longitude: number;
  };
  estimatedArrival?: string;
  message?: string;
}

export interface SocketEvents {
  // Client -> Server
  'order:subscribe': (orderId: string) => void;
  'order:unsubscribe': (orderId: string) => void;
  'driver:location-update': (data: { orderId: string; latitude: number; longitude: number }) => void;
  
  // Server -> Client
  'order:status-update': (data: OrderTrackingUpdate) => void;
  'order:driver-location': (data: { latitude: number; longitude: number }) => void;
}

export function createSocketServer(httpServer: HttpServer): SocketServer {
  const io = new SocketServer(httpServer, {
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket: Socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);

    // Handle order subscription
    socket.on('order:subscribe', (orderId: string) => {
      socket.join(`order:${orderId}`);
      console.log(`📦 Socket ${socket.id} subscribed to order ${orderId}`);
    });

    socket.on('order:unsubscribe', (orderId: string) => {
      socket.leave(`order:${orderId}`);
      console.log(`📦 Socket ${socket.id} unsubscribed from order ${orderId}`);
    });

    // Handle driver location updates
    socket.on('driver:location-update', (data) => {
      io.to(`order:${data.orderId}`).emit('order:driver-location', {
        latitude: data.latitude,
        longitude: data.longitude,
      });
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

// Utility to emit order updates
export function emitOrderUpdate(
  io: SocketServer, 
  orderId: string, 
  update: OrderTrackingUpdate
): void {
  io.to(`order:${orderId}`).emit('order:status-update', update);
}
