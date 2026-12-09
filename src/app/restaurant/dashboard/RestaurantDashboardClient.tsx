// Restaurant Dashboard Client Component
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  LayoutDashboard, 
  UtensilsCrossed, 
  Settings, 
  ArrowLeft,
  Bell,
  Store,
  Leaf,
  Loader2,
  Plus,
  AlertCircle,
  ClipboardList,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import Link from 'next/link';
import { RestaurantOverview } from '@/presentation/components/features/restaurant/RestaurantOverview';
import { MenuManagement } from '@/presentation/components/features/restaurant/MenuManagement';
import { RestaurantSettings } from '@/presentation/components/features/restaurant/RestaurantSettings';

import { OrdersManagement } from '@/presentation/components/features/restaurant/OrdersManagement';
import { RescuePickupVerifier } from '@/presentation/components/features/restaurant/RescuePickupVerifier';
import { PartnerReviewsTab } from '@/presentation/components/features/restaurant/PartnerReviewsTab';
import { RestaurantAnalytics } from '@/presentation/components/features/restaurant/RestaurantAnalytics';
import { RestaurantTasks } from '@/presentation/components/features/restaurant/RestaurantTasks';
import { BarChart3 } from 'lucide-react';

type Tab = 'overview' | 'orders' | 'menu' | 'reviews' | 'settings' | 'analytics' | 'tasks' | 'support';

function playIncomingOrderChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880]; // Crisp D5 -> A5 kitchen alert chime
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
    });
  } catch {
    // Browser autoplay policy may require prior user interaction
  }
}

interface DashboardMenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  ingredients?: string;
  nutritionInfo?: string;
  maxDailyQuantity?: number;
  soldCount?: number;
  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

interface Restaurant {
  id: string;
  name: string;
  description: string | null;
  phone: string | null;
  isRescueActive: boolean;
  enabledCategories: string[];
  cuisineTypes: string[];
  rating: number;
  reviewCount: number;
  menuItems: DashboardMenuItem[];
}

interface RestaurantDashboardClientProps {
  userId?: string;
}

