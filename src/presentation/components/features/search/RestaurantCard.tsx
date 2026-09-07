// Restaurant Card Component
'use client';

import { motion } from 'framer-motion';
import { Star, Clock, Truck, Leaf, MapPin, Heart } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  deliveryFee: number;
  minimumOrder: number;
  cuisineTypes: string[];
  priceLevel: number; // 1-4
  distance?: number;
  isOpen: boolean;
  hasRescueDeals: boolean;
  isRescueActive?: boolean; // Restaurant is currently in rescue mode
  isFavorite?: boolean;
}

interface RestaurantCardProps {
  restaurant: Restaurant;
  variant?: 'grid' | 'list';
  onFavorite?: (id: string) => void;
}

export function RestaurantCard({ restaurant, variant = 'grid', onFavorite }: RestaurantCardProps) {
  const [isFavorite, setIsFavorite] = useState(restaurant.isFavorite || false);

  const handleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsFavorite(!isFavorite);
    onFavorite?.(restaurant.id);
  };

  const priceDisplay = '$'.repeat(restaurant.priceLevel);

  if (variant === 'list') {
    return (
      <Link href={`/restaurants/${restaurant.slug}`}>
        <motion.div
          whileHover={{ scale: 1.01 }}
          className="flex gap-4 p-4 bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-all"
        >
          {/* Image */}
          <div className="relative w-32 h-32 rounded-xl overflow-hidden flex-shrink-0">
            <div 
              className="w-full h-full bg-cover bg-center bg-gray-100"
              style={{ backgroundImage: `url(${restaurant.imageUrl})` }}
            />
            {!restaurant.isOpen && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <span className="text-white text-sm font-medium">Closed</span>
              </div>
            )}
            {restaurant.hasRescueDeals && (
              <div className="absolute top-2 left-2 px-2 py-1 bg-green-500 text-white text-xs font-medium rounded-full flex items-center gap-1">
                <Leaf className="w-3 h-3" />
                Rescue
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-bold text-gray-900 truncate">{restaurant.name}</h3>
              <button
                onClick={handleFavorite}
                className="p-1 hover:bg-gray-100 rounded-full transition-colors"
              >
                <Heart className={`w-5 h-5 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-400'}`} />
              </button>
            </div>
            
            <p className="text-sm text-gray-500 truncate">{restaurant.cuisineTypes.join(' • ')}</p>
            
            <div className="flex items-center gap-4 mt-2 text-sm">
              <div className="flex items-center gap-1">
                <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                <span className="font-medium text-gray-900">{restaurant.rating.toFixed(1)}</span>
                <span className="text-gray-400">({restaurant.reviewCount})</span>
              </div>
              <div className="flex items-center gap-1 text-gray-500">
                <Clock className="w-4 h-4" />
                <span>{restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min</span>
              </div>
            </div>

            <div className="flex items-center gap-3 mt-2 text-sm">
              <div className="flex items-center gap-1 text-gray-500">
                <Truck className="w-4 h-4" />
                <span>{restaurant.deliveryFee === 0 ? 'Free delivery' : `$${restaurant.deliveryFee.toFixed(2)}`}</span>
              </div>
              <span className="text-gray-400">{priceDisplay}</span>
              {restaurant.distance && (
                <div className="flex items-center gap-1 text-gray-500">
                  <MapPin className="w-4 h-4" />
                  <span>{restaurant.distance.toFixed(1)} km</span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </Link>
    );
  }

  return (
    <Link href={`/restaurants/${restaurant.slug}`}>
      <motion.div
        whileHover={{ y: -4 }}
        className={`bg-white rounded-2xl shadow-sm overflow-hidden hover:shadow-lg transition-all ${
          restaurant.isRescueActive 
            ? 'border-2 border-orange-400 ring-2 ring-orange-200 shadow-orange-100' 
            : 'border border-gray-100'
        }`}
      >
        {/* Image */}
        <div className="relative h-40 overflow-hidden">
          <div 
            className="w-full h-full bg-cover bg-center bg-gray-100 transition-transform duration-300 hover:scale-105"
            style={{ backgroundImage: `url(${restaurant.imageUrl})` }}
          />
          
          {/* Overlay Badges */}
          <div className="absolute top-3 left-3 flex flex-wrap gap-2">
            {restaurant.isRescueActive && (
              <div className="px-2 py-1 bg-orange-500 text-white text-xs font-medium rounded-full flex items-center gap-1 shadow animate-pulse">
                🔥 Rescue Active
              </div>
            )}
            {restaurant.hasRescueDeals && (
              <div className="px-2 py-1 bg-green-500 text-white text-xs font-medium rounded-full flex items-center gap-1 shadow">
                <Leaf className="w-3 h-3" />
                Rescue Deals
              </div>
            )}
            {restaurant.deliveryFee === 0 && (
              <div className="px-2 py-1 bg-blue-500 text-white text-xs font-medium rounded-full shadow">
                Free Delivery
              </div>
            )}
          </div>

          {/* Favorite Button */}
          <button
            onClick={handleFavorite}
            className="absolute top-3 right-3 p-2 bg-white/90 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors"
          >
            <Heart className={`w-5 h-5 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-600'}`} />
          </button>

          {/* Closed Overlay */}
          {!restaurant.isOpen && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-white text-lg font-semibold">Currently Closed</span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="font-bold text-gray-900 truncate">{restaurant.name}</h3>
            <div className="flex items-center gap-1 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">
              <Star className="w-3.5 h-3.5 text-green-600 fill-green-600" />
              <span className="text-sm font-semibold text-green-700">{restaurant.rating.toFixed(1)}</span>
            </div>
          </div>
          
          <p className="text-sm text-gray-500 truncate mb-3">
            {restaurant.cuisineTypes.join(' • ')} • {priceDisplay}
          </p>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 text-gray-600">
                <Clock className="w-4 h-4" />
                <span>{restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min</span>
              </div>
            </div>
            
            <div className="flex items-center gap-1 text-gray-600">
              <Truck className="w-4 h-4" />
              <span>{restaurant.deliveryFee === 0 ? 'Free' : `$${restaurant.deliveryFee.toFixed(2)}`}</span>
            </div>
          </div>
        </div>
      </motion.div>
    </Link>
  );
}

// Restaurant Grid Component
export function RestaurantGrid({ 
  restaurants, 
  variant = 'grid',
  loading = false 
}: { 
  restaurants: Restaurant[]; 
  variant?: 'grid' | 'list';
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className={variant === 'grid' 
        ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6'
        : 'space-y-4'
      }>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl overflow-hidden animate-pulse">
            <div className="h-40 bg-gray-200" />
            <div className="p-4 space-y-3">
              <div className="h-5 bg-gray-200 rounded w-3/4" />
              <div className="h-4 bg-gray-200 rounded w-1/2" />
              <div className="h-4 bg-gray-200 rounded w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (restaurants.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-6xl mb-4">🍽️</p>
        <h3 className="text-xl font-bold text-gray-900 mb-2">No restaurants found</h3>
        <p className="text-gray-500">Try adjusting your filters or search query</p>
      </div>
    );
  }

  return (
    <div className={variant === 'grid' 
      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6'
      : 'space-y-4'
    }>
      {restaurants.map((restaurant, index) => (
        <motion.div
          key={restaurant.id}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05 }}
        >
          <RestaurantCard restaurant={restaurant} variant={variant} />
        </motion.div>
      ))}
    </div>
  );
}
