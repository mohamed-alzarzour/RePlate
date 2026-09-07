// Filter Sidebar/Modal Component
'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  SlidersHorizontal, 
  Star, 
  Clock, 
  DollarSign, 
  Leaf,
  Check,
  RotateCcw
} from 'lucide-react';

export type SortOption = 'rating' | 'deliveryTime' | 'priceLow' | 'priceHigh';
export type DietaryFilter = 'vegetarian' | 'vegan' | 'halal' | 'glutenFree';
export type PriceRange = '$' | '$$' | '$$$' | '$$$$';

export interface FilterState {
  sortBy: SortOption;
  dietary: DietaryFilter[];
  priceRange: PriceRange[];
  minRating: number;
  maxDeliveryTime: number | null;
  freeDelivery: boolean;
}

const DEFAULT_FILTERS: FilterState = {
  sortBy: 'rating',
  dietary: [],
  priceRange: [],
  minRating: 0,
  maxDeliveryTime: null,
  freeDelivery: false,
};

interface FilterSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  filters: FilterState;
  onFiltersChange: (filters: FilterState) => void;
  variant?: 'sidebar' | 'modal';
}

const SORT_OPTIONS: { value: SortOption; label: string; icon: React.ReactNode }[] = [
  { value: 'rating', label: 'Rating (High to Low)', icon: <Star className="w-4 h-4" /> },
  { value: 'deliveryTime', label: 'Delivery Time (Fastest)', icon: <Clock className="w-4 h-4" /> },
  { value: 'priceLow', label: 'Price (Low to High)', icon: <DollarSign className="w-4 h-4" /> },
  { value: 'priceHigh', label: 'Price (High to Low)', icon: <DollarSign className="w-4 h-4" /> },
];

const DIETARY_OPTIONS: { value: DietaryFilter; label: string; icon: string }[] = [
  { value: 'vegetarian', label: 'Vegetarian', icon: '🥬' },
  { value: 'vegan', label: 'Vegan', icon: '🌱' },
  { value: 'halal', label: 'Halal', icon: '☪️' },
  { value: 'glutenFree', label: 'Gluten Free', icon: '🌾' },
];

const PRICE_OPTIONS: PriceRange[] = ['$', '$$', '$$$', '$$$$'];

const RATING_OPTIONS = [4.5, 4.0, 3.5, 3.0];

const DELIVERY_TIME_OPTIONS = [15, 30, 45, 60];

