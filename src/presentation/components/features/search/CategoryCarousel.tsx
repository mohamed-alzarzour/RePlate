// Category Carousel Component (Aligned with Prisma CuisineType Enum)
'use client';

import { useRef } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  bgColor: string;
}

const CATEGORIES: Category[] = [
  { id: 'turkish', name: 'Turkish', icon: '🥙', color: 'text-amber-700', bgColor: 'bg-amber-100' },
  { id: 'burgers', name: 'Burgers', icon: '🍔', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  { id: 'pizza', name: 'Pizza', icon: '🍕', color: 'text-red-600', bgColor: 'bg-red-100' },
  { id: 'italian', name: 'Italian', icon: '🍝', color: 'text-rose-600', bgColor: 'bg-rose-100' },
  { id: 'sushi', name: 'Sushi', icon: '🍣', color: 'text-pink-600', bgColor: 'bg-pink-100' },
  { id: 'salad', name: 'Salads', icon: '🥗', color: 'text-green-600', bgColor: 'bg-green-100' },
  { id: 'desserts', name: 'Desserts', icon: '🍰', color: 'text-purple-600', bgColor: 'bg-purple-100' },
  { id: 'bakery', name: 'Bakery', icon: '🥐', color: 'text-amber-600', bgColor: 'bg-amber-100' },
  { id: 'coffee', name: 'Coffee', icon: '☕', color: 'text-amber-800', bgColor: 'bg-amber-100' },
  { id: 'mediterranean', name: 'Mediterranean', icon: '🫒', color: 'text-teal-600', bgColor: 'bg-teal-100' },
  { id: 'healthy', name: 'Healthy', icon: '🥑', color: 'text-emerald-600', bgColor: 'bg-emerald-100' },
  { id: 'vegan', name: 'Vegan', icon: '🌱', color: 'text-green-700', bgColor: 'bg-green-100' },
  { id: 'breakfast', name: 'Breakfast', icon: '🥞', color: 'text-yellow-700', bgColor: 'bg-yellow-100' },
  { id: 'seafood', name: 'Seafood', icon: '🦐', color: 'text-sky-600', bgColor: 'bg-sky-100' },
  { id: 'fast_food', name: 'Fast Food', icon: '🍟', color: 'text-orange-700', bgColor: 'bg-orange-100' },
];

interface CategoryCarouselProps {
  selectedCategory?: string;
  onCategorySelect?: (categoryId: string) => void;
}

export function CategoryCarousel({ selectedCategory, onCategorySelect }: CategoryCarouselProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -220 : 220,
        behavior: 'smooth',
      });
    }
  };

  const normalizedSelected = selectedCategory?.toLowerCase();

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Scroll categories left"
        onClick={() => scroll('left')}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-white shadow-lg rounded-full hover:bg-gray-50 transition-colors hidden md:flex"
      >
        <ChevronLeft className="w-5 h-5 text-gray-600" />
      </button>

      <button
        type="button"
        aria-label="Scroll categories right"
        onClick={() => scroll('right')}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-white shadow-lg rounded-full hover:bg-gray-50 transition-colors hidden md:flex"
      >
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>

      <div
        ref={scrollContainerRef}
        className="flex gap-3 overflow-x-auto scrollbar-hide px-2 md:px-10 py-3 snap-x snap-mandatory"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {CATEGORIES.map((category, index) => {
          const isSelected = normalizedSelected === category.id;
          return (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.03, 0.3) }}
              className="snap-start"
            >
              {onCategorySelect ? (
                <button
                  type="button"
                  onClick={() => onCategorySelect(category.id)}
                  className={`flex flex-col items-center gap-1.5 px-4 py-3 rounded-2xl min-w-[92px] transition-all ${
                    isSelected
                      ? `${category.bgColor} ring-2 ring-offset-2 ring-green-500`
                      : 'bg-white hover:bg-gray-50 shadow-sm border border-gray-100'
                  }`}
                >
                  <span className="text-2xl">{category.icon}</span>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      isSelected ? category.color : 'text-gray-700'
                    }`}
                  >
                    {category.name}
                  </span>
                </button>
              ) : (
                <Link
                  href={`/search?category=${category.id}`}
                  className="flex flex-col items-center gap-1.5 px-4 py-3 rounded-2xl min-w-[92px] bg-white hover:bg-gray-50 shadow-sm border border-gray-100 transition-all hover:shadow-md"
                >
                  <span className="text-2xl">{category.icon}</span>
                  <span className="text-xs font-semibold text-gray-700 whitespace-nowrap">
                    {category.name}
                  </span>
                </Link>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
