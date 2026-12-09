import { describe, it, expect, beforeEach } from 'vitest';
import { useCartStore, buildCartLineKey } from '../cartStore';

// Minimal in-memory localStorage mock for Node test environment
const storageMap = new Map<string, string>();
const mockLocalStorage = {
  getItem: (key: string) => storageMap.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storageMap.set(key, value);
  },
  removeItem: (key: string) => {
    storageMap.delete(key);
  },
  clear: () => {
    storageMap.clear();
  },
  key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
  get length() {
    return storageMap.size;
  },
};

Object.defineProperty(globalThis, 'window', {
  value: globalThis,
  configurable: true,
});
Object.defineProperty(globalThis, 'localStorage', {
  value: mockLocalStorage,
  configurable: true,
});

describe('useCartStore', () => {
  beforeEach(() => {
    storageMap.clear();
    useCartStore.setState({ items: [], userId: null });
  });

  it('keeps lines with different selectedOptions separate and sums option priceAdd in subtotal', () => {
    const store = useCartStore.getState();

    store.addItem({
      menuItemId: 'item_1',
      restaurantId: 'rest_1',
      restaurantName: 'Safranbolu Sofrası',
      restaurantDeliveryFee: 15,
      restaurantMinOrder: 100,
      name: 'Adana Kebap',
      price: 180,
      quantity: 1,
      selectedOptions: [
        { optionId: 'opt_1', optionName: 'Size', choiceId: 'ch_reg', choiceName: 'Regular', priceAdd: 0 },
      ],
    });

    store.addItem({
      menuItemId: 'item_1',
      restaurantId: 'rest_1',
      restaurantName: 'Safranbolu Sofrası',
      restaurantDeliveryFee: 15,
      restaurantMinOrder: 100,
      name: 'Adana Kebap',
      price: 180,
      quantity: 2,
      selectedOptions: [
        { optionId: 'opt_1', optionName: 'Size', choiceId: 'ch_lg', choiceName: 'Large', priceAdd: 40 },
      ],
    });

    const state = useCartStore.getState();
    expect(state.items).toHaveLength(2);
    expect(state.totalItems()).toBe(3);
    // 1 * 180 + 2 * (180 + 40) = 180 + 440 = 620
    expect(state.subtotal()).toBe(620);
  });

  it('caps quantity at maxQuantity on addItem and updateQuantity', () => {
    const store = useCartStore.getState();
    store.addItem({
      menuItemId: 'rescue_1',
      nightlyRescueItemId: 'nri_1',
      isRescueItem: true,
      restaurantId: 'rest_1',
      restaurantName: 'Bakery',
      name: 'Rescue Bag',
      price: 60,
      quantity: 2,
      maxQuantity: 3,
    });
    store.addItem({
      menuItemId: 'rescue_1',
      nightlyRescueItemId: 'nri_1',
      isRescueItem: true,
      restaurantId: 'rest_1',
      restaurantName: 'Bakery',
      name: 'Rescue Bag',
      price: 60,
      quantity: 5,
      maxQuantity: 3,
    });

    const lineKey = buildCartLineKey({
      menuItemId: 'rescue_1',
      nightlyRescueItemId: 'nri_1',
    });
    expect(useCartStore.getState().items[0].quantity).toBe(3);
    useCartStore.getState().updateQuantity(lineKey, 10);
    expect(useCartStore.getState().items[0].quantity).toBe(3);
  });

  it('merges guest cart items into authenticated user cart upon login instead of wiping them', () => {
    // Pre-existing saved cart for user_1
    const existingLineKey = buildCartLineKey({ menuItemId: 'item_saved' });
    storageMap.set(
      'replate-cart-user_1',
      JSON.stringify({
        state: {
          userId: 'user_1',
          items: [
            {
              lineKey: existingLineKey,
              menuItemId: 'item_saved',
              restaurantId: 'rest_1',
              restaurantName: 'Safranbolu',
              name: 'Baklava',
              price: 90,
              quantity: 1,
            },
          ],
        },
      })
    );

    // Guest adds an item before signing in
    useCartStore.getState().addItem({
      menuItemId: 'item_guest',
      restaurantId: 'rest_1',
      restaurantName: 'Safranbolu',
      name: 'Künefe',
      price: 110,
      quantity: 2,
    });

    // Guest signs in as user_1
    useCartStore.getState().setUserId('user_1');

    const merged = useCartStore.getState();
    expect(merged.userId).toBe('user_1');
    expect(merged.items).toHaveLength(2);
    expect(merged.totalItems()).toBe(3);
    expect(merged.subtotal()).toBe(90 + 220);
  });
});
