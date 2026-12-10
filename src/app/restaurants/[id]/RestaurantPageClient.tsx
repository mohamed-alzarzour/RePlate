// Restaurant Detail Page Client Component with Modifiers Modal, Store Info, Favorites & Rescue
'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star,
  Clock,
  Truck,
  Phone,
  ChevronLeft,
  Plus,
  ShoppingBag,
  Leaf,
  Timer,
  Heart,
  Check,
  Info,
  Percent,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import Link from 'next/link';
import { useCartStore, getCartItemUnitPrice, type SelectedOptionChoice } from '@/presentation/stores/cartStore';
import { ReviewsSection } from '@/presentation/components/features/restaurant/ReviewsSection';
import {
  MenuItemDetailModal,
  type DetailedMenuItem,
} from '@/presentation/components/features/restaurant/MenuItemDetailModal';
import {
  RestaurantInfoModal,
  type OperatingHourEntry,
} from '@/presentation/components/features/restaurant/RestaurantInfoModal';
import { ShareButton } from '@/presentation/components/ui/ShareButton';

export interface RescueItemData {
  id: string; // nightlyRescueItemId
  menuItemId: string;
  name: string;
  description: string;
  originalPrice: number;
  discountedPrice: number;
  imageUrl: string;
  quantity: number;
  expiresAt: string;
}

export interface RestaurantOfferData {
  id: string;
  title: string;
  description: string | null;
  discountPercentage: number;
  menuItemId: string | null;
  endDate: string;
}

export interface RestaurantPageData {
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
  street?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
  deliveryRadius?: number;
  paymentMethods?: string[];
  amenities?: string[];
  rescueStartTime?: string | null;
  rescueEndTime?: string | null;
  isOpen: boolean;
  isClosedEarly?: boolean;
  closedEarlyUntil?: string | null;
  closedEarlyReason?: string | null;
  isRescueActive: boolean;
  deliveryTimeMin: number;
  deliveryTimeMax: number;
  deliveryFee: number;
  minimumOrder: number;
  operatingHours: OperatingHourEntry[];
  offers: RestaurantOfferData[];
  menuItems: DetailedMenuItem[];
  rescueItems: RescueItemData[];
}

interface RestaurantPageClientProps {
  restaurant: RestaurantPageData;
}

function CountdownTimer({
  expiresAt,
  onExpire,
}: {
  expiresAt: string;
  onExpire?: () => void;
}) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    const update = () => {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft('Expired');
        onExpire?.();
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
  }, [expiresAt, onExpire]);

  return <span className="font-mono text-orange-300 font-bold">{timeLeft}</span>;
}

