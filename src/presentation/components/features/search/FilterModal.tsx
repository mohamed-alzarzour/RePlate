// Filter Modal Component for Search
'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, SlidersHorizontal, Star, Clock, DollarSign } from 'lucide-react';

interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (filters: SearchFilters) => void;
  initialFilters?: SearchFilters;
}

export interface SearchFilters {
  minPrice?: number;
  maxPrice?: number;
  priceLevel?: number; // 1=$, 2=$$, 3=$$$
  rating?: number;
  deliveryTime?: number;
  cuisineType?: string;
  dietary?: string[]; // Halal, Vegan, Gluten-Free
}

const CUISINE_OPTIONS = [
  'AMERICAN', 'CHINESE', 'INDIAN', 'ITALIAN', 'JAPANESE', 
  'KOREAN', 'MEXICAN', 'THAI', 'MEDITERRANEAN', 'FAST_FOOD',
  'PIZZA', 'BURGERS', 'HEALTHY', 'VEGETARIAN', 'VEGAN'
];

const DELIVERY_OPTIONS = [
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '45 min', value: 45 },
  { label: '60 min', value: 60 },
];

const RATING_OPTIONS = [4.5, 4.0, 3.5, 3.0];

const PRICE_LEVELS = [
  { label: '₺', value: 1, description: 'Under ₺100' },
  { label: '₺₺', value: 2, description: '₺100 - ₺250' },
  { label: '₺₺₺', value: 3, description: 'Over ₺250' },
];

const DIETARY_OPTIONS = ['Halal', 'Vegan', 'Vegetarian', 'Gluten-Free'];

export function FilterModal({ isOpen, onClose, onApply, initialFilters = {} }: FilterModalProps) {
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);

  const handleApply = () => {
    onApply(filters);
    onClose();
  };

  const handleClear = () => {
    setFilters({});
  };

  const activeFilterCount = Object.values(filters).filter(v => v !== undefined && v !== '').length;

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
            className="fixed inset-0 bg-black/50 z-40"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-white shadow-2xl z-50 overflow-y-auto"
          >
            {/* Header */}
            <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-green-600" />
                <h2 className="text-xl font-bold">Filters</h2>
                {activeFilterCount > 0 && (
                  <span className="bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-8">
              {/* Price Range */}
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <DollarSign className="w-5 h-5 text-gray-500" />
                  <h3 className="font-semibold text-gray-900">Price Range</h3>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex-1">
                    <label className="text-sm text-gray-500 mb-1 block">Min (₺)</label>
                    <input
                      type="number"
                      min="0"
                      value={filters.minPrice || ''}
                      onChange={(e) => setFilters({ ...filters, minPrice: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="0"
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                  <span className="text-gray-400 mt-6">—</span>
                  <div className="flex-1">
                    <label className="text-sm text-gray-500 mb-1 block">Max (₺)</label>
                    <input
                      type="number"
                      min="0"
                      value={filters.maxPrice || ''}
                      onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="500"
                      className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* Price Level Buttons */}
              <div>
                <h4 className="text-sm text-gray-500 mb-3">Quick Select</h4>
                <div className="flex gap-2">
                  {PRICE_LEVELS.map((level) => (
                    <button
                      key={level.value}
                      onClick={() => setFilters({ 
                        ...filters, 
                        priceLevel: filters.priceLevel === level.value ? undefined : level.value 
                      })}
                      className={`flex-1 py-3 rounded-xl border-2 transition-all ${
                        filters.priceLevel === level.value
                          ? 'bg-green-500 text-white border-green-500'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-green-300'
                      }`}
                    >
                      <span className="text-lg font-bold">{level.label}</span>
                      <p className="text-xs opacity-75">{level.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Rating */}
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Star className="w-5 h-5 text-gray-500" />
                  <h3 className="font-semibold text-gray-900">Minimum Rating</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {RATING_OPTIONS.map((rating) => (
                    <button
                      key={rating}
                      onClick={() => setFilters({ ...filters, rating: filters.rating === rating ? undefined : rating })}
                      className={`flex items-center gap-1 px-4 py-2 rounded-full border transition-all ${
                        filters.rating === rating
                          ? 'bg-green-500 text-white border-green-500'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-green-300'
                      }`}
                    >
                      <Star className="w-4 h-4 fill-current" />
                      {rating}+
                    </button>
                  ))}
                </div>
              </div>

              {/* Delivery Time */}
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Clock className="w-5 h-5 text-gray-500" />
                  <h3 className="font-semibold text-gray-900">Delivery Time</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {DELIVERY_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setFilters({ 
                        ...filters, 
                        deliveryTime: filters.deliveryTime === option.value ? undefined : option.value 
                      })}
                      className={`px-4 py-2 rounded-full border transition-all ${
                        filters.deliveryTime === option.value
                          ? 'bg-green-500 text-white border-green-500'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-green-300'
                      }`}
                    >
                      Under {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cuisine Type */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">Cuisine Type</h3>
                <div className="flex flex-wrap gap-2">
                  {CUISINE_OPTIONS.map((cuisine) => (
                    <button
                      key={cuisine}
                      onClick={() => setFilters({ 
                        ...filters, 
                        cuisineType: filters.cuisineType === cuisine ? undefined : cuisine 
                      })}
                      className={`px-3 py-1.5 text-sm rounded-full border transition-all ${
                        filters.cuisineType === cuisine
                          ? 'bg-green-500 text-white border-green-500'
                          : 'bg-white text-gray-700 border-gray-200 hover:border-green-300'
                      }`}
                    >
                      {cuisine.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dietary Options */}
              <div>
                <h3 className="font-semibold text-gray-900 mb-4">🥗 Dietary Preferences</h3>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((diet) => {
                    const isSelected = filters.dietary?.includes(diet);
                    return (
                      <button
                        key={diet}
                        onClick={() => {
                          const current = filters.dietary || [];
                          setFilters({
                            ...filters,
                            dietary: isSelected 
                              ? current.filter(d => d !== diet)
                              : [...current, diet]
                          });
                        }}
                        className={`px-4 py-2 rounded-full border-2 transition-all ${
                          isSelected
                            ? 'bg-green-500 text-white border-green-500'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-green-300'
                        }`}
                      >
                        {diet === 'Halal' && '☪️ '}
                        {diet === 'Vegan' && '🌱 '}
                        {diet === 'Vegetarian' && '🥬 '}
                        {diet === 'Gluten-Free' && '🌾 '}
                        {diet}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="sticky bottom-0 bg-white border-t px-6 py-4 flex gap-3">
              <button
                onClick={handleClear}
                className="flex-1 px-6 py-3 border border-gray-200 text-gray-700 rounded-xl font-medium hover:bg-gray-50 transition-colors"
              >
                Clear All
              </button>
              <button
                onClick={handleApply}
                className="flex-1 px-6 py-3 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
              >
                Apply Filters
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
