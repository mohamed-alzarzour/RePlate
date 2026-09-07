// Presentation: Order Tracking Store (Zustand)
import { create } from 'zustand';

interface DriverLocation {
  latitude: number;
  longitude: number;
  updatedAt: Date;
}

interface TrackedOrder {
  id: string;
  status: string;
  driverLocation?: DriverLocation;
  estimatedArrival?: Date;
}

interface OrderTrackingState {
  trackedOrders: Map<string, TrackedOrder>;
  activeOrderId: string | null;
  
  // Actions
  trackOrder: (orderId: string) => void;
  untrackOrder: (orderId: string) => void;
  updateOrderStatus: (orderId: string, status: string) => void;
  updateDriverLocation: (orderId: string, location: Omit<DriverLocation, 'updatedAt'>) => void;
  setEstimatedArrival: (orderId: string, arrival: Date) => void;
  setActiveOrder: (orderId: string | null) => void;
  getTrackedOrder: (orderId: string) => TrackedOrder | undefined;
}

export const useOrderTrackingStore = create<OrderTrackingState>()((set, get) => ({
  trackedOrders: new Map(),
  activeOrderId: null,
  
  trackOrder: (orderId) => set((state) => {
    const newMap = new Map(state.trackedOrders);
    if (!newMap.has(orderId)) {
      newMap.set(orderId, { id: orderId, status: 'pending' });
    }
    return { trackedOrders: newMap, activeOrderId: orderId };
  }),
  
  untrackOrder: (orderId) => set((state) => {
    const newMap = new Map(state.trackedOrders);
    newMap.delete(orderId);
    return { 
      trackedOrders: newMap,
      activeOrderId: state.activeOrderId === orderId ? null : state.activeOrderId,
    };
  }),
  
  updateOrderStatus: (orderId, status) => set((state) => {
    const newMap = new Map(state.trackedOrders);
    const order = newMap.get(orderId);
    if (order) {
      newMap.set(orderId, { ...order, status });
    }
    return { trackedOrders: newMap };
  }),
  
  updateDriverLocation: (orderId, location) => set((state) => {
    const newMap = new Map(state.trackedOrders);
    const order = newMap.get(orderId);
    if (order) {
      newMap.set(orderId, { 
        ...order, 
        driverLocation: { ...location, updatedAt: new Date() },
      });
    }
    return { trackedOrders: newMap };
  }),
  
  setEstimatedArrival: (orderId, estimatedArrival) => set((state) => {
    const newMap = new Map(state.trackedOrders);
    const order = newMap.get(orderId);
    if (order) {
      newMap.set(orderId, { ...order, estimatedArrival });
    }
    return { trackedOrders: newMap };
  }),
  
  setActiveOrder: (activeOrderId) => set({ activeOrderId }),
  
  getTrackedOrder: (orderId) => get().trackedOrders.get(orderId),
}));