function MenuItemCard({
  item,
  themeColor = '#16A34A',
  discountPercentage = 0,
  onOpenModal,
  onQuickAdd,
}: {
  item: DetailedMenuItem;
  themeColor?: string;
  discountPercentage?: number;
  onOpenModal: () => void;
  onQuickAdd: () => void;
}) {
  const [justAdded, setJustAdded] = useState(false);

  const remainingStock =
    item.maxDailyQuantity !== null && item.maxDailyQuantity !== undefined
      ? Math.max(0, item.maxDailyQuantity - (item.soldCount ?? 0))
      : undefined;
  const isSoldOut = !item.isAvailable || (remainingStock !== undefined && remainingStock <= 0);
  const hasRequiredOptions = (item.itemOptions ?? []).some(
    (o) => o.isRequired || o.minSelect > 0
  );
  const hasAnyOptions = (item.itemOptions ?? []).length > 0;

  const displayPrice =
    discountPercentage > 0
      ? Math.round(item.price * (1 - discountPercentage / 100) * 100) / 100
      : item.price;

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSoldOut) return;
    if (hasRequiredOptions) {
      onOpenModal();
      return;
    }
    setJustAdded(true);
    onQuickAdd();
    setTimeout(() => setJustAdded(false), 600);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => !isSoldOut && onOpenModal()}
      className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden transition-all ${
        isSoldOut
          ? 'opacity-60 cursor-not-allowed'
          : 'hover:shadow-md hover:border-green-200 cursor-pointer'
      }`}
    >
      <div className="flex gap-4 p-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-1">
            <h3 className="font-bold text-gray-900">{item.name}</h3>
            {item.isPopular && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-semibold rounded-full">
                <Sparkles className="w-2.5 h-2.5" /> Popular
              </span>
            )}
            {discountPercentage > 0 && (
              <span className="px-1.5 py-0.5 bg-red-100 text-red-700 text-[10px] font-bold rounded-full">
                -{discountPercentage}%
              </span>
            )}
          </div>

          <p className="text-sm text-gray-500 line-clamp-2 mb-2">{item.description}</p>

          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-bold" style={{ color: themeColor }}>
              ₺{displayPrice.toFixed(2)}
            </span>
            {discountPercentage > 0 && (
              <span className="text-xs text-gray-400 line-through">₺{item.price.toFixed(2)}</span>
            )}
            {hasAnyOptions && !isSoldOut && (
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                <SlidersHorizontal className="w-3 h-3" />
                Customizable
              </span>
            )}
            {isSoldOut && (
              <span className="text-xs font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">
                Unavailable
              </span>
            )}
            {!isSoldOut && remainingStock !== undefined && remainingStock <= 5 && (
              <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                Only {remainingStock} left
              </span>
            )}
          </div>
        </div>

        <div className="relative w-24 h-24 rounded-xl overflow-hidden flex-shrink-0 bg-gray-100">
          <div
            className="w-full h-full bg-cover bg-center"
            style={{
              backgroundImage: `url(${item.imageUrl || '/images/placeholder-food.svg'})`,
            }}
          />
          {!isSoldOut && (
            <motion.button
              type="button"
              aria-label={hasRequiredOptions ? `Customize ${item.name}` : `Add ${item.name}`}
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={handleActionClick}
              className="absolute bottom-1 right-1 w-9 h-9 rounded-full flex items-center justify-center shadow-lg transition-all border border-gray-100"
              style={{
                backgroundColor: justAdded ? themeColor : 'white',
                color: justAdded ? 'white' : themeColor,
              }}
            >
              {justAdded ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </motion.button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function RescueItemCard({
  item,
  onAdd,
}: {
  item: RescueItemData;
  onAdd: () => void;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const [isExpired, setIsExpired] = useState(() => new Date(item.expiresAt).getTime() <= Date.now());
  const discount =
    item.originalPrice > 0 ? Math.round((1 - item.discountedPrice / item.originalPrice) * 100) : 0;
  const isDisabled = item.quantity <= 0 || isExpired;

  const handleAdd = () => {
    if (isDisabled) return;
    setIsAdding(true);
    onAdd();
    setTimeout(() => setIsAdding(false), 600);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-2xl border-2 border-orange-200 overflow-hidden"
    >
      <div className="relative">
        <div
          className="h-36 bg-cover bg-center bg-orange-100"
          style={{
            backgroundImage: `url(${item.imageUrl || '/images/placeholder-food.svg'})`,
          }}
        />
        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 bg-orange-600 text-white text-xs font-bold rounded-full shadow">
          -{discount}% RESCUE
        </div>
        <div className="absolute top-2.5 right-2.5 px-2.5 py-1 bg-black/75 text-white text-xs rounded-full flex items-center gap-1">
          <Timer className="w-3 h-3" />
          <CountdownTimer expiresAt={item.expiresAt} onExpire={() => setIsExpired(true)} />
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-1 mb-1">
          <Leaf className="w-4 h-4 text-green-600" />
          <span className="text-xs text-green-700 font-semibold">Nightly Rescue Portion</span>
        </div>
        <h3 className="font-bold text-gray-900 mb-1">{item.name}</h3>
        <p className="text-sm text-gray-600 line-clamp-2 mb-3">{item.description}</p>
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-lg font-bold text-orange-600">
              ₺{item.discountedPrice.toFixed(2)}
            </span>
            <span className="text-sm text-gray-400 line-through ml-2">
              ₺{item.originalPrice.toFixed(2)}
            </span>
          </div>
          <motion.button
            type="button"
            whileHover={{ scale: isDisabled ? 1 : 1.04 }}
            whileTap={{ scale: isDisabled ? 1 : 0.96 }}
            onClick={handleAdd}
            disabled={isDisabled}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
              isAdding
                ? 'bg-green-600 text-white'
                : isDisabled
                  ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                  : 'bg-orange-500 text-white hover:bg-orange-600'
            }`}
          >
            {isAdding ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {isExpired ? 'Expired' : item.quantity <= 0 ? 'Sold Out' : 'Rescue'}
          </motion.button>
        </div>
        <p className="text-xs text-gray-500 mt-2 font-medium">
          {item.quantity > 0 ? `${item.quantity} portion${item.quantity > 1 ? 's' : ''} left` : 'None left'}
        </p>
      </div>
    </motion.div>
  );
}

