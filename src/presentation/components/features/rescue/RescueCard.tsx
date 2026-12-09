// RescueCard Component - Individual rescue item card with countdown and stock progress
'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import { Clock, MapPin, Flame, Leaf } from 'lucide-react';
import { useCountdown } from '@/presentation/hooks/useCountdown';
import { RescueItem, RESCUE_REASON_LABELS, RescueReason } from '@/types/rescue';
import { formatCurrency } from '@/lib/utils';

interface RescueCardProps {
  item: RescueItem;
  index: number;
  onClaim?: (item: RescueItem) => void;
}

function RescueCardComponent({ item, index, onClaim }: RescueCardProps) {
  const countdown = useCountdown(item.listingEndTime);
  const stockPercentage = (item.quantityLeft / item.quantityAvailable) * 100;
  const isLowStock = item.quantityLeft <= 2;
  const isUrgent = countdown.hours === 0 && countdown.minutes < 30;
  
  // Determine urgency color
  const getUrgencyColor = () => {
    if (countdown.isExpired) return 'bg-gray-500';
    if (isUrgent) return 'bg-red-500';
    if (countdown.hours === 0) return 'bg-orange-500';
    return 'bg-green-500';
  };
  
  // Stock bar color
  const getStockColor = () => {
    if (stockPercentage <= 25) return 'bg-red-500';
    if (stockPercentage <= 50) return 'bg-orange-500';
    return 'bg-green-500';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ 
        duration: 0.4, 
        delay: index * 0.1,
        ease: [0.25, 0.46, 0.45, 0.94]
      }}
      whileHover={{ scale: 1.02, y: -4 }}
      className="group relative bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-xl transition-shadow duration-300"
    >
      {/* Discount Badge */}
      <div className="absolute top-3 left-3 z-10">
        <motion.div 
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: index * 0.1 + 0.2, type: 'spring', stiffness: 500 }}
          className="bg-red-500 text-white px-3 py-1 rounded-full text-sm font-bold shadow-lg flex items-center gap-1"
        >
          <Flame className="w-4 h-4" />
          {item.discountPercent}% OFF
        </motion.div>
      </div>
      
      {/* Rescue Reason Badge */}
      <div className="absolute top-3 right-3 z-10">
        <div className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-xs font-medium text-gray-700 shadow">
          {RESCUE_REASON_LABELS[item.reason as RescueReason] || item.reason}
        </div>
      </div>

      {/* Image Container */}
      <div className="relative h-48 overflow-hidden">
        <div 
          className="absolute inset-0 bg-cover bg-center transform group-hover:scale-110 transition-transform duration-500"
          style={{ 
            backgroundImage: `url(${item.itemImage || '/images/placeholder-food.svg'})`,
            backgroundColor: '#f3f4f6'
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        
        {/* Countdown Timer Overlay */}
        <div className="absolute bottom-3 left-3 right-3">
          <div className={`${getUrgencyColor()} text-white px-3 py-2 rounded-lg flex items-center justify-between backdrop-blur-sm bg-opacity-90`}>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 animate-pulse" />
              <span className="font-semibold">
                {countdown.isExpired ? 'Expired' : `Ends in ${countdown.formattedShort}`}
              </span>
            </div>
            {isUrgent && !countdown.isExpired && (
              <motion.span 
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ duration: 1, repeat: Infinity }}
                className="text-xs font-bold"
              >
                HURRY!
              </motion.span>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Restaurant Info */}
        <div className="flex items-center gap-2 mb-2">
          <div 
            className="w-8 h-8 rounded-full bg-cover bg-center border-2 border-green-500"
            style={{ 
              backgroundImage: `url(${item.restaurantImage || '/images/placeholder-restaurant.svg'})`,
              backgroundColor: '#e5e7eb'
            }}
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-900 truncate">{item.restaurantName}</p>
            {item.distance && (
              <p className="text-xs text-gray-500 flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {item.distance.toFixed(1)} km away
              </p>
            )}
          </div>
        </div>

        {/* Item Name & Description */}
        <h3 className="font-bold text-lg text-gray-900 mb-1 line-clamp-1">
          {item.itemName}
        </h3>
        <p className="text-sm text-gray-500 mb-3 line-clamp-2">
          {item.itemDescription}
        </p>

        {/* Price */}
        <div className="flex items-baseline gap-2 mb-3">
          <span className="text-2xl font-bold text-green-600">
            {formatCurrency(item.rescuePrice)}
          </span>
          <span className="text-lg text-gray-400 line-through">
            {formatCurrency(item.originalPrice)}
          </span>
          <span className="text-xs text-green-600 font-medium bg-green-100 px-2 py-0.5 rounded-full">
            Save {formatCurrency(item.originalPrice - item.rescuePrice)}
          </span>
        </div>

        {/* Stock Progress Bar */}
        <div className="mb-4">
          <div className="flex justify-between items-center mb-1">
            <span className={`text-sm font-medium ${isLowStock ? 'text-red-600' : 'text-gray-600'}`}>
              {isLowStock ? (
                <motion.span
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ duration: 0.5, repeat: Infinity }}
                >
                  🔥 Only {item.quantityLeft} left!
                </motion.span>
              ) : (
                `${item.quantityLeft} available`
              )}
            </span>
            <span className="text-xs text-gray-400">
              {item.quantityClaimed} claimed
            </span>
          </div>
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${stockPercentage}%` }}
              transition={{ duration: 0.8, delay: index * 0.1 + 0.3 }}
              className={`h-full ${getStockColor()} rounded-full`}
            />
          </div>
        </div>

        {/* CTA Button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onClaim?.(item)}
          disabled={countdown.isExpired || item.quantityLeft === 0}
          className={`w-full py-3 px-4 rounded-xl font-semibold text-white transition-all duration-200 flex items-center justify-center gap-2
            ${countdown.isExpired || item.quantityLeft === 0
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 shadow-lg hover:shadow-green-500/30'
            }`}
        >
          <Leaf className="w-5 h-5" />
          {countdown.isExpired 
            ? 'Expired' 
            : item.quantityLeft === 0 
              ? 'Sold Out' 
              : 'Rescue Now'}
        </motion.button>

        {/* Sustainability Badge */}
        <div className="mt-3 flex items-center justify-center gap-1 text-xs text-green-600">
          <Leaf className="w-3 h-3" />
          <span>Help save food from going to waste!</span>
        </div>
      </div>
    </motion.div>
  );
}

export const RescueCard = memo(RescueCardComponent);
