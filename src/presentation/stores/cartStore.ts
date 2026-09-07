// Presentation: Cart Store (Zustand) - Multi-Restaurant Support with User Isolation
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useEffect } from 'react';

interface CartItem {
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  specialInstructions?: string;
}

interface RestaurantGroup {
  restaurantId: string;
  restaurantName: string;
  items: CartItem[];
  subtotal: number;
}

interface CartState {
  items: CartItem[];
  userId: string | null;
  
  // Computed
  totalItems: () => number;
  subtotal: () => number;
  getRestaurantGroups: () => RestaurantGroup[];
  getRestaurantCount: () => number;
  
  // Actions
  setUserId: (userId: string | null) => void;
  addItem: (item: CartItem) => void;
  removeItem: (menuItemId: string) => void;
  updateQuantity: (menuItemId: string, quantity: number) => void;
  updateInstructions: (menuItemId: string, instructions: string) => void;
  clearCart: () => void;
  clearRestaurant: (restaurantId: string) => void;
}

// Helper to get cart key by user
const getCartKey = (userId: string | null) => {
  return userId ? `replate-cart-${userId}` : 'replate-cart-guest';
};

// Create a store factory function
export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      userId: null,
      
      totalItems: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
      
      subtotal: () => get().items.reduce(
        (sum, item) => sum + (item.price * item.quantity), 
        0
      ),

      getRestaurantGroups: () => {
        const items = get().items;
        const groups: Record<string, RestaurantGroup> = {};
        
        items.forEach(item => {
          if (!groups[item.restaurantId]) {
            groups[item.restaurantId] = {
              restaurantId: item.restaurantId,
              restaurantName: item.restaurantName,
              items: [],
              subtotal: 0,
            };
          }
          groups[item.restaurantId].items.push(item);
          groups[item.restaurantId].subtotal += item.price * item.quantity;
        });
        
        return Object.values(groups);
      },

      getRestaurantCount: () => {
        const restaurantIds = new Set(get().items.map(item => item.restaurantId));
        return restaurantIds.size;
      },

      setUserId: (userId) => {
        const currentUserId = get().userId;
        
        // If switching users, load that user's cart from localStorage
        if (userId !== currentUserId) {
          // Check if we're on client side
          if (typeof window === 'undefined') {
            set({ items: [], userId });
            return;
          }
          
          const newCartKey = getCartKey(userId);
          const storedCart = localStorage.getItem(newCartKey);
          
          if (storedCart) {
            try {
              const parsed = JSON.parse(storedCart);
              set({ 
                items: parsed.state?.items || [], 
                userId 
              });
            } catch {
              set({ items: [], userId });
            }
          } else {
            set({ items: [], userId });
          }
        }
      },
      
      // Allow items from multiple restaurants now
      addItem: (newItem) => set((state) => {
        // Check if item already exists
        const existingIndex = state.items.findIndex(
          item => item.menuItemId === newItem.menuItemId
        );
        
        if (existingIndex > -1) {
          const updatedItems = [...state.items];
          updatedItems[existingIndex].quantity += newItem.quantity;
          return { items: updatedItems };
        }
        
        return { items: [...state.items, newItem] };
      }),
      
      removeItem: (menuItemId) => set((state) => ({
        items: state.items.filter(item => item.menuItemId !== menuItemId),
      })),
      
      updateQuantity: (menuItemId, quantity) => set((state) => {
        if (quantity <= 0) {
          return { items: state.items.filter(item => item.menuItemId !== menuItemId) };
        }
        return {
          items: state.items.map(item =>
            item.menuItemId === menuItemId ? { ...item, quantity } : item
          ),
        };
      }),
      
      updateInstructions: (menuItemId, specialInstructions) => set((state) => ({
        items: state.items.map(item =>
          item.menuItemId === menuItemId ? { ...item, specialInstructions } : item
        ),
      })),
      
      clearCart: () => set({ items: [] }),

      clearRestaurant: (restaurantId) => set((state) => ({
        items: state.items.filter(item => item.restaurantId !== restaurantId),
      })),
    }),
    {
      name: 'replate-cart-guest', // Default key, will be updated by setUserId
      storage: createJSONStorage(() => localStorage),
      // Custom partialize to include userId in storage
      partialize: (state) => ({ 
        items: state.items,
        userId: state.userId,
      }),
    }
  )
);

// Hook to sync cart with user session
export function useCartSync(userId: string | null) {
  const setUserId = useCartStore((state) => state.setUserId);
  const currentUserId = useCartStore((state) => state.userId);
  
  // Use useEffect to sync on client side only
  useEffect(() => {
    if (userId !== currentUserId) {
      setUserId(userId);
    }
  }, [userId, currentUserId, setUserId]);
}
