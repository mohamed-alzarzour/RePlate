import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { Address } from '@/types/address';

interface AddressState {
  selectedAddress: Address | null;
  ownerUserId: string | null;
  isLoading: boolean;

  // Actions
  setSelectedAddress: (address: Address | null) => void;
  clearAddress: () => void;
  syncForUser: (userId: string | null) => void;
  fetchDefaultAddress: () => Promise<void>;
  detectLocation: () => Promise<void>;
}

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

export const useAddressStore = create<AddressState>()(
  persist(
    (set, get) => ({
      selectedAddress: null,
      ownerUserId: null,
      isLoading: false,

      setSelectedAddress: (address) => set({ selectedAddress: address }),

      clearAddress: () => set({ selectedAddress: null, ownerUserId: null }),

      syncForUser: (userId) => {
        const { ownerUserId, selectedAddress } = get();
        const isSavedAddress = Boolean(selectedAddress && !selectedAddress.id.startsWith('temp-'));

        if (!userId) {
          if (ownerUserId !== null || isSavedAddress) {
            set({
              ownerUserId: null,
              selectedAddress: isSavedAddress ? null : selectedAddress,
            });
          }
          return;
        }

        if (ownerUserId !== userId) {
          // Isolate saved addresses across different accounts (prevents User A's address leaking to User B)
          const switchedFromAnotherUser = ownerUserId !== null;
          set({
            ownerUserId: userId,
            selectedAddress:
              switchedFromAnotherUser || isSavedAddress ? null : selectedAddress,
          });
        }
      },

      fetchDefaultAddress: async () => {
        set({ isLoading: true });
        try {
          const res = await fetch('/api/user/addresses');
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.addresses) && data.addresses.length > 0) {
              const defaultAddr =
                data.addresses.find((a: Address) => a.isDefault) || data.addresses[0];
              set({ selectedAddress: defaultAddr });
              return;
            }
          }
          // Only fall back to geolocation if no address is currently selected
          if (!get().selectedAddress) {
            await get().detectLocation();
          }
        } catch (error) {
          console.error('Failed to fetch default address:', error);
          if (!get().selectedAddress) {
            await get().detectLocation();
          }
        } finally {
          set({ isLoading: false });
        }
      },

      detectLocation: async () => {
        if (typeof window === 'undefined' || !navigator.geolocation) {
          return;
        }

        return new Promise<void>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            async (position) => {
              const { latitude, longitude } = position.coords;
              try {
                const res = await fetch(
                  `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
                );
                const data = res.ok ? await res.json() : null;
                const addr = data?.address ?? {};

                const address: Address = {
                  id: `temp-geo-${Date.now()}`,
                  street:
                    addr.road ||
                    addr.neighbourhood ||
                    addr.suburb ||
                    addr.pedestrian ||
                    'Current Location',
                  city: addr.city || addr.town || addr.province || addr.village || 'Karabük',
                  state: addr.state || addr.province || '',
                  zipCode: addr.postcode || '',
                  country: addr.country || 'Turkey',
                  isDefault: true,
                  label: 'Current Location',
                  latitude,
                  longitude,
                };

                set({ selectedAddress: address });
              } catch (error) {
                console.error('Reverse geocoding failed:', error);
                set({
                  selectedAddress: {
                    id: `temp-geo-${Date.now()}`,
                    street: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
                    city: 'Karabük',
                    state: 'Karabük',
                    zipCode: '',
                    country: 'Turkey',
                    isDefault: true,
                    label: 'Current Location',
                    latitude,
                    longitude,
                  },
                });
              } finally {
                resolve();
              }
            },
            () => {
              resolve();
            },
            { timeout: 8000 }
          );
        });
      },
    }),
    {
      name: 'replate-address',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        selectedAddress: state.selectedAddress,
        ownerUserId: state.ownerUserId,
      }),
    }
  )
);