const VALID_TABS: Tab[] = [
  'overview',
  'menu',
  'reviews',
  'settings',
  'analytics',
  'tasks',
  'orders',
  'support',
];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-5 h-5" /> },
  { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-5 h-5" /> },
  { id: 'orders', label: 'Orders', icon: <ClipboardList className="w-5 h-5" /> },
  { id: 'tasks', label: 'Tasks', icon: <ClipboardList className="w-5 h-5" /> }, // Reusing icon or imports another? Check check.
  { id: 'menu', label: 'Menu Management', icon: <UtensilsCrossed className="w-5 h-5" /> },
  { id: 'reviews', label: 'Reviews', icon: <MessageSquare className="w-5 h-5" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  { id: 'support', label: 'Support', icon: <HelpCircle className="w-5 h-5" /> },
];

export function RestaurantDashboardClient(_props: RestaurantDashboardClientProps) {
  void _props;
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get('tab') as Tab | null;
  const [activeTab, setActiveTab] = useState<Tab>(
    tabFromUrl && VALID_TABS.includes(tabFromUrl) ? tabFromUrl : 'overview'
  );
  const [prevTabFromUrl, setPrevTabFromUrl] = useState<Tab | null>(tabFromUrl);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [isTogglingRescue, setIsTogglingRescue] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasNewOrders, setHasNewOrders] = useState(false);
  const [pendingOrderCount, setPendingOrderCount] = useState(0);

  // Sync active tab when URL search params change without triggering cascading effect renders
  if (tabFromUrl !== prevTabFromUrl) {
    setPrevTabFromUrl(tabFromUrl);
    if (tabFromUrl && VALID_TABS.includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }

  // Fetch restaurant data
  const fetchRestaurant = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const response = await fetch('/api/restaurant');
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.details || data.error || 'Failed to fetch restaurant');
      }
      
      if (data.needsSetup || !data.restaurant) {
        setNeedsSetup(true);
        setRestaurant(null);
      } else {
        setRestaurant(data.restaurant);
        setNeedsSetup(false);
      }
    } catch (err) {
      console.error('Fetch restaurant error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load restaurant');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/restaurant');
        const data = await response.json();
        if (cancelled) return;

        if (!response.ok) {
          throw new Error(data.details || data.error || 'Failed to fetch restaurant');
        }

        if (data.needsSetup || !data.restaurant) {
          setNeedsSetup(true);
          setRestaurant(null);
        } else {
          setRestaurant(data.restaurant);
          setNeedsSetup(false);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Fetch restaurant error:', err);
          setError(err instanceof Error ? err.message : 'Failed to load restaurant');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time SSE incoming-order stream with Web Audio chime alert
  useEffect(() => {
    if (!restaurant?.id) return;

    const es = new EventSource(
      `/api/restaurant/orders/stream?restaurantId=${encodeURIComponent(restaurant.id)}`
    );

    es.addEventListener('new_order', (ev) => {
      setHasNewOrders(true);
      playIncomingOrderChime();
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(`New Order ${payload.orderNumber || ''}`, {
            body: payload.total ? `New ₺${Number(payload.total).toFixed(2)} order received!` : 'A new order has arrived.',
          });
        }
      } catch {
        // Non-blocking
      }
    });

    es.addEventListener('snapshot', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data);
        if (typeof payload.pendingCount === 'number') {
          setPendingOrderCount(payload.pendingCount);
        }
      } catch {
        // Ignore
      }
    });

    return () => {
      es.close();
    };
  }, [restaurant?.id]);

  // Toggle rescue mode
  const toggleRescueMode = async () => {
    if (!restaurant || isTogglingRescue) return;
    
    setIsTogglingRescue(true);
    try {
      const response = await fetch('/api/restaurant/rescue-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRescueActive: !restaurant.isRescueActive }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to toggle rescue mode');
      }
      
      setRestaurant(prev => prev ? { ...prev, isRescueActive: data.isRescueActive } : null);
    } catch (err) {
      console.error('Toggle rescue error:', err);
      setError(err instanceof Error ? err.message : 'Failed to toggle rescue mode');
    } finally {
      setIsTogglingRescue(false);
    }
  };

  // Create new restaurant
  const createRestaurant = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('/api/restaurant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'My Restaurant' }),
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to create restaurant');
      }
      
      setRestaurant(data.restaurant);
      setNeedsSetup(false);
      setActiveTab('settings'); // Go to settings to complete setup
    } catch (err) {
      console.error('Create restaurant error:', err);
      setError(err instanceof Error ? err.message : 'Failed to create restaurant');
    } finally {
      setIsLoading(false);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading your restaurant...</p>
        </div>
      </div>
    );
  }

  // Setup prompt for new restaurant owners
  if (needsSetup) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center"
        >
          <div className="w-16 h-16 bg-gradient-to-br from-orange-400 to-red-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Store className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Welcome to RePlate Partner Portal!</h1>
          <p className="text-gray-500 mb-6">
            Let&apos;s set up your restaurant profile so you can start receiving orders and participating in our Nightly Food Rescue program.
          </p>
          <button
            onClick={createRestaurant}
            className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-xl font-bold hover:from-orange-600 hover:to-red-600 transition-colors"
          >
            <Plus className="w-5 h-5" />
            Create My Restaurant
          </button>
          <Link href="/" className="block mt-4 text-gray-500 hover:text-gray-700 text-sm">
            ← Back to Home
          </Link>
        </motion.div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h2>
          <p className="text-gray-500 mb-4">{error}</p>
          <button
            onClick={fetchRestaurant}
            className="px-6 py-2 bg-gray-900 text-white rounded-xl font-medium hover:bg-gray-800"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-16 z-40">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <Link href="/" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </Link>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-orange-400 to-red-500 rounded-xl flex items-center justify-center">
                  <Store className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="font-bold text-gray-900">Restaurant Portal</h1>
                  <p className="text-xs text-gray-500">{restaurant?.name || 'My Restaurant'}</p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {/* Interactive Rescue Mode Toggle */}
              <button
                type="button"
                onClick={toggleRescueMode}
                disabled={isTogglingRescue}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl font-medium transition-colors disabled:opacity-60 ${
                  restaurant?.isRescueActive
                    ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                }`}
              >
                <Leaf className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {restaurant?.isRescueActive ? 'Rescue Mode Active' : 'Standard Mode'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHasNewOrders(false);
                  setActiveTab('orders');
                }}
                aria-label="View incoming orders"
                className="relative p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <Bell className="w-5 h-5 text-gray-600" />
                {(hasNewOrders || pendingOrderCount > 0) && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {pendingOrderCount > 0 ? pendingOrderCount : '!'}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 -mb-px overflow-x-auto">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="container mx-auto px-4 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'overview' && (
              <RestaurantOverview onNavigate={(tab) => setActiveTab(tab)} />
            )}
            {activeTab === 'analytics' && (
              <RestaurantAnalytics />
            )}
             {activeTab === 'tasks' && (
              <RestaurantTasks />
            )}
            {activeTab === 'orders' && (
              <div>
                <RescuePickupVerifier restaurantId={restaurant?.id} />
                <OrdersManagement restaurantId={restaurant?.id} />
              </div>
            )}
            {activeTab === 'menu' && (
              <MenuManagement 
                restaurantId={restaurant?.id} 
                initialItems={restaurant?.menuItems}
                availableCategories={restaurant?.enabledCategories || []}
                onUpdate={fetchRestaurant}
              />
            )}
            {activeTab === 'reviews' && (
              <PartnerReviewsTab restaurantId={restaurant?.id} />
            )}
            {activeTab === 'settings' && (
              <RestaurantSettings 
                restaurantId={restaurant?.id}
                onUpdate={fetchRestaurant}
              />
            )}
            {activeTab === 'support' && (
              <div className="max-w-2xl mx-auto text-center py-12">
                <HelpCircle className="w-16 h-16 text-orange-300 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-gray-900 mb-2">Need Help?</h2>
                <p className="text-gray-500 mb-6">Visit our Support Center to create a ticket or check your existing requests.</p>
                <a
                  href="/profile/support"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-xl font-bold hover:from-orange-600 hover:to-red-600 transition-colors"
                >
                  <HelpCircle className="w-5 h-5" />
                  Go to Support Center
                </a>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
