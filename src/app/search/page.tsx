// Search Results Page
'use client';

import { useState, useMemo, Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Grid, List, MapPin } from 'lucide-react';
import { 
  SearchBar, 
  CategoryCarousel, 
  FilterSidebar, 
  FilterButton, 
  RestaurantGrid,
  type FilterState,
  type Restaurant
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
};


function SearchContent() {
  const searchParams = useSearchParams();
  const query = searchParams.get('q') || '';
  const categoryParam = searchParams.get('category') || '';

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedCategory, setSelectedCategory] = useState(categoryParam);
  const { selectedAddress, fetchDefaultAddress } = useAddressStore();
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  useEffect(() => {
    if (!selectedAddress) {
      fetchDefaultAddress();
    }
  }, [selectedAddress, fetchDefaultAddress]);

  // Fetch restaurants
  useEffect(() => {
    async function fetchRestaurants() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/restaurants');
        const data = await res.json();
        if (data.success) {
          setRestaurants(data.restaurants);
        }
      } catch (error) {
        console.error('Error fetching restaurants:', error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchRestaurants();
  }, []);

  // Filter and sort restaurants
  const filteredRestaurants = useMemo(() => {
    let result = [...restaurants];

    // Search query filter
    if (query) {
      const lowerQuery = query.toLowerCase();
      result = result.filter(r => 
        r.name.toLowerCase().includes(lowerQuery) ||
        r.cuisineTypes.some(c => c.toLowerCase().includes(lowerQuery))
      );
    }

    // Category filter
    if (selectedCategory) {
      result = result.filter(r => 
        r.cuisineTypes.some(c => c.toLowerCase().includes(selectedCategory.toLowerCase()))
      );
    }

    // Free delivery filter
    if (filters.freeDelivery) {
      result = result.filter(r => r.deliveryFee === 0);
    }

    // Min rating filter
    if (filters.minRating > 0) {
      result = result.filter(r => r.rating >= filters.minRating);
    }

    // Max delivery time filter
    if (filters.maxDeliveryTime) {
      result = result.filter(r => r.deliveryTimeMax <= filters.maxDeliveryTime!);
    }

    // Price range filter
    if (filters.priceRange.length > 0) {
      result = result.filter(r => {
        const priceSymbol = '$'.repeat(r.priceLevel) as '$' | '$$' | '$$$' | '$$$$';
        return filters.priceRange.includes(priceSymbol);
      });
    }

    // Dietary filter (mock logic preserved as DB might not have tags yet)
    if (filters.dietary.length > 0) {
       // Simple matching if cuisine types contain dietary keywords
       const dietaryKeywords = filters.dietary.map(d => d.toLowerCase());
       result = result.filter(r => 
         r.cuisineTypes.some(c => dietaryKeywords.some(keyword => c.toLowerCase().includes(keyword)))
       );
    }

    // Sort
    switch (filters.sortBy) {
      case 'rating':
        result.sort((a, b) => b.rating - a.rating);
        break;
      case 'deliveryTime':
        result.sort((a, b) => a.deliveryTimeMin - b.deliveryTimeMin);
        break;
      case 'priceLow': // priceLevel isn't in DB yet so it defaults to 2, sorting won't do much but logic is fine
        result.sort((a, b) => a.priceLevel - b.priceLevel);
        break;
      case 'priceHigh':
        result.sort((a, b) => b.priceLevel - a.priceLevel);
        break;
    }

    return result;
  }, [query, selectedCategory, filters, restaurants]);

  const activeFilterCount = [
    filters.dietary.length > 0,
    filters.priceRange.length > 0,
    filters.minRating > 0,
    filters.maxDeliveryTime !== null,
    filters.freeDelivery,
  ].filter(Boolean).length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Search Header */}
      <div className="bg-white border-b border-gray-100 sticky top-16 z-30">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-col gap-4">
            {/* Search Bar */}
            <SearchBar className="max-w-2xl" />
            
            {/* Category Carousel */}
            <CategoryCarousel 
              selectedCategory={selectedCategory}
              onCategorySelect={(cat) => setSelectedCategory(cat === selectedCategory ? '' : cat)}
            />
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="container mx-auto px-4 py-6">
        {/* Results Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              {query ? `Results for "${query}"` : selectedCategory ? `${selectedCategory} Restaurants` : 'All Restaurants'}
            </h1>
            <p className="text-gray-500">{filteredRestaurants.length} restaurants found</p>
          </div>

          <div className="flex items-center gap-3">
            {/* View Toggle */}
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'grid' ? 'bg-white shadow text-gray-900' : 'text-gray-500'
                }`}
              >
                <Grid className="w-5 h-5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg transition-colors ${
                  viewMode === 'list' ? 'bg-white shadow text-gray-900' : 'text-gray-500'
                }`}
              >
                <List className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Button */}
            <FilterButton onClick={() => setIsFilterOpen(true)} activeCount={activeFilterCount} />
          </div>
        </div>

        {/* Location Notice */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-2 mb-6 p-3 bg-blue-50 rounded-xl text-blue-700"
        >
          <MapPin className="w-5 h-5" />
          <span className="text-sm">
            Showing restaurants near <strong>{selectedAddress ? selectedAddress.street : 'The current location.'}</strong>
            {selectedAddress?.city && <span className="text-gray-500 ml-1">({selectedAddress.city})</span>}
          </span>
          <button 
            onClick={() => setIsAddressModalOpen(true)}
            className="ml-auto text-sm font-medium hover:underline"
          >
            Change
          </button>
        </motion.div>

        {/* Restaurant Grid */}
        <RestaurantGrid restaurants={filteredRestaurants} variant={viewMode} />
      </div>

      {/* Filter Sidebar */}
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
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full" />
      </div>
    }>
      <SearchContent />
    </Suspense>
  );
}