export function RestaurantPageClient({ restaurant }: RestaurantPageClientProps) {
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isTogglingFav, setIsTogglingFav] = useState(false);
  const [selectedItem, setSelectedItem] = useState<DetailedMenuItem | null>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);

  const { addItem, items, getRestaurantCount, _hasHydrated } = useCartStore();
  const themeColor = restaurant.themeColor || '#16A34A';

  // Load real favorite state on mount
  useEffect(() => {
    fetch('/api/favorites')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && Array.isArray(data.favorites)) {
          setIsFavorite(
            data.favorites.some((f: { id: string }) => f.id === restaurant.id)
          );
        }
      })
      .catch(() => {
        // Guest user
      });
  }, [restaurant.id]);

  const handleToggleFavorite = async () => {
    if (isTogglingFav) return;
    const next = !isFavorite;
    setIsFavorite(next);
    setIsTogglingFav(true);
    try {
      const res = next
        ? await fetch('/api/favorites', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ restaurantId: restaurant.id }),
          })
        : await fetch(`/api/favorites?restaurantId=${encodeURIComponent(restaurant.id)}`, {
            method: 'DELETE',
          });
      if (!res.ok) {
        setIsFavorite(!next);
        if (res.status === 401 && typeof window !== 'undefined') {
          window.location.href = `/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`;
        }
      }
    } catch {
      setIsFavorite(!next);
    } finally {
      setIsTogglingFav(false);
    }
  };

  // Compute best active offer percentage for a given menuItemId
  const getBestDiscountForMenuItem = (menuItemId: string): number => {
    let best = 0;
    for (const offer of restaurant.offers) {
      if (offer.menuItemId === null || offer.menuItemId === menuItemId) {
        if (offer.discountPercentage > best) best = offer.discountPercentage;
      }
    }
    return best;
  };

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(restaurant.menuItems.map((item) => item.category)))],
    [restaurant.menuItems]
  );

  const filteredItems =
    activeCategory === 'All'
      ? restaurant.menuItems
      : restaurant.menuItems.filter((item) => item.category === activeCategory);

  const groupedItems = useMemo(() => {
    return filteredItems.reduce<Record<string, DetailedMenuItem[]>>((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {});
  }, [filteredItems]);

  const handleConfirmCustomItem = (payload: {
    item: DetailedMenuItem;
    effectiveBasePrice: number;
    quantity: number;
    maxQuantity?: number;
    selectedOptions: SelectedOptionChoice[];
    specialInstructions: string;
  }) => {
    addItem({
      menuItemId: payload.item.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantCity: restaurant.city,
      restaurantDeliveryFee: restaurant.deliveryFee,
      restaurantMinOrder: restaurant.minimumOrder,
      name: payload.item.name,
      price: payload.effectiveBasePrice,
      quantity: payload.quantity,
      maxQuantity: payload.maxQuantity,
      imageUrl: payload.item.imageUrl,
      selectedOptions: payload.selectedOptions,
      specialInstructions: payload.specialInstructions || undefined,
    });
  };

  const handleQuickAddMenuItem = (item: DetailedMenuItem) => {
    const discount = getBestDiscountForMenuItem(item.id);
    const price =
      discount > 0 ? Math.round(item.price * (1 - discount / 100) * 100) / 100 : item.price;
    const remaining =
      item.maxDailyQuantity !== null && item.maxDailyQuantity !== undefined
        ? Math.max(0, item.maxDailyQuantity - (item.soldCount ?? 0))
        : undefined;

    addItem({
      menuItemId: item.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantCity: restaurant.city,
      restaurantDeliveryFee: restaurant.deliveryFee,
      restaurantMinOrder: restaurant.minimumOrder,
      name: item.name,
      price,
      quantity: 1,
      maxQuantity: remaining,
      imageUrl: item.imageUrl,
    });
  };

  const handleAddRescueItem = (item: RescueItemData) => {
    addItem({
      menuItemId: item.menuItemId,
      nightlyRescueItemId: item.id,
      isRescueItem: true,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantCity: restaurant.city,
      restaurantDeliveryFee: restaurant.deliveryFee,
      restaurantMinOrder: restaurant.minimumOrder,
      name: item.name,
      price: item.discountedPrice,
      quantity: 1,
      maxQuantity: item.quantity,
      imageUrl: item.imageUrl,
    });
  };

  const cartCount = _hasHydrated ? items.reduce((sum, i) => sum + i.quantity, 0) : 0;
  const cartSubtotal = _hasHydrated
    ? items.reduce((sum, i) => sum + getCartItemUnitPrice(i) * i.quantity, 0)
    : 0;
  const restaurantCount = _hasHydrated ? getRestaurantCount() : 0;

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      {/* Banner */}
      <div className="relative h-64 md:h-80">
        <div
          className="absolute inset-0 bg-cover bg-center bg-gray-800"
          style={{
            backgroundImage: `url(${restaurant.coverImage || restaurant.bannerUrl})`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to top, rgba(0,0,0,0.82), rgba(0,0,0,0.3), transparent)`,
          }}
        />

        {/* Back Button */}
        <Link
          href="/search"
          aria-label="Back to restaurants"
          className="absolute top-4 left-4 p-2.5 bg-white/95 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors z-10"
        >
          <ChevronLeft className="w-5 h-5 text-gray-800" />
        </Link>

        {/* Actions */}
        <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
          <button
            type="button"
            onClick={() => setIsInfoOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white/95 backdrop-blur-sm rounded-full shadow text-xs font-semibold text-gray-800 hover:bg-white transition-colors"
          >
            <Info className="w-4 h-4 text-green-600" />
            Store Info
          </button>
          <button
            type="button"
            aria-label={isFavorite ? 'Remove from favorites' : 'Save restaurant'}
            onClick={handleToggleFavorite}
            className="p-2.5 bg-white/95 backdrop-blur-sm rounded-full shadow hover:bg-white transition-colors"
          >
            <Heart
              className={`w-5 h-5 ${isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-700'}`}
            />
          </button>
          <ShareButton
            title={restaurant.name}
            text={`Order from ${restaurant.name} on RePlate!`}
            url={`/restaurants/${restaurant.slug}`}
            className="bg-white/95 backdrop-blur-sm shadow hover:bg-white p-2.5"
          />
        </div>

        {/* Restaurant Title */}
        <div className="absolute bottom-0 left-0 right-0 p-6 text-white container mx-auto">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <h1 className="text-3xl md:text-4xl font-bold">{restaurant.name}</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                restaurant.isOpen ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
              }`}
            >
              {restaurant.isClosedEarly
                ? 'Closed Early'
                : restaurant.isOpen
                  ? 'Open Now'
                  : 'Currently Closed'}
            </span>
          </div>
          {restaurant.description && (
            <p className="text-white/90 text-sm mb-3 max-w-2xl line-clamp-2">
              {restaurant.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <div
              className="flex items-center gap-1 px-2.5 py-1 rounded-full"
              style={{ backgroundColor: themeColor }}
            >
              <Star className="w-4 h-4 fill-white" />
              <span className="font-semibold">{restaurant.rating.toFixed(1)}</span>
              <span className="opacity-85">({restaurant.reviewCount})</span>
            </div>
            <span className="text-white/90">
              {restaurant.cuisineTypes
                .map((c) =>
                  c
                    .replace(/_/g, ' ')
                    .toLowerCase()
                    .replace(/\b\w/g, (ch) => ch.toUpperCase())
                )
                .join(' • ')}
            </span>
          </div>
        </div>
      </div>

      {/* Closed Early Banner */}
      {restaurant.isClosedEarly && (
        <div className="bg-red-50 border-b border-red-200">
          <div className="container mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-red-800">
            <p className="font-semibold">
              This restaurant has closed early for today and is not accepting orders right now.
              {restaurant.closedEarlyReason ? ` (${restaurant.closedEarlyReason})` : ''}
            </p>
            {restaurant.closedEarlyUntil && (
              <span className="text-xs font-medium text-red-700">
                Scheduled to reopen: {new Date(restaurant.closedEarlyUntil).toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Info Bar */}
      <div className="bg-white border-b border-gray-100">
        <div className="container mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-2 text-gray-700">
                <Clock className="w-4 h-4 text-green-600" />
                <span>
                  {restaurant.deliveryTimeMin}-{restaurant.deliveryTimeMax} min
                </span>
              </div>
              <div className="flex items-center gap-2 text-gray-700">
                <Truck className="w-4 h-4 text-green-600" />
                <span>
                  {restaurant.deliveryFee === 0
                    ? 'Free delivery'
                    : `₺${restaurant.deliveryFee.toFixed(2)} delivery`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-gray-700">
                <ShoppingBag className="w-4 h-4 text-green-600" />
                <span>Min. ₺{restaurant.minimumOrder.toFixed(2)}</span>
              </div>
              {restaurant.phone && (
                <a
                  href={`tel:${restaurant.phone}`}
                  className="flex items-center gap-2 text-gray-700 hover:text-green-600"
                >
                  <Phone className="w-4 h-4 text-green-600" />
                  <span>{restaurant.phone}</span>
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsInfoOpen(true)}
              className="text-green-600 font-semibold hover:underline flex items-center gap-1"
            >
              Hours &amp; Location →
            </button>
          </div>
        </div>
      </div>

      {/* Active Offers Banner */}
      {restaurant.offers.length > 0 && (
        <div className="container mx-auto px-4 pt-5">
          <div className="flex gap-3 overflow-x-auto pb-1">
            {restaurant.offers.map((offer) => (
              <div
                key={offer.id}
                className="flex items-center gap-3 px-4 py-2.5 bg-gradient-to-r from-red-50 to-orange-50 border border-orange-200 rounded-xl flex-shrink-0"
              >
                <div className="p-1.5 bg-orange-500 text-white rounded-lg">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-orange-950">
                    {offer.title} (-{offer.discountPercentage}%)
                  </p>
                  {offer.description && (
                    <p className="text-xs text-orange-700">{offer.description}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rescue Section */}
      {restaurant.rescueItems.length > 0 && (
        <section className="bg-gradient-to-br from-orange-50 to-amber-50 py-8 mt-4 border-y-2 border-orange-200">
          <div className="container mx-auto px-4">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-orange-500 rounded-xl">
                <Leaf className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-orange-800">🌙 Nightly Rescue Deals</h2>
                <p className="text-orange-700 text-sm">
                  Save surplus freshly prepared meals before closing — limited portions!
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {restaurant.rescueItems.map((item) => (
                <RescueItemCard
                  key={item.id}
                  item={item}
                  onAdd={() => handleAddRescueItem(item)}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Menu Section */}
      <div className="container mx-auto px-4 py-8">
        <div className="flex gap-2 overflow-x-auto pb-4 mb-6 scrollbar-hide">
          {categories.map((category) => (
            <button
              type="button"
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

        {activeCategory === 'All' ? (
          Object.entries(groupedItems).map(([category, catItems]) => (
            <div key={category} className="mb-8">
              <h3 className="text-xl font-bold text-gray-900 mb-4">{category}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {catItems.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    themeColor={themeColor}
                    discountPercentage={getBestDiscountForMenuItem(item.id)}
                    onOpenModal={() => setSelectedItem(item)}
                    onQuickAdd={() => handleQuickAddMenuItem(item)}
                  />
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredItems.map((item) => (
              <MenuItemCard
                key={item.id}
                item={item}
                themeColor={themeColor}
                discountPercentage={getBestDiscountForMenuItem(item.id)}
                onOpenModal={() => setSelectedItem(item)}
                onQuickAdd={() => handleQuickAddMenuItem(item)}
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

      {/* Multi-Restaurant Basket Note + Floating Cart Bar (positioned to clear bottom-right Support FAB) */}
      <AnimatePresence>
        {cartCount > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-5 left-4 right-20 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto sm:w-full sm:max-w-xl z-40 space-y-2"
          >
            {restaurantCount > 1 && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2 text-xs text-blue-800 font-medium text-center shadow-sm">
                Multi-restaurant basket: items from {restaurantCount} restaurants will be placed as
                separate orders.
              </div>
            )}

            <Link href="/cart" className="block">
              <motion.div
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className="w-full flex items-center justify-between px-5 py-3.5 text-white rounded-2xl shadow-xl"
                style={{ backgroundColor: themeColor }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center font-bold text-sm">
                    {cartCount}
                  </div>
                  <span className="font-bold">View Basket</span>
                </div>
                <span className="font-bold text-lg">₺{cartSubtotal.toFixed(2)}</span>
              </motion.div>
            </Link>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <MenuItemDetailModal
        key={selectedItem?.id ?? 'none'}
        item={selectedItem}
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        themeColor={themeColor}
        discountPercentage={selectedItem ? getBestDiscountForMenuItem(selectedItem.id) : 0}
        onConfirmAdd={handleConfirmCustomItem}
      />

      <RestaurantInfoModal
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
        restaurant={restaurant}
      />
    </div>
  );
}
