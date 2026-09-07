// Advanced Search Bar Component with Filters
'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Clock, TrendingUp, Store, UtensilsCrossed, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { FilterModal, SearchFilters } from './FilterModal';

interface SearchResult {
  id: string;
  type: 'restaurant' | 'menuItem';
  name: string;
  description?: string;
  restaurantName?: string;
  restaurantSlug?: string;
  imageUrl?: string;
}

const TRENDING = ['Nightly Rescue Deals', 'Free Delivery', 'New Restaurants'];

interface SearchBarProps {
  className?: string;
  variant?: 'navbar' | 'hero';
}

export function SearchBar({ className = '', variant = 'navbar' }: SearchBarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filters, setFilters] = useState<SearchFilters>({});
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Load recent searches
  useEffect(() => {
    const saved = localStorage.getItem('recentSearches');
    if (saved) {
      try {
        setRecentSearches(JSON.parse(saved).slice(0, 5));
      } catch (e) {
        console.error('Failed to parse recent searches', e);
      }
    }
  }, []);

  const addToRecentSearches = (term: string) => {
    if (!term.trim()) return;
    const newSearches = [term, ...recentSearches.filter(s => s !== term)].slice(0, 5);
    setRecentSearches(newSearches);
    localStorage.setItem('recentSearches', JSON.stringify(newSearches));
  };

  // Count active filters
  const activeFilterCount = Object.values(filters).filter(v => v !== undefined && v !== '').length;

  // Handle search with API
  const handleSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim() && activeFilterCount === 0) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery);
      if (filters.minPrice) params.set('minPrice', String(filters.minPrice));
      if (filters.maxPrice) params.set('maxPrice', String(filters.maxPrice));
      if (filters.rating) params.set('rating', String(filters.rating));
      if (filters.deliveryTime) params.set('deliveryTime', String(filters.deliveryTime));
      if (filters.cuisineType) params.set('cuisineType', filters.cuisineType);

      const response = await fetch(`/api/search?${params.toString()}`);
      const data = await response.json();

      if (response.ok) {
        const restaurantResults: SearchResult[] = data.restaurants?.map((r: { id: string; name: string; slug: string; description: string; imageUrl: string }) => ({
          id: r.id,
          type: 'restaurant' as const,
          name: r.name,
          description: r.description,
          restaurantSlug: r.slug,
          imageUrl: r.imageUrl,
        })) || [];

        const menuItemResults: SearchResult[] = data.menuItems?.map((m: { id: string; name: string; description: string; imageUrl: string; restaurant: { name: string; slug: string } }) => ({
          id: m.id,
          type: 'menuItem' as const,
          name: m.name,
          description: m.description,
          restaurantName: m.restaurant?.name,
          restaurantSlug: m.restaurant?.slug,
          imageUrl: m.imageUrl,
        })) || [];

        setResults([...restaurantResults, ...menuItemResults]);
      }
    } catch (error) {
      console.error('Search error:', error);
    }
    
    setIsSearching(false);
  }, [filters, activeFilterCount]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      handleSearch(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, handleSearch]);

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle form submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() || activeFilterCount > 0) {
      addToRecentSearches(query.trim());
      
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (filters.minPrice) params.set('minPrice', String(filters.minPrice));
      if (filters.maxPrice) params.set('maxPrice', String(filters.maxPrice));
      if (filters.rating) params.set('rating', String(filters.rating));
      if (filters.deliveryTime) params.set('deliveryTime', String(filters.deliveryTime));
      if (filters.cuisineType) params.set('cuisineType', filters.cuisineType);
      
      router.push(`/search?${params.toString()}`);
      setIsOpen(false);
    }
  };

  const handleApplyFilters = (newFilters: SearchFilters) => {
    setFilters(newFilters);
  };

  const isHero = variant === 'hero';
  const showFilterButton = pathname === '/search';

  return (
    <>
      <div ref={containerRef} className={`relative ${className}`}>
        <form onSubmit={handleSubmit}>
          <div className={`relative flex items-center ${
            isHero 
              ? 'bg-white rounded-2xl shadow-xl' 
              : 'bg-gray-100 rounded-xl'
          }`}>
            <Search className={`absolute left-4 ${isHero ? 'w-6 h-6 text-gray-400' : 'w-5 h-5 text-gray-400'}`} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setIsOpen(true)}
              placeholder="Search restaurants, dishes..."
              className={`w-full bg-transparent border-none outline-none ${
                isHero 
                  ? 'pl-14 pr-24 py-4 text-lg' 
                  : 'pl-11 pr-20 py-2.5 text-sm'
              }`}
            />
            <div className={`absolute ${isHero ? 'right-4' : 'right-3'} flex items-center gap-2`}>
              {query && (
                <button
                  type="button"
                  onClick={() => { setQuery(''); setResults([]); }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className={isHero ? 'w-5 h-5' : 'w-4 h-4'} />
                </button>
              )}
              {showFilterButton && (
                <button
                  type="button"
                  onClick={() => setIsFilterOpen(true)}
                  className={`relative p-2 rounded-lg transition-colors ${
                    activeFilterCount > 0 
                      ? 'bg-green-100 text-green-600' 
                      : 'hover:bg-gray-200 text-gray-500'
                  }`}
                  title="Filters"
                >
                  <SlidersHorizontal className={isHero ? 'w-5 h-5' : 'w-4 h-4'} />
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 text-white text-xs rounded-full flex items-center justify-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>
        </form>

        {/* Dropdown */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`absolute left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-50 ${
                isHero ? 'max-h-[400px]' : 'max-h-[350px]'
              } overflow-y-auto`}
            >
              {query || activeFilterCount > 0 ? (
                // Search Results
                <div className="p-2">
                  {isSearching ? (
                    <div className="p-4 text-center text-gray-500">
                      <div className="animate-spin w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full mx-auto mb-2" />
                      Searching...
                    </div>
                  ) : results.length > 0 ? (
                    <>
                      {/* Restaurants */}
                      {results.filter(r => r.type === 'restaurant').length > 0 && (
                        <div className="mb-2">
                          <p className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase">Restaurants</p>
                          {results.filter(r => r.type === 'restaurant').map(result => (
                            <Link
                              key={result.id}
                              href={`/restaurants/${result.restaurantSlug || result.id}`}
                              onClick={() => { addToRecentSearches(result.name); setIsOpen(false); }}
                              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden">
                                <Store className="w-5 h-5 text-gray-400" />
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{result.name}</p>
                                <p className="text-sm text-gray-500">{result.description}</p>
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                      
                      {/* Menu Items */}
                      {results.filter(r => r.type === 'menuItem').length > 0 && (
                        <div>
                          <p className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase">Menu Items</p>
                          {results.filter(r => r.type === 'menuItem').map(result => (
                            <Link
                              key={result.id}
                              href={`/restaurants/${result.restaurantSlug}`}
                              onClick={() => { addToRecentSearches(result.name); setIsOpen(false); }}
                              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center overflow-hidden">
                                <UtensilsCrossed className="w-5 h-5 text-gray-400" />
                              </div>
                              <div>
                                <p className="font-medium text-gray-900">{result.name}</p>
                                <p className="text-sm text-gray-500">at {result.restaurantName}</p>
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="p-4 text-center text-gray-500">
                      No results found{query && ` for "${query}"`}
                    </div>
                  )}
                </div>
              ) : (
                // Default suggestions
                <div className="p-4">
                  {/* Recent Searches */}
                  {recentSearches.length > 0 && (
                    <div className="mb-4">
                      <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-2">
                        <Clock className="w-3 h-3" /> Recent Searches
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.map(search => (
                          <button
                            key={search}
                            onClick={() => { setQuery(search); }}
                            className="px-3 py-1.5 bg-gray-100 text-gray-700 text-sm rounded-full hover:bg-gray-200 transition-colors"
                          >
                            {search}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trending */}
                  <div>
                    <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-2">
                      <TrendingUp className="w-3 h-3" /> Trending
                    </p>
                    <div className="space-y-1">
                      {TRENDING.map(item => (
                        <button
                          key={item}
                          onClick={() => { router.push(`/search?q=${encodeURIComponent(item)}`); setIsOpen(false); }}
                          className="flex items-center gap-2 w-full p-2 text-left text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <TrendingUp className="w-4 h-4 text-green-500" />
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Filter Modal */}
      <FilterModal
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilters}
        initialFilters={filters}
      />
    </>
  );
}