export function FilterSidebar({ 
  isOpen, 
  onClose, 
  filters, 
  onFiltersChange,
  variant = 'modal' 
}: FilterSidebarProps) {
  const [localFilters, setLocalFilters] = useState<FilterState>(filters);

  const updateFilter = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    setLocalFilters(prev => ({ ...prev, [key]: value }));
  };

  const toggleArrayFilter = <T extends string>(array: T[], value: T): T[] => {
    return array.includes(value) 
      ? array.filter(v => v !== value)
      : [...array, value];
  };

  const applyFilters = () => {
    onFiltersChange(localFilters);
    onClose();
  };

  const resetFilters = () => {
    setLocalFilters(DEFAULT_FILTERS);
  };

  const activeFilterCount = [
    localFilters.dietary.length > 0,
    localFilters.priceRange.length > 0,
    localFilters.minRating > 0,
    localFilters.maxDeliveryTime !== null,
    localFilters.freeDelivery,
  ].filter(Boolean).length;

  const content = (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-gray-700" />
          <h2 className="text-lg font-bold text-gray-900">Filters</h2>
          {activeFilterCount > 0 && (
            <span className="px-2 py-0.5 bg-green-500 text-white text-xs rounded-full">
              {activeFilterCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={resetFilters}
            className="flex items-center gap-1 px-3 py-1 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>
      </div>

      {/* Filter Sections */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Sort By */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Sort By</h3>
          <div className="space-y-2">
            {SORT_OPTIONS.map(option => (
              <button
                key={option.value}
                onClick={() => updateFilter('sortBy', option.value)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl transition-colors ${
                  localFilters.sortBy === option.value
                    ? 'bg-green-50 text-green-700 border-2 border-green-500'
                    : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border-2 border-transparent'
                }`}
              >
                {option.icon}
                <span className="font-medium">{option.label}</span>
                {localFilters.sortBy === option.value && (
                  <Check className="w-4 h-4 ml-auto" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Dietary */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Dietary Preferences</h3>
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map(option => (
              <button
                key={option.value}
                onClick={() => updateFilter('dietary', toggleArrayFilter(localFilters.dietary, option.value))}
                className={`flex items-center gap-2 px-4 py-2 rounded-full transition-colors ${
                  localFilters.dietary.includes(option.value)
                    ? 'bg-green-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <span>{option.icon}</span>
                <span className="font-medium">{option.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Price Range */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Price Range</h3>
          <div className="flex gap-2">
            {PRICE_OPTIONS.map(price => (
              <button
                key={price}
                onClick={() => updateFilter('priceRange', toggleArrayFilter(localFilters.priceRange, price))}
                className={`flex-1 py-3 rounded-xl font-medium transition-colors ${
                  localFilters.priceRange.includes(price)
                    ? 'bg-green-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {price}
              </button>
            ))}
          </div>
        </div>

        {/* Min Rating */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Minimum Rating</h3>
          <div className="flex flex-wrap gap-2">
            {RATING_OPTIONS.map(rating => (
              <button
                key={rating}
                onClick={() => updateFilter('minRating', localFilters.minRating === rating ? 0 : rating)}
                className={`flex items-center gap-1 px-4 py-2 rounded-full transition-colors ${
                  localFilters.minRating === rating
                    ? 'bg-yellow-400 text-yellow-900'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Star className="w-4 h-4 fill-current" />
                <span className="font-medium">{rating}+</span>
              </button>
            ))}
          </div>
        </div>

        {/* Delivery Time */}
        <div>
          <h3 className="font-semibold text-gray-900 mb-3">Max Delivery Time</h3>
          <div className="flex flex-wrap gap-2">
            {DELIVERY_TIME_OPTIONS.map(time => (
              <button
                key={time}
                onClick={() => updateFilter('maxDeliveryTime', localFilters.maxDeliveryTime === time ? null : time)}
                className={`flex items-center gap-1 px-4 py-2 rounded-full transition-colors ${
                  localFilters.maxDeliveryTime === time
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span className="font-medium">{time} min</span>
              </button>
            ))}
          </div>
        </div>

        {/* Free Delivery */}
        <div>
          <button
            onClick={() => updateFilter('freeDelivery', !localFilters.freeDelivery)}
            className={`w-full flex items-center justify-between p-4 rounded-xl transition-colors ${
              localFilters.freeDelivery
                ? 'bg-green-50 border-2 border-green-500'
                : 'bg-gray-50 border-2 border-transparent hover:bg-gray-100'
            }`}
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">🚚</span>
              <span className="font-medium text-gray-900">Free Delivery Only</span>
            </div>
            <div className={`w-12 h-6 rounded-full transition-colors ${
              localFilters.freeDelivery ? 'bg-green-500' : 'bg-gray-300'
            }`}>
              <motion.div
                animate={{ x: localFilters.freeDelivery ? 24 : 0 }}
                className="w-6 h-6 bg-white rounded-full shadow"
              />
            </div>
          </button>
        </div>
      </div>

      {/* Apply Button */}
      <div className="p-4 border-t border-gray-100">
        <button
          onClick={applyFilters}
          className="w-full py-3 bg-green-500 text-white rounded-xl font-semibold hover:bg-green-600 transition-colors"
        >
          Apply Filters
        </button>
      </div>
    </div>
  );

  if (variant === 'sidebar') {
    return (
      <div className={`w-80 bg-white border-r border-gray-100 h-full ${isOpen ? '' : 'hidden'}`}>
        {content}
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-50"
          />
          
          {/* Modal */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white z-50 shadow-2xl"
          >
            {content}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// Filter Button Component
export function FilterButton({ 
  onClick, 
  activeCount 
}: { 
  onClick: () => void; 
  activeCount: number;
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors"
    >
      <SlidersHorizontal className="w-5 h-5" />
      Filters
      {activeCount > 0 && (
        <span className="px-2 py-0.5 bg-green-500 text-white text-xs rounded-full">
          {activeCount}
        </span>
      )}
    </motion.button>
  );
}
