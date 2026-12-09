// Search Results Page (Powered by /api/search with Coordinates, Unified Filters & Live Favorites)
'use client';

import { useState, useMemo, Suspense, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Grid, List, MapPin } from 'lucide-react';
import {
  SearchBar,
  CategoryCarousel,
  FilterSidebar,
  FilterButton,
  RestaurantGrid,
  type FilterState,
  type Restaurant,
} from '@/presentation/components/features/search';
import { useAddressStore } from '@/presentation/stores/addressStore';
import { AddressSelectionModal } from '@/presentation/components/features/address/AddressSelectionModal';

const DEFAULT_FILTERS: FilterState = {
  sortBy: 'rating',
  dietary: [],
  priceRange: [],
  minRating: 0,
  maxDeliveryTime: null,
  freeDelivery: false,
  rescueOnly: false,
};

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.get('q') || '';
  const categoryParam = searchParams.get('category') || '';
  const freeDeliveryParam = searchParams.get('freeDelivery') === 'true';

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [loadedQueryKey, setLoadedQueryKey] = useState<string>('');
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...DEFAULT_FILTERS,
    freeDelivery: freeDeliveryParam,
  }));
  const [prevFreeDeliveryParam, setPrevFreeDeliveryParam] = useState(freeDeliveryParam);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const { selectedAddress, fetchDefaultAddress } = useAddressStore();
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  const selectedCategory = categoryParam;

  if (freeDeliveryParam !== prevFreeDeliveryParam) {
    setPrevFreeDeliveryParam(freeDeliveryParam);
    if (freeDeliveryParam) {
      setFilters((prev) => ({ ...prev, freeDelivery: true }));
    }
  }

  useEffect(() => {
    if (!selectedAddress) {
      fetchDefaultAddress();
    }
  }, [selectedAddress, fetchDefaultAddress]);

  // Load user's favorite restaurant IDs (gracefully skipped for guests)
  useEffect(() => {
    fetch('/api/favorites')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.favorites)) {
          setFavoriteIds(new Set(data.favorites.map((f: { id: string }) => f.id)));
        }
      })
      .catch(() => {
        // Guest user
      });
  }, []);

  const handleCategorySelect = (cat: string) => {
    const nextCat = cat === selectedCategory ? '' : cat;
    const params = new URLSearchParams(searchParams.toString());
    if (nextCat) {
      params.set('category', nextCat);
    } else {
      params.delete('category');
    }
    router.replace(`/search${params.toString() ? `?${params.toString()}` : ''}`, { scroll: false });
  };

  // Build deterministic query string for server-side /api/search
  const searchQueryString = useMemo(() => {
    const params = new URLSearchParams({ limit: '50' });
    if (query.trim()) params.set('q', query.trim());
    if (selectedCategory) params.set('cuisineType', selectedCategory);
    if (filters.minRating > 0) params.set('minRating', String(filters.minRating));
    if (filters.maxDeliveryTime) params.set('maxDeliveryTime', String(filters.maxDeliveryTime));
    if (filters.freeDelivery) params.set('freeDelivery', 'true');
    if (filters.dietary.length === 1) params.set('dietary', filters.dietary[0]);
    if (filters.priceRange.length === 1) {
      params.set('priceLevel', String(filters.priceRange[0].length));
    }

    if (selectedAddress?.latitude && selectedAddress?.longitude) {
      params.set('lat', String(selectedAddress.latitude));
      params.set('lng', String(selectedAddress.longitude));
    }

    const apiSort =
      filters.sortBy === 'priceLow' || filters.sortBy === 'priceHigh' ? 'price' : filters.sortBy;
    params.set('sortBy', apiSort);
    return params.toString();
  }, [query, selectedCategory, filters, selectedAddress]);

  const isLoading = loadedQueryKey !== searchQueryString;

  useEffect(() => {
    let active = true;
    fetch(`/api/search?${searchQueryString}`)
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (ok && Array.isArray(data.restaurants)) {
          setRestaurants(data.restaurants);
        } else {
          setRestaurants([]);
        }
        setLoadedQueryKey(searchQueryString);
      })
      .catch((error) => {
        if (!active) return;
        console.error('Error searching restaurants:', error);
        setRestaurants([]);
        setLoadedQueryKey(searchQueryString);
      });

    return () => {
      active = false;
    };
  }, [searchQueryString]);

  // Apply multi-select client-side refinements (multi-price, rescueOnly, priceHigh descending)
  const displayedRestaurants = useMemo(() => {
    let list = [...restaurants];

    if (filters.priceRange.length > 1) {
      const levels = new Set(filters.priceRange.map((p) => p.length));
      list = list.filter((r) => levels.has(r.priceLevel));
    }

    if (filters.rescueOnly) {
      list = list.filter((r) => r.hasRescueDeals || r.isRescueActive);
    }

    if (filters.sortBy === 'priceHigh') {
      list.sort((a, b) => b.priceLevel - a.priceLevel);
    } else if (filters.sortBy === 'priceLow') {
      list.sort((a, b) => a.priceLevel - b.priceLevel);
    }

    return list;
  }, [restaurants, filters.priceRange, filters.rescueOnly, filters.sortBy]);

  const activeFilterCount = [
    filters.dietary.length > 0,
    filters.priceRange.length > 0,
    filters.minRating > 0,
    filters.maxDeliveryTime !== null,
    filters.freeDelivery,
    Boolean(filters.rescueOnly),
  ].filter(Boolean).length;

  const handleFavoriteChange = (id: string, isNowFavorite: boolean) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (isNowFavorite) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Search Header */}
      <div className="bg-white border-b border-gray-100 sticky top-16 z-30">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col gap-3">
            <SearchBar className="max-w-2xl" initialQuery={query} />
            <CategoryCarousel
              selectedCategory={selectedCategory}
              onCategorySelect={handleCategorySelect}
            />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="container mx-auto px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 capitalize">
              {query
                ? `Results for "${query}"`
                : selectedCategory
                  ? `${selectedCategory.replace(/_/g, ' ')} Restaurants`
                  : 'All Restaurants'}
            </h1>
            <p className="text-gray-500 text-sm">
              {isLoading
                ? 'Searching restaurants...'
                : `${displayedRestaurants.length} restaurant${displayedRestaurants.length === 1 ? '' : 's'} found`}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <button
                type="button"
                aria-label="Grid view"
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'grid' ? 'bg-white shadow text-gray-900' : 'text-gray-500'
                }`}
              >
                <Grid className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="List view"
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500'
                }`}
              >
                <List className="w-5 h-5" />
              </button>
            </div>

            <FilterButton onClick={() => setIsFilterOpen(true)} activeCount={activeFilterCount} />
          </div>
        </div>

        {/* Location Notice */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 mb-6 p-3 bg-blue-50 rounded-xl text-blue-800"
        >
          <MapPin className="w-5 h-5 flex-shrink-0 text-blue-600" />
          <span className="text-sm">
            Delivering to{' '}
            <strong>{selectedAddress ? selectedAddress.street : 'your current area'}</strong>
            {selectedAddress?.city && (
              <span className="text-blue-600 ml-1">({selectedAddress.city})</span>
            )}
          </span>
          <button
            type="button"
            onClick={() => setIsAddressModalOpen(true)}
            className="ml-auto text-sm font-semibold hover:underline"
          >
            Change
          </button>
        </motion.div>

        {/* Restaurant Grid with Loading Skeleton */}
        <RestaurantGrid
          restaurants={displayedRestaurants}
          variant={viewMode}
          loading={isLoading}
          favoriteIds={favoriteIds}
          onFavoriteChange={handleFavoriteChange}
        />
      </div>

      <FilterSidebar
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        filters={filters}
        onFiltersChange={setFilters}
      />

      <AddressSelectionModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
      />
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
