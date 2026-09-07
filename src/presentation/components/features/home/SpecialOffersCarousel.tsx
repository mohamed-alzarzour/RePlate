// Special Offers Carousel Component for Homepage
'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Percent, ChevronLeft, ChevronRight, Loader2, Clock, Utensils } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';

interface Offer {
  id: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  startDate: string;
  endDate: string;
  restaurant: {
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
  } | null;
  menuItem: {
    id: string;
    name: string;
    description: string;
    originalPrice: number;
    discountedPrice: number;
    imageUrl: string | null;
  } | null;
}

export function SpecialOffersCarousel() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    async function fetchOffers() {
      try {
        const response = await fetch('/api/offers?limit=10');
        const data = await response.json();
        setOffers(data.offers || []);
      } catch (error) {
        console.error('Failed to fetch offers:', error);
      } finally {
        setIsLoading(false);
      }
    }
    fetchOffers();
  }, []);

  const nextSlide = () => {
    setCurrentIndex((prev) => (prev + 1) % Math.ceil(offers.length / 3));
  };

  const prevSlide = () => {
    setCurrentIndex((prev) => (prev - 1 + Math.ceil(offers.length / 3)) % Math.ceil(offers.length / 3));
  };

  // Calculate time remaining for offer
  const getTimeRemaining = (endDate: string) => {
    const end = new Date(endDate);
    const now = new Date();
    const diff = end.getTime() - now.getTime();
    
    if (diff <= 0) return 'Expired';
    
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    
    if (days > 0) return `${days}d ${hours}h left`;
    return `${hours}h left`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-green-500 animate-spin" />
      </div>
    );
  }

  if (offers.length === 0) {
    return null; // Don't show carousel if no offers
  }

  const visibleOffers = offers.slice(currentIndex * 3, currentIndex * 3 + 3);
  const totalSlides = Math.ceil(offers.length / 3);

  return (
    <section className="py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-orange-500 to-red-500 rounded-xl">
            <Percent className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Special Offers</h2>
            <p className="text-sm text-gray-500">Limited time deals you don't want to miss</p>
          </div>
        </div>

        {/* Navigation Arrows */}
        {totalSlides > 1 && (
          <div className="flex items-center gap-2">
            <button
              onClick={prevSlide}
              className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
              aria-label="Previous offers"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm text-gray-500">
              {currentIndex + 1} / {totalSlides}
            </span>
            <button
              onClick={nextSlide}
              className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
              aria-label="Next offers"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {/* Offers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleOffers.map((offer, index) => (
          <motion.div
            key={offer.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
          >
            <Link
              href={offer.restaurant ? `/restaurant/${offer.restaurant.slug}` : '#'}
              className="block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-lg transition-all group"
            >
              {/* Image */}
              <div className="relative h-40 bg-gray-100">
                {(offer.menuItem?.imageUrl || offer.restaurant?.imageUrl) && (
                  <Image
                    src={offer.menuItem?.imageUrl || offer.restaurant?.imageUrl || ''}
                    alt={offer.title}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform"
                  />
                )}
                {/* Discount Badge */}
                <div className="absolute top-3 right-3 bg-gradient-to-br from-red-500 to-orange-500 text-white px-3 py-1 rounded-full text-sm font-bold shadow-lg">
                  -{offer.discountPercentage}%
                </div>
                {/* Time Remaining */}
                <div className="absolute bottom-3 left-3 bg-black/70 text-white px-2 py-1 rounded-lg text-xs flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {getTimeRemaining(offer.endDate)}
                </div>
              </div>

              {/* Content */}
              <div className="p-4">
                <h3 className="font-bold text-gray-900 mb-1 group-hover:text-green-600 transition-colors">
                  {offer.title}
                </h3>
                
                {offer.restaurant && (
                  <p className="text-sm text-gray-500 flex items-center gap-1 mb-2">
                    <Utensils className="w-3 h-3" />
                    {offer.restaurant.name}
                  </p>
                )}

                {offer.menuItem && (
                  <div className="flex items-center gap-2 mt-3">
                    <span className="text-lg font-bold text-green-600">
                      ₺{offer.menuItem.discountedPrice.toFixed(2)}
                    </span>
                    <span className="text-sm text-gray-400 line-through">
                      ₺{offer.menuItem.originalPrice.toFixed(2)}
                    </span>
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                      Save ₺{(offer.menuItem.originalPrice - offer.menuItem.discountedPrice).toFixed(2)}
                    </span>
                  </div>
                )}

                {offer.description && (
                  <p className="text-sm text-gray-500 mt-2 line-clamp-2">
                    {offer.description}
                  </p>
                )}
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
