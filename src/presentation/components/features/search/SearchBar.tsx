// Instant Autocomplete Search Bar Component (Unified with /search Page)
'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, Clock, TrendingUp, Store, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface SearchResult {
  id: string;
  type: 'restaurant' | 'menuItem';
  name: string;
  description?: string;
  restaurantName?: string;
  restaurantSlug?: string;
  imageUrl?: string;
}

const TRENDING_LINKS = [
  { label: 'Nightly Rescue Deals', href: '/rescue' },
  { label: 'Free Delivery', href: '/search?freeDelivery=true' },
  { label: 'Top Rated Turkish', href: '/search?category=turkish' },
];

interface SearchBarProps {
  className?: string;
  variant?: 'navbar' | 'hero';
  initialQuery?: string;
}

export function SearchBar({
  className = '',
  variant = 'navbar',
  initialQuery = '',
}: SearchBarProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [prevInitialQuery, setPrevInitialQuery] = useState(initialQuery);
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  if (initialQuery !== prevInitialQuery) {
    setPrevInitialQuery(initialQuery);
    setQuery(initialQuery);
  }

  const loadRecentSearches = () => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem('recentSearches');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.slice(0, 5));
        }
      } catch {
        // Ignore malformed localStorage
      }
    }
  };

  const addToRecentSearches = (term: string) => {
    if (!term.trim()) return;
    const newSearches = [term, ...recentSearches.filter((s) => s !== term)].slice(0, 5);
    setRecentSearches(newSearches);
    localStorage.setItem('recentSearches', JSON.stringify(newSearches));
  };

  const handleSearch = useCallback(async (searchQuery: string) => {
    if (!searchQuery.trim()) {
      setResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const params = new URLSearchParams({ q: searchQuery.trim(), limit: '8' });
      const response = await fetch(`/api/search?${params.toString()}`);
      const data = await response.json();

      if (response.ok) {
        const restaurantResults: SearchResult[] =
          data.restaurants?.map(
            (r: {
              id: string;
              name: string;
              slug: string;
              description?: string;
              imageUrl?: string;
            }) => ({
              id: r.id,
              type: 'restaurant' as const,
              name: r.name,
              description: r.description,
              restaurantSlug: r.slug,
              imageUrl: r.imageUrl,
            })
          ) || [];

        const menuItemResults: SearchResult[] =
          data.menuItems?.map(
            (m: {
              id: string;
              name: string;
              description?: string;
              imageUrl?: string;
              restaurant?: { name: string; slug: string };
            }) => ({
              id: m.id,
              type: 'menuItem' as const,
              name: m.name,
              description: m.description,
              restaurantName: m.restaurant?.name,
              restaurantSlug: m.restaurant?.slug,
              imageUrl: m.imageUrl,
            })
          ) || [];

        setResults([...restaurantResults, ...menuItemResults]);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Debounced live autocomplete
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      handleSearch(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, isOpen, handleSearch]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (trimmed) {
      addToRecentSearches(trimmed);
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push('/search');
    }
    setIsOpen(false);
  };

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit}>
        <div
          className={`relative flex items-center ${
            isHero ? 'bg-white rounded-2xl shadow-xl' : 'bg-gray-100 rounded-xl'
          }`}
        >
          <Search
            className={`absolute left-4 ${
              isHero ? 'w-6 h-6 text-gray-400' : 'w-4 h-4 text-gray-400'
            }`}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => {
              loadRecentSearches();
              setIsOpen(true);
            }}
            placeholder="Search restaurants, kebabs, pizza, dishes..."
            className={`w-full bg-transparent border-none outline-none text-gray-900 placeholder:text-gray-400 ${
              isHero ? 'pl-14 pr-12 py-4 text-lg' : 'pl-10 pr-10 py-2.5 text-sm'
            }`}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setResults([]);
                inputRef.current?.focus();
              }}
              className={`absolute ${isHero ? 'right-4' : 'right-3'} text-gray-400 hover:text-gray-600`}
            >
              <X className={isHero ? 'w-5 h-5' : 'w-4 h-4'} />
            </button>
          )}
        </div>
      </form>

      {/* Dropdown */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`absolute left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 overflow-hidden z-50 ${
              isHero ? 'max-h-[400px]' : 'max-h-[360px]'
            } overflow-y-auto`}
          >
            {query.trim() ? (
              <div className="p-2">
                {isSearching ? (
                  <div className="p-4 text-center text-gray-500 text-sm">
                    <div className="animate-spin w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full mx-auto mb-2" />
                    Searching...
                  </div>
                ) : results.length > 0 ? (
                  <>
                    {results.filter((r) => r.type === 'restaurant').length > 0 && (
                      <div className="mb-2">
                        <p className="px-3 py-1.5 text-xs font-semibold text-gray-500 uppercase">
                          Restaurants
                        </p>
                        {results
                          .filter((r) => r.type === 'restaurant')
                          .map((result) => (
                            <Link
                              key={result.id}
                              href={`/restaurants/${result.restaurantSlug || result.id}`}
                              onClick={() => {
                                addToRecentSearches(result.name);
                                setIsOpen(false);
                              }}
                              className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <div className="w-9 h-9 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
                                <Store className="w-4 h-4 text-green-600" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-gray-900 text-sm truncate">
                                  {result.name}
                                </p>
                                {result.description && (
                                  <p className="text-xs text-gray-500 truncate">
                                    {result.description}
                                  </p>
                                )}
                              </div>
                            </Link>
                          ))}
                      </div>
                    )}

                    {results.filter((r) => r.type === 'menuItem').length > 0 && (
                      <div>
                        <p className="px-3 py-1.5 text-xs font-semibold text-gray-500 uppercase">
                          Dishes
                        </p>
                        {results
                          .filter((r) => r.type === 'menuItem')
                          .map((result) => (
                            <Link
                              key={result.id}
                              href={`/restaurants/${result.restaurantSlug || ''}`}
                              onClick={() => {
                                addToRecentSearches(result.name);
                                setIsOpen(false);
                              }}
                              className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors"
                            >
                              <div className="w-9 h-9 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
                                <UtensilsCrossed className="w-4 h-4 text-orange-600" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-gray-900 text-sm truncate">
                                  {result.name}
                                </p>
                                <p className="text-xs text-gray-500 truncate">
                                  at {result.restaurantName}
                                </p>
                              </div>
                            </Link>
                          ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        addToRecentSearches(query.trim());
                        router.push(`/search?q=${encodeURIComponent(query.trim())}`);
                        setIsOpen(false);
                      }}
                      className="w-full mt-2 py-2 text-center text-xs font-semibold text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                    >
                      View all results for &ldquo;{query.trim()}&rdquo; →
                    </button>
                  </>
                ) : (
                  <div className="p-4 text-center text-gray-500 text-sm">
                    No results found for &ldquo;{query.trim()}&rdquo;
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4">
                {recentSearches.length > 0 && (
                  <div className="mb-4">
                    <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-2">
                      <Clock className="w-3 h-3" /> Recent Searches
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {recentSearches.map((search) => (
                        <button
                          type="button"
                          key={search}
                          onClick={() => {
                            setQuery(search);
                            router.push(`/search?q=${encodeURIComponent(search)}`);
                            setIsOpen(false);
                          }}
                          className="px-3 py-1.5 bg-gray-100 text-gray-700 text-xs font-medium rounded-full hover:bg-gray-200 transition-colors"
                        >
                          {search}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase mb-2">
                    <TrendingUp className="w-3 h-3" /> Popular Searches
                  </p>
                  <div className="space-y-1">
                    {TRENDING_LINKS.map((item) => (
                      <button
                        type="button"
                        key={item.label}
                        onClick={() => {
                          router.push(item.href);
                          setIsOpen(false);
                        }}
                        className="flex items-center gap-2 w-full p-2 text-left text-sm text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                      >
                        <TrendingUp className="w-4 h-4 text-green-500" />
                        {item.label}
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
  );
}
