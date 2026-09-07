// Category Carousel Component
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
  { id: 'burgers', name: 'Burgers', icon: '🍔', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  { id: 'pizza', name: 'Pizza', icon: '🍕', color: 'text-red-600', bgColor: 'bg-red-100' },
  { id: 'sushi', name: 'Sushi', icon: '🍣', color: 'text-pink-600', bgColor: 'bg-pink-100' },
  { id: 'kebab', name: 'Kebab', icon: '🥙', color: 'text-amber-600', bgColor: 'bg-amber-100' },
  { id: 'salads', name: 'Salads', icon: '🥗', color: 'text-green-600', bgColor: 'bg-green-100' },
  { id: 'desserts', name: 'Desserts', icon: '🍰', color: 'text-purple-600', bgColor: 'bg-purple-100' },
  { id: 'coffee', name: 'Coffee', icon: '☕', color: 'text-brown-600', bgColor: 'bg-amber-100' },
  { id: 'thai', name: 'Thai', icon: '🍜', color: 'text-yellow-600', bgColor: 'bg-yellow-100' },
  { id: 'indian', name: 'Indian', icon: '🍛', color: 'text-orange-600', bgColor: 'bg-orange-100' },
  { id: 'mexican', name: 'Mexican', icon: '🌮', color: 'text-lime-600', bgColor: 'bg-lime-100' },
  { id: 'chinese', name: 'Chinese', icon: '🥡', color: 'text-red-600', bgColor: 'bg-red-100' },
  { id: 'healthy', name: 'Healthy', icon: '🥑', color: 'text-emerald-600', bgColor: 'bg-emerald-100' },
  { id: 'vegan', name: 'Vegan', icon: '🌱', color: 'text-green-600', bgColor: 'bg-green-100' },
  { id: 'breakfast', name: 'Breakfast', icon: '🥞', color: 'text-yellow-600', bgColor: 'bg-yellow-100' },
];

interface CategoryCarouselProps {
  selectedCategory?: string;
  onCategorySelect?: (categoryId: string) => void;
}

export function CategoryCarousel({ selectedCategory, onCategorySelect }: CategoryCarouselProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const scrollAmount = 200;
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div className="relative">
      {/* Scroll Buttons */}
      <button
        onClick={() => scroll('left')}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-white shadow-lg rounded-full hover:bg-gray-50 transition-colors hidden md:flex"
      >
        <ChevronLeft className="w-5 h-5 text-gray-600" />
      </button>
      
      <button
        onClick={() => scroll('right')}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-white shadow-lg rounded-full hover:bg-gray-50 transition-colors hidden md:flex"
      >
        <ChevronRight className="w-5 h-5 text-gray-600" />
      </button>

      {/* Categories */}
      <div
        ref={scrollContainerRef}
        className="flex gap-4 overflow-x-auto scrollbar-hide px-4 md:px-8 py-4 snap-x snap-mandatory"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {CATEGORIES.map((category, index) => (
          <motion.div
            key={category.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className="snap-start"
          >
            {onCategorySelect ? (
              <button
                onClick={() => onCategorySelect(category.id)}
                className={`flex flex-col items-center gap-2 p-4 rounded-2xl min-w-[90px] transition-all ${
                  selectedCategory === category.id
                    ? `${category.bgColor} ring-2 ring-offset-2 ring-green-500`
                    : 'bg-white hover:bg-gray-50 shadow-sm border border-gray-100'
                }`}
              >
                <span className="text-3xl">{category.icon}</span>
                <span className={`text-sm font-medium ${
                  selectedCategory === category.id ? category.color : 'text-gray-700'
                }`}>
                  {category.name}
                </span>
              </button>
            ) : (
              <Link
                href={`/search?category=${category.id}`}
                className="flex flex-col items-center gap-2 p-4 rounded-2xl min-w-[90px] bg-white hover:bg-gray-50 shadow-sm border border-gray-100 transition-all hover:shadow-md"
              >
                <span className="text-3xl">{category.icon}</span>
                <span className="text-sm font-medium text-gray-700">{category.name}</span>
              </Link>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
