// Presentation: Cart Store (Zustand) - Multi-Restaurant, Modifiers, Rescue & User Isolation
import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import { useEffect } from 'react';

export interface SelectedOptionChoice {
  optionId: string;
  optionName: string;
  choiceId: string;
  choiceName: string;
  priceAdd: number;
}

export interface CartItemInput {
  lineKey?: string;
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantCity?: string;
  restaurantDeliveryFee?: number;
  restaurantMinOrder?: number;
  name: string;
  price: number;
  quantity: number;
  maxQuantity?: number;
  imageUrl?: string;
  selectedOptions?: SelectedOptionChoice[];
  specialInstructions?: string;
  isRescueItem?: boolean;
  nightlyRescueItemId?: string;
}

export interface CartItem extends CartItemInput {
  lineKey: string;
}

export interface RestaurantGroup {
  restaurantId: string;
  restaurantName: string;
  restaurantCity?: string;
  deliveryFee: number;
  minimumOrder: number;
  items: CartItem[];
  subtotal: number;
  isRescueOnly: boolean;
}

interface CartState {
  items: CartItem[];
  userId: string | null;
  _hasHydrated: boolean;

  // Computed
  totalItems: () => number;
  subtotal: () => number;
  getRestaurantGroups: () => RestaurantGroup[];
  getRestaurantCount: () => number;

  // Actions
  setHasHydrated: (hydrated: boolean) => void;
  setUserId: (userId: string | null) => void;
  addItem: (item: CartItemInput) => void;
  removeItem: (keyOrMenuItemId: string) => void;
  updateQuantity: (keyOrMenuItemId: string, quantity: number) => void;
  updateInstructions: (keyOrMenuItemId: string, instructions: string) => void;
  clearCart: () => void;
  clearRestaurant: (restaurantId: string) => void;
}

export function buildCartLineKey(item: {
  menuItemId: string;
  nightlyRescueItemId?: string;
  selectedOptions?: SelectedOptionChoice[];
  specialInstructions?: string;
}): string {
  const choiceIds = (item.selectedOptions ?? [])
    .map((o) => o.choiceId)
    .sort()
    .join(',');
  const rescuePart = item.nightlyRescueItemId ? `rescue:${item.nightlyRescueItemId}` : 'reg';
  const notePart = (item.specialInstructions ?? '').trim().toLowerCase();
  return `${item.menuItemId}::${rescuePart}::${choiceIds}::${notePart}`;
}

export function getCartItemUnitPrice(item: Pick<CartItem, 'price' | 'selectedOptions'>): number {
  const optionsAdd = (item.selectedOptions ?? []).reduce((sum, opt) => sum + opt.priceAdd, 0);
  return Math.round((item.price + optionsAdd) * 100) / 100;
}

const getCartKey = (userId: string | null) =>
  userId ? `replate-cart-${userId}` : 'replate-cart-guest';

const safeLocalStorage: StateStorage = {
  getItem: (name) => (typeof window !== 'undefined' ? window.localStorage.getItem(name) : null),
  setItem: (name, value) => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(name, value);
    }
  },
  removeItem: (name) => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(name);
    }
  },
};

function normalizeCartItem(raw: CartItemInput): CartItem {
  const lineKey = raw.lineKey || buildCartLineKey(raw);
  const clampedQty =
    typeof raw.maxQuantity === 'number' && raw.maxQuantity > 0
      ? Math.min(raw.quantity, raw.maxQuantity)
      : raw.quantity;
  return {
    ...raw,
    lineKey,
    quantity: Math.max(1, clampedQty),
  };
}

function mergeCartItemLists(base: CartItem[], incoming: CartItem[]): CartItem[] {
  const merged = base.map((item) => normalizeCartItem(item));
  for (const raw of incoming) {
    const item = normalizeCartItem(raw);
    const idx = merged.findIndex((m) => m.lineKey === item.lineKey);
    if (idx > -1) {
      const maxCap = item.maxQuantity ?? merged[idx].maxQuantity;
      const nextQty = merged[idx].quantity + item.quantity;
      merged[idx] = {
        ...merged[idx],
        ...item,
        quantity: typeof maxCap === 'number' && maxCap > 0 ? Math.min(nextQty, maxCap) : nextQty,
      };
    } else {
      merged.push(item);
    }
  }
  return merged;
}

