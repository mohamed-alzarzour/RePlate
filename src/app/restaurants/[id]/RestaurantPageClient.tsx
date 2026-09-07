// Restaurant Page Client Component
'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Star, 
  Clock, 
  Truck, 
  Phone, 
  ChevronLeft, 
  Plus, 
  Minus, 
  ShoppingBag,
  Leaf,
  Timer,
  MapPin,
  Heart,
  Share2,
  Check
} from 'lucide-react';
import Link from 'next/link';
import { useCartStore } from '@/presentation/stores/cartStore';
import { ReviewsSection } from '@/presentation/components/features/restaurant/ReviewsSection';

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  category: string;
  isAvailable: boolean;
}

interface RescueItem {
  id: string;
  name: string;
  description: string;
  originalPrice: number;
  discountedPrice: number;
  imageUrl: string;
  quantity: number;
  expiresAt: Date;
}

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  bannerUrl: string;
  coverImage?: string;
  themeColor?: string;
  rating: number;
  reviewCount: number;
  cuisineTypes: string[];
  phone: string;
  isRescueActive: boolean;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  deliveryFee: number;
  minimumOrder: number;
  menuItems: MenuItem[];
  rescueItems: RescueItem[];
}

interface RestaurantPageClientProps {
  restaurant: Restaurant;
}

function CountdownTimer({ expiresAt }: { expiresAt: Date }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    const update = () => {
      const now = new Date().getTime();
      const target = new Date(expiresAt).getTime();
      const diff = target - now;

      if (diff <= 0) {
        setTimeLeft('Expired');
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setTimeLeft(`${hours}h ${minutes}m ${seconds}s`);
    };

    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [expiresAt]);

  return (
    <span className="font-mono text-orange-600 font-bold">{timeLeft}</span>
  );
}

