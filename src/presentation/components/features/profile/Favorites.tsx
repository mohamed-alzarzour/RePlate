// Favorites Page Component
'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Heart, Star, Clock, Leaf, MapPin, Trash2 } from 'lucide-react';
import Link from 'next/link';

interface FavoriteRestaurant {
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
  cuisineTypes: string[];
  priceLevel: number;
  distance?: number | null;
  isOpen: boolean;
  hasRescueDeals: boolean;
  addedAt: Date;
}



interface FavoriteCardProps {
  restaurant: FavoriteRestaurant;
  onRemove: (id: string) => void;
}

function FavoriteCard({ restaurant, onRemove }: FavoriteCardProps) {
  const [isRemoving, setIsRemoving] = useState(false);

  const handleRemove = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsRemoving(true);
    await new Promise(resolve => setTimeout(resolve, 300));
    onRemove(restaurant.id);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: isRemoving ? 0 : 1, scale: isRemoving ? 0.9 : 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
    >
      <Link href={`/restaurants/${restaurant.slug}`}>
        {/* Image */}
        <div className="relative h-40 overflow-hidden">
          <div 
            className="w-full h-full bg-cover bg-center bg-gray-100 transition-transform duration-300 hover:scale-105"
            style={{ backgroundImage: `url(${restaurant.imageUrl})` }}
          />
          
          {/* Badges */}
          <div className="absolute top-3 left-3 flex gap-2">
            {restaurant.hasRescueDeals && (
              <div className="px-2 py-1 bg-green-500 text-white text-xs font-medium rounded-full flex items-center gap-1">
                <Leaf className="w-3 h-3" />
                Rescue
              </div>
            )}
            {restaurant.deliveryFee === 0 && (
              <div className="px-2 py-1 bg-blue-500 text-white text-xs font-medium rounded-full">
                Free Delivery
              </div>
            )}
          </div>

          {/* Remove Button */}
          <button
            onClick={handleRemove}
            className="absolute top-3 right-3 p-2 bg-white/90 backdrop-blur-sm rounded-full shadow hover:bg-red-50 transition-colors group"
          >
            <Heart className="w-5 h-5 fill-red-500 text-red-500 group-hover:hidden" />
            <Trash2 className="w-5 h-5 text-red-500 hidden group-hover:block" />
          </button>

          {/* Closed Overlay */}
          {!restaurant.isOpen && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <span className="text-white font-semibold">Currently Closed</span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="font-bold text-gray-900">{restaurant.name}</h3>
            <div className="flex items-center gap-1 bg-green-50 px-2 py-0.5 rounded-full flex-shrink-0">
              <Star className="w-3.5 h-3.5 text-green-600 fill-green-600" />
              <span className="text-sm font-semibold text-green-700">
                {(restaurant.rating ?? 0).toFixed(1)}
              </span>
            </div>
          </div>
          
          <p className="text-sm text-gray-500 truncate mb-3">
            {(Array.isArray(restaurant.cuisineTypes) ? restaurant.cuisineTypes : []).join(' • ')} •{' '}
            {'₺'.repeat(Math.max(1, Math.min(4, Math.round(restaurant.priceLevel || 2))))}
          </p>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 text-gray-600">
                <Clock className="w-4 h-4" />
                <span>{restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min</span>
              </div>
              {typeof restaurant.distance === 'number' && Number.isFinite(restaurant.distance) && (
                <div className="flex items-center gap-1 text-gray-600">
                  <MapPin className="w-4 h-4" />
                  <span>{restaurant.distance.toFixed(1)} km</span>
                </div>
              )}
            </div>
          </div>

          <p className="text-xs text-gray-400 mt-3">
            Added{' '}
            {restaurant.addedAt instanceof Date && !Number.isNaN(restaurant.addedAt.getTime())
              ? restaurant.addedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              : 'recently'}
          </p>
        </div>
      </Link>
    </motion.div>
  );
}

export function Favorites() {
  const [favorites, setFavorites] = useState<FavoriteRestaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'recent' | 'rating' | 'name'>('recent');

  useEffect(() => {
    fetch('/api/favorites')
      .then(res => res.json())
      .then(data => {
        if (data.success && Array.isArray(data.favorites)) {
          const parsed = (
            data.favorites as Array<Omit<FavoriteRestaurant, 'addedAt'> & { addedAt: string }>
          ).map((f) => ({
            ...f,
            addedAt: new Date(f.addedAt),
          }));
          setFavorites(parsed);
        }
      })
      .catch(err => console.error(err))
      .finally(() => setIsLoading(false));
  }, []);

  const sortedFavorites = [...favorites].sort((a, b) => {
    switch (sortBy) {
      case 'rating':
        return b.rating - a.rating;
      case 'name':
        return a.name.localeCompare(b.name);
      default:
        return b.addedAt.getTime() - a.addedAt.getTime();
    }
  });

  const handleRemove = async (id: string) => {
    try {
      await fetch(`/api/favorites?restaurantId=${id}`, { method: 'DELETE' });
      setFavorites(prev => prev.filter(f => f.id !== id));
    } catch (error) {
      console.error('Failed to remove favorite', error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Favorite Restaurants</h2>
          <p className="text-gray-500">{favorites.length} restaurants saved</p>
        </div>

        {/* Sort */}
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent"
        >
          <option value="recent">Recently Added</option>
          <option value="rating">Highest Rated</option>
          <option value="name">Alphabetical</option>
        </select>
      </div>

      {/* Favorites Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl overflow-hidden shadow-sm animate-pulse">
              <div className="h-40 bg-gray-200" />
              <div className="p-4 space-y-2">
                <div className="h-4 bg-gray-200 rounded w-2/3" />
                <div className="h-3 bg-gray-200 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : favorites.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {sortedFavorites.map(restaurant => (
            <FavoriteCard 
              key={restaurant.id} 
              restaurant={restaurant} 
              onRemove={handleRemove}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-gray-50 rounded-2xl">
          <Heart className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No favorites yet</h3>
          <p className="text-gray-500 mb-4">Start exploring and save your favorite restaurants!</p>
          <Link
            href="/search"
            className="inline-block px-6 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 transition-colors"
          >
            Browse Restaurants
          </Link>
        </div>
      )}
    </div>
  );
}
