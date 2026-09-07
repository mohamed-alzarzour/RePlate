import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Address } from '@/types/address';

interface AddressState {
  selectedAddress: Address | null;
  isLoading: boolean;
  
  // Actions
  setSelectedAddress: (address: Address | null) => void;
  fetchDefaultAddress: () => Promise<void>;
  detectLocation: () => Promise<void>;
}

export const useAddressStore = create<AddressState>()(
  persist(
    (set, get) => ({
      selectedAddress: null,
      isLoading: false,

      setSelectedAddress: (address) => set({ selectedAddress: address }),

      fetchDefaultAddress: async () => {
        set({ isLoading: true });
        try {
          const res = await fetch('/api/user/addresses');
          const data = await res.json();
          if (data.success && data.addresses.length > 0) {
            // Find default or first
            const defaultAddr = data.addresses.find((a: Address) => a.isDefault) || data.addresses[0];
          } else {
            // No default address found from API, try browser location if valid
            set({ selectedAddress: null });
            await get().detectLocation();
          }
        } catch (error) {
          console.error('Failed to fetch default address:', error);
          // Fallback to browser location on error
          set({ selectedAddress: null });
          await get().detectLocation();
        } finally {
          set({ isLoading: false });
        }
      },

      detectLocation: async () => {
        if (!navigator.geolocation) {
           console.warn('Geolocation is not supported by this browser.');
           return;
        }

        return new Promise((resolve) => {
           navigator.geolocation.getCurrentPosition(
             async (position) => {
               try {
                 // OpenStreetMap Nominatim for Reverse Geocoding (Free, no API key required for low usage)
                 // In production, use Google Maps or Mapbox
                 const { latitude, longitude } = position.coords;
                 const res = await fetch(
                   `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
                 );
                 const data = await res.json();
                 
                 const address: Address = {
                   id: 'temp-geo-' + Date.now(),
                   street: data.address.road || data.address.suburb || 'Unknown Street',
                   city: data.address.city || data.address.town || data.address.village || 'Unknown City',
                   state: data.address.state || '',
                   zipCode: data.address.postcode || '',
                   country: data.address.country || 'USA',
                   isDefault: true,
                   label: 'Current Location',
                   latitude: latitude,
                   longitude: longitude,
                 };
                 
                 set({ selectedAddress: address });
                 resolve();
               } catch (error) {
                 console.error('Reverse geocoding failed:', error);
                 resolve();
               }
             },
             (error) => {
                console.warn('Geolocation permission denied or failed:', error);
                resolve();
             }
           );
        });
      },
    }),
    {
      name: 'replate-address',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ 
        selectedAddress: state.selectedAddress 
      }),
    }
  )
);