function saveUserBucket(userId: string | null, items: CartItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getCartKey(userId),
      JSON.stringify({ state: { items, userId }, version: 1 })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function loadUserBucket(userId: string | null): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const stored = window.localStorage.getItem(getCartKey(userId));
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    const rawItems: CartItemInput[] = Array.isArray(parsed?.state?.items) ? parsed.state.items : [];
    return rawItems.map(normalizeCartItem);
  } catch {
    return [];
  }
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      userId: null,
      _hasHydrated: false,

      setHasHydrated: (hydrated) => set({ _hasHydrated: hydrated }),

      totalItems: () => get().items.reduce((sum, item) => sum + item.quantity, 0),

      subtotal: () =>
        Math.round(
          get().items.reduce((sum, item) => sum + getCartItemUnitPrice(item) * item.quantity, 0) *
            100
        ) / 100,

      getRestaurantGroups: () => {
        const items = get().items;
        const groups: Record<string, RestaurantGroup> = {};

        items.forEach((item) => {
          if (!groups[item.restaurantId]) {
            groups[item.restaurantId] = {
              restaurantId: item.restaurantId,
              restaurantName: item.restaurantName,
              restaurantCity: item.restaurantCity,
              deliveryFee: item.restaurantDeliveryFee ?? 0,
              minimumOrder: item.restaurantMinOrder ?? 0,
              items: [],
              subtotal: 0,
              isRescueOnly: true,
            };
          }
          const group = groups[item.restaurantId];
          group.items.push(item);
          if (item.restaurantCity) {
            group.restaurantCity = item.restaurantCity;
          }
          if (item.restaurantDeliveryFee !== undefined) {
            group.deliveryFee = item.restaurantDeliveryFee;
          }
          if (item.restaurantMinOrder !== undefined) {
            group.minimumOrder = item.restaurantMinOrder;
          }
          if (!item.isRescueItem && !item.nightlyRescueItemId) {
            group.isRescueOnly = false;
          }
          group.subtotal =
            Math.round((group.subtotal + getCartItemUnitPrice(item) * item.quantity) * 100) / 100;
        });

        return Object.values(groups);
      },

      getRestaurantCount: () => new Set(get().items.map((item) => item.restaurantId)).size,

      setUserId: (nextUserId) => {
        const currentUserId = get().userId;
        if (nextUserId === currentUserId) return;

        if (typeof window === 'undefined') {
          set({ items: [], userId: nextUserId });
          return;
        }

        const currentItems = get().items;

        if (currentUserId === null && nextUserId !== null) {
          // Guest -> Authenticated login: MERGE guest items into the user's saved cart!
          const savedUserItems = loadUserBucket(nextUserId);
          const merged = mergeCartItemLists(savedUserItems, currentItems);
          saveUserBucket(nextUserId, merged);
          saveUserBucket(null, []); // Clear guest cart after merging
          set({ items: merged, userId: nextUserId });
          return;
        }

        // Switching accounts or signing out: persist old user's cart, load target user's cart
        saveUserBucket(currentUserId, currentItems);
        const nextItems = loadUserBucket(nextUserId);
        set({ items: nextItems, userId: nextUserId });
      },

      addItem: (newItemInput) =>
        set((state) => {
          const normalized = normalizeCartItem(newItemInput);
          const nextItems = mergeCartItemLists(state.items, [normalized]);
          saveUserBucket(state.userId, nextItems);
          return { items: nextItems };
        }),

      removeItem: (keyOrMenuItemId) =>
        set((state) => {
          const nextItems = state.items.filter(
            (item) => item.lineKey !== keyOrMenuItemId && item.menuItemId !== keyOrMenuItemId
          );
          saveUserBucket(state.userId, nextItems);
          return { items: nextItems };
        }),

      updateQuantity: (keyOrMenuItemId, quantity) =>
        set((state) => {
          let nextItems: CartItem[];
          if (quantity <= 0) {
            nextItems = state.items.filter(
              (item) => item.lineKey !== keyOrMenuItemId && item.menuItemId !== keyOrMenuItemId
            );
          } else {
            nextItems = state.items.map((item) => {
              if (item.lineKey !== keyOrMenuItemId && item.menuItemId !== keyOrMenuItemId) {
                return item;
              }
              const capped =
                typeof item.maxQuantity === 'number' && item.maxQuantity > 0
                  ? Math.min(quantity, item.maxQuantity)
                  : quantity;
              return { ...item, quantity: capped };
            });
          }
          saveUserBucket(state.userId, nextItems);
          return { items: nextItems };
        }),

      updateInstructions: (keyOrMenuItemId, specialInstructions) =>
        set((state) => {
          const nextItems = state.items.map((item) => {
            if (item.lineKey !== keyOrMenuItemId && item.menuItemId !== keyOrMenuItemId) {
              return item;
            }
            const updated = { ...item, specialInstructions };
            return { ...updated, lineKey: buildCartLineKey(updated) };
          });
          saveUserBucket(state.userId, nextItems);
          return { items: nextItems };
        }),

      clearCart: () =>
        set((state) => {
          saveUserBucket(state.userId, []);
          return { items: [] };
        }),

      clearRestaurant: (restaurantId) =>
        set((state) => {
          const nextItems = state.items.filter((item) => item.restaurantId !== restaurantId);
          saveUserBucket(state.userId, nextItems);
          return { items: nextItems };
        }),
    }),
    {
      name: 'replate-cart-active',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        items: state.items,
        userId: state.userId,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

// Hook to sync cart with user session
export function useCartSync(userId: string | null) {
  const setUserId = useCartStore((state) => state.setUserId);
  const currentUserId = useCartStore((state) => state.userId);
  const hasHydrated = useCartStore((state) => state._hasHydrated);

  useEffect(() => {
    if (hasHydrated && userId !== currentUserId) {
      setUserId(userId);
    }
  }, [hasHydrated, userId, currentUserId, setUserId]);
}
