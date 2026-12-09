// StarRating Component - Interactive and display modes
'use client';

import { useState } from 'react';
import { Star } from 'lucide-react';
import { motion } from 'framer-motion';

interface StarRatingProps {
  rating?: number;
  maxRating?: number;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  showValue?: boolean;
  onChange?: (rating: number) => void;
  disabled?: boolean;
}

const sizes = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
};

export function StarRating({
  rating = 0,
  maxRating = 5,
  size = 'md',
  interactive = false,
  showValue = false,
  onChange,
  disabled = false,
}: StarRatingProps) {
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedRating, setSelectedRating] = useState(rating);

  const displayRating = interactive 
    ? (hoverRating || selectedRating) 
    : rating;

  const handleClick = (value: number) => {
    if (!interactive || disabled) return;
    setSelectedRating(value);
    onChange?.(value);
  };

  const handleMouseEnter = (value: number) => {
    if (!interactive || disabled) return;
    setHoverRating(value);
  };

  const handleMouseLeave = () => {
    if (!interactive || disabled) return;
    setHoverRating(0);
  };

  return (
    <div className="flex items-center gap-1">
      <div className="flex items-center">
        {Array.from({ length: maxRating }, (_, index) => {
          const value = index + 1;
          const isFilled = value <= displayRating;

          return (
            <motion.button
              key={index}
              type="button"
              aria-label={`Rate ${value} out of ${maxRating} stars`}
              whileHover={interactive && !disabled ? { scale: 1.1 } : undefined}
              whileTap={interactive && !disabled ? { scale: 0.95 } : undefined}
              onClick={() => handleClick(value)}
              onMouseEnter={() => handleMouseEnter(value)}
              onMouseLeave={handleMouseLeave}
              disabled={!interactive || disabled}
              className={`
                ${interactive && !disabled ? 'cursor-pointer' : 'cursor-default'}
                ${disabled ? 'opacity-50' : ''}
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 rounded
              `}
            >
              <Star
                className={`
                  ${sizes[size]}
                  transition-colors duration-150
                  ${isFilled 
                    ? 'fill-amber-400 text-amber-400' 
                    : 'fill-transparent text-gray-300'}
                `}
              />
            </motion.button>
          );
        })}
      </div>
      
      {showValue && (
        <span className="ml-1 text-sm font-medium text-gray-700">
          {displayRating.toFixed(1)}
        </span>
      )}
    </div>
  );
}

// Compact display version for cards
interface RatingDisplayProps {
  rating: number;
  reviewCount?: number;
  size?: 'sm' | 'md';
}

export function RatingDisplay({ rating, reviewCount, size = 'sm' }: RatingDisplayProps) {
  return (
    <div className="flex items-center gap-1">
      <Star className={`${size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} fill-amber-400 text-amber-400`} />
      <span className={`font-medium text-gray-900 ${size === 'sm' ? 'text-sm' : 'text-base'}`}>
        {rating.toFixed(1)}
      </span>
      {reviewCount !== undefined && (
        <span className={`text-gray-500 ${size === 'sm' ? 'text-xs' : 'text-sm'}`}>
          ({reviewCount})
        </span>
      )}
    </div>
  );
}