function MenuItemCard({ 
  item, 
  restaurantId,
  restaurantName,
  themeColor = '#22C55E',
  onAdd 
}: { 
  item: MenuItem; 
  restaurantId: string;
  restaurantName: string;
  themeColor?: string;
  onAdd: () => void;
}) {
  const [isAdding, setIsAdding] = useState(false);

  const handleAdd = () => {
    setIsAdding(true);
    onAdd();
    setTimeout(() => setIsAdding(false), 500);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
    >
      <div className="flex gap-4 p-4">
        <div className="flex-1">
          <h3 className="font-bold text-gray-900 mb-1">{item.name}</h3>
          <p className="text-sm text-gray-500 line-clamp-2 mb-2">{item.description}</p>
          <p className="text-lg font-bold" style={{ color: themeColor }}>₺{item.price.toFixed(2)}</p>
        </div>
        <div className="relative w-24 h-24 rounded-xl overflow-hidden flex-shrink-0">
          <div 
            className="w-full h-full bg-cover bg-center bg-gray-100"
            style={{ backgroundImage: `url(${item.imageUrl})` }}
          />
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleAdd}
            className="absolute -bottom-1 -right-1 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all"
            style={{ 
              backgroundColor: isAdding ? themeColor : 'white',
              color: isAdding ? 'white' : themeColor,
            }}
          >
            {isAdding ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

function RescueItemCard({ 
  item, 
  restaurantId,
  restaurantName,
  onAdd 
}: { 
  item: RescueItem; 
  restaurantId: string;
  restaurantName: string;
  onAdd: () => void;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const discount = Math.round((1 - item.discountedPrice / item.originalPrice) * 100);

  const handleAdd = () => {
    setIsAdding(true);
    onAdd();
    setTimeout(() => setIsAdding(false), 500);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-2xl border-2 border-orange-200 overflow-hidden"
    >
      <div className="relative">
        <div 
          className="h-32 bg-cover bg-center"
          style={{ backgroundImage: `url(${item.imageUrl})` }}
        />
        <div className="absolute top-2 left-2 px-2 py-1 bg-orange-500 text-white text-xs font-bold rounded-full">
          {discount}% OFF
        </div>
        <div className="absolute top-2 right-2 px-2 py-1 bg-black/70 text-white text-xs rounded-full flex items-center gap-1">
          <Timer className="w-3 h-3" />
          <CountdownTimer expiresAt={item.expiresAt} />
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-1 mb-1">
          <Leaf className="w-4 h-4 text-green-500" />
          <span className="text-xs text-green-600 font-medium">Rescue Deal</span>
        </div>
        <h3 className="font-bold text-gray-900 mb-1">{item.name}</h3>
        <p className="text-sm text-gray-500 line-clamp-2 mb-3">{item.description}</p>
        <div className="flex items-center justify-between">
          <div>
            <span className="text-lg font-bold text-orange-600">₺{item.discountedPrice.toFixed(2)}</span>
            <span className="text-sm text-gray-400 line-through ml-2">₺{item.originalPrice.toFixed(2)}</span>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleAdd}
            disabled={item.quantity === 0}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors ${
              isAdding
                ? 'bg-green-500 text-white'
                : item.quantity === 0
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-orange-500 text-white hover:bg-orange-600'
            }`}
          >
            {isAdding ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {item.quantity === 0 ? 'Sold Out' : 'Rescue'}
          </motion.button>
        </div>
        <p className="text-xs text-gray-400 mt-2">{item.quantity} left</p>
      </div>
    </motion.div>
  );
}

export function RestaurantPageClient({ restaurant }: RestaurantPageClientProps) {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [isFavorite, setIsFavorite] = useState(false);
  const { addItem, items, getRestaurantCount } = useCartStore();

  // Theme color with fallback
  const themeColor = restaurant.themeColor || '#22C55E';

  // Get unique categories
  const categories = ['All', ...new Set(restaurant.menuItems.map(item => item.category))];

  // Filter menu items by category
  const filteredItems = activeCategory === 'All' 
    ? restaurant.menuItems 
    : restaurant.menuItems.filter(item => item.category === activeCategory);

  // Group items by category for display
  const groupedItems = filteredItems.reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, MenuItem[]>);

  // Add to cart handler
  const handleAddToCart = (item: MenuItem | RescueItem, isRescue = false) => {
    addItem({
      menuItemId: item.id,
      name: item.name,
      price: 'discountedPrice' in item ? item.discountedPrice : item.price,
      quantity: 1,
      imageUrl: item.imageUrl,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
    });
  };

  // Check if cart has items from multiple restaurants
  const hasMultipleRestaurants = getRestaurantCount() > 1;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Banner - Uses coverImage or bannerUrl */}
      <div className="relative h-64 md:h-80">
        <div 
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${restaurant.coverImage || restaurant.bannerUrl})` }}
        />
        <div 
          className="absolute inset-0" 
          style={{ background: `linear-gradient(to top, ${themeColor}cc, ${themeColor}33, transparent)` }}
        />
        
        {/* Back Button */}
        <Link 
          href="/search"
          className="absolute top-4 left-4 p-2 bg-white/90 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors z-10"
        >
          <ChevronLeft className="w-6 h-6 text-gray-700" />
        </Link>

        {/* Actions */}
        <div className="absolute top-4 right-4 flex gap-2 z-10">
          <button
            onClick={() => setIsFavorite(!isFavorite)}
            className="p-2 bg-white/90 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors"
          >
            <Heart className={`w-6 h-6 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-700'}`} />
          </button>
          <button className="p-2 bg-white/90 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors">
            <Share2 className="w-6 h-6 text-gray-700" />
          </button>
        </div>

        {/* Restaurant Info */}
        <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
          <h1 className="text-3xl md:text-4xl font-bold mb-2">{restaurant.name}</h1>
          {restaurant.description && (
            <p className="text-white/90 text-sm mb-3 max-w-2xl line-clamp-2">{restaurant.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div 
              className="flex items-center gap-1 px-2 py-1 rounded-full"
              style={{ backgroundColor: themeColor }}
            >
              <Star className="w-4 h-4 fill-white" />
              <span className="font-semibold">{restaurant.rating}</span>
              <span className="opacity-80">({restaurant.reviewCount})</span>
            </div>
            <span>{restaurant.cuisineTypes.join(' • ')}</span>
          </div>
        </div>
      </div>

      {/* Info Bar */}
      <div className="bg-white border-b border-gray-100">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <div className="flex items-center gap-2 text-gray-600">
              <Clock className="w-4 h-4" />
              <span>{restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <Truck className="w-4 h-4" />
              <span>{restaurant.deliveryFee === 0 ? 'Free delivery' : `₺${restaurant.deliveryFee} delivery`}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <ShoppingBag className="w-4 h-4" />
              <span>Min. ₺{restaurant.minimumOrder}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-600">
              <Phone className="w-4 h-4" />
              <span>{restaurant.phone}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Rescue Section */}
      {restaurant.isRescueActive && restaurant.rescueItems.length > 0 && (
        <section className="bg-gradient-to-br from-orange-50 to-amber-50 py-8 border-b-4 border-orange-200">
          <div className="container mx-auto px-4">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-orange-500 rounded-xl">
                <Leaf className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-orange-700">🌙 Nightly Rescue Deals</h2>
                <p className="text-orange-600 text-sm">Save food, save money - limited time only!</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {restaurant.rescueItems.map(item => (
                <RescueItemCard 
                  key={item.id} 
                  item={item}
                  restaurantId={restaurant.id}
                  restaurantName={restaurant.name}
                  onAdd={() => handleAddToCart(item, true)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Menu Section */}
      <div className="container mx-auto px-4 py-8">
        {/* Category Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-4 mb-6 scrollbar-hide">
          {categories.map(category => (
            <button
              key={category}
              onClick={() => setActiveCategory(category)}
              className="px-4 py-2 rounded-full font-medium text-sm whitespace-nowrap transition-colors border"
              style={{
                backgroundColor: activeCategory === category ? themeColor : 'white',
                color: activeCategory === category ? 'white' : '#4B5563',
                borderColor: activeCategory === category ? themeColor : '#E5E7EB',
              }}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Menu Groups */}
        {activeCategory === 'All' ? (
          Object.entries(groupedItems).map(([category, items]) => (
            <div key={category} className="mb-8">
              <h3 className="text-xl font-bold text-gray-900 mb-4">{category}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {items.map(item => (
                  <MenuItemCard 
                    key={item.id} 
                    item={item}
                    restaurantId={restaurant.id}
                    restaurantName={restaurant.name}
                    themeColor={themeColor}
                    onAdd={() => handleAddToCart(item)}
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map(item => (
              <MenuItemCard 
                key={item.id} 
                item={item}
                restaurantId={restaurant.id}
                restaurantName={restaurant.name}
                themeColor={themeColor}
                onAdd={() => handleAddToCart(item)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Reviews Section */}
      <div className="container mx-auto px-4 pb-8 max-w-6xl">
        <ReviewsSection
          restaurantId={restaurant.id}
          restaurantName={restaurant.name}
          averageRating={restaurant.rating}
          reviewCount={restaurant.reviewCount}
        />
      </div>

      {/* Floating Cart Button */}
      {items.length > 0 && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="fixed bottom-6 left-4 right-4 z-50"
        >
          <Link href="/cart">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full flex items-center justify-between px-6 py-4 text-white rounded-2xl shadow-xl"
              style={{ backgroundColor: themeColor }}
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <span className="font-bold">{items.reduce((sum, i) => sum + i.quantity, 0)} items</span>
              </div>
              <span className="font-bold">
                View Cart • ₺{items.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2)}
              </span>
            </motion.button>
          </Link>
        </motion.div>
      )}

      {/* Multiple Restaurants Info */}
      <AnimatePresence>
        {hasMultipleRestaurants && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-24 left-4 right-4 z-50"
          >
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <ShoppingBag className="w-5 h-5 text-blue-600" />
              </div>
              <div className="flex-1">
                <p className="text-blue-800 font-medium text-sm">You have items from multiple restaurants</p>
                <p className="text-amber-600 text-xs">Adding new items will clear your current cart</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
