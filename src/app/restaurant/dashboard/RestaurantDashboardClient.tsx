// Restaurant Dashboard Client Component
// Includes 4-step Onboarding Wizard, Multi-Restaurant Switcher, Approval Status Banner, Offers & SSE Alerts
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
  BarChart3,
  Tag,
  Clock,
  CheckCircle2,
  ShieldAlert,
  Power,
  DoorClosed,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { RestaurantOverview } from '@/presentation/components/features/restaurant/RestaurantOverview';
import {
  MenuManagement,
  type MenuItem,
  type MenuModRequestFeedback,
} from '@/presentation/components/features/restaurant/MenuManagement';
import { RestaurantSettings } from '@/presentation/components/features/restaurant/RestaurantSettings';
import { OrdersManagement } from '@/presentation/components/features/restaurant/OrdersManagement';
import { RescuePickupVerifier } from '@/presentation/components/features/restaurant/RescuePickupVerifier';
import { PartnerReviewsTab } from '@/presentation/components/features/restaurant/PartnerReviewsTab';
import { PartnerOffersTab } from '@/presentation/components/features/restaurant/PartnerOffersTab';
import { RestaurantOnboardingWizard } from '@/presentation/components/features/restaurant/RestaurantOnboardingWizard';
import { RestaurantAnalytics } from '@/presentation/components/features/restaurant/RestaurantAnalytics';
import { RestaurantTasks } from '@/presentation/components/features/restaurant/RestaurantTasks';
import { getLocalDateKey } from '@/lib/search-params';

type Tab =
  | 'overview'
  | 'orders'
  | 'menu'
  | 'offers'
  | 'reviews'
  | 'settings'
  | 'analytics'
  | 'tasks'
  | 'support';

function playIncomingOrderChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const freqs = [587.33, 880];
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
    // Autoplay policy may block audio before user gesture
  }
}

interface OwnedRestaurantSummary {
  id: string;
  name: string;
  city: string;
  isApproved: boolean;
  isVerified?: boolean;
  isActive: boolean;
  isRescueActive?: boolean;
}

interface Restaurant {
  id: string;
  name: string;
  city?: string;
  description: string | null;
  phone: string | null;
  isApproved: boolean;
  isVerified?: boolean;
  isActive: boolean;
  isRescueActive: boolean;
  closedEarlyUntil?: string | null;
  closedEarlyReason?: string | null;
  autoOpenEnabled?: boolean;
  manualOpenDate?: string | null;
  timezone?: string | null;
  enabledCategories: string[];
  cuisineTypes: string[];
  rating: number;
  reviewCount: number;
  menuItems: MenuItem[];
}

interface PendingModReq {
  id: string;
  status: string;
  adminNote?: string | null;
}

interface RestaurantDashboardClientProps {
  userId?: string;
}

const VALID_TABS: Tab[] = [
  'overview',
  'orders',
  'menu',
  'offers',
  'reviews',
  'settings',
  'analytics',
  'tasks',
  'support',
];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'orders', label: 'Orders', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'menu', label: 'Menu', icon: <UtensilsCrossed className="w-4 h-4" /> },
  { id: 'offers', label: 'Offers', icon: <Tag className="w-4 h-4" /> },
  { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'reviews', label: 'Reviews', icon: <MessageSquare className="w-4 h-4" /> },
  { id: 'tasks', label: 'Tasks', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'support', label: 'Support', icon: <HelpCircle className="w-4 h-4" /> },
];

export function RestaurantDashboardClient(_props: RestaurantDashboardClientProps) {
  void _props;
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get('tab') as Tab | null;
  const [activeTab, setActiveTab] = useState<Tab>(
    tabFromUrl && VALID_TABS.includes(tabFromUrl) ? tabFromUrl : 'overview'
  );
  const [prevTabFromUrl, setPrevTabFromUrl] = useState<Tab | null>(tabFromUrl);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | undefined>(undefined);
  const [ownedRestaurants, setOwnedRestaurants] = useState<OwnedRestaurantSummary[]>([]);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [pendingRequest, setPendingRequest] = useState<PendingModReq | null>(null);
  const [menuModificationRequests, setMenuModificationRequests] = useState<MenuModRequestFeedback[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [showAddBranchWizard, setShowAddBranchWizard] = useState(false);
  const [isTogglingRescue, setIsTogglingRescue] = useState(false);
  const [isTogglingEarlyClose, setIsTogglingEarlyClose] = useState(false);
  const [earlyCloseModalOpen, setEarlyCloseModalOpen] = useState(false);
  const [earlyCloseReason, setEarlyCloseReason] = useState('');
  const [nowTs, setNowTs] = useState<number>(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [hasNewOrders, setHasNewOrders] = useState(false);
  const [pendingOrderCount, setPendingOrderCount] = useState(0);

  if (tabFromUrl !== prevTabFromUrl) {
    setPrevTabFromUrl(tabFromUrl);
    if (tabFromUrl && VALID_TABS.includes(tabFromUrl)) {
      setActiveTab(tabFromUrl);
    }
  }

  const fetchRestaurant = useCallback(async (targetId?: string) => {
    try {
      setIsLoading(true);
      setError(null);
      const idToFetch = targetId ?? selectedRestaurantId;
      const qs = idToFetch ? `?restaurantId=${encodeURIComponent(idToFetch)}` : '';
      const response = await fetch(`/api/restaurant${qs}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.details || data.error || 'Failed to fetch restaurant');
      }

      setOwnedRestaurants(data.restaurants || []);
      setPendingRequest(data.pendingRequest || null);
      setMenuModificationRequests(data.menuModificationRequests || []);

      if (data.needsSetup || !data.restaurant) {
        setNeedsSetup(true);
        setRestaurant(null);
      } else {
        setRestaurant(data.restaurant);
        setSelectedRestaurantId(data.restaurant.id);
        setNeedsSetup(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurant');
    } finally {
      setIsLoading(false);
    }
  }, [selectedRestaurantId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const qs = selectedRestaurantId
          ? `?restaurantId=${encodeURIComponent(selectedRestaurantId)}`
          : '';
        const response = await fetch(`/api/restaurant${qs}`);
        const data = await response.json();
        if (cancelled) return;

        if (!response.ok) {
          throw new Error(data.details || data.error || 'Failed to fetch restaurant');
        }

        setOwnedRestaurants(data.restaurants || []);
        setPendingRequest(data.pendingRequest || null);
        setMenuModificationRequests(data.menuModificationRequests || []);

        if (data.needsSetup || !data.restaurant) {
          setNeedsSetup(true);
          setRestaurant(null);
        } else {
          setRestaurant(data.restaurant);
          setNeedsSetup(false);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load restaurant');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRestaurantId]);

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
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(`New Order ${payload.orderNumber || ''}`, {
            body: payload.total
              ? `New ₺${Number(payload.total).toFixed(2)} order received!`
              : 'A new order has arrived.',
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

  const toggleRescueMode = async () => {
    if (!restaurant || isTogglingRescue) return;
    setIsTogglingRescue(true);
    try {
      const response = await fetch('/api/restaurant/rescue-mode', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          isRescueActive: !restaurant.isRescueActive,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to toggle rescue mode');
      }
      setRestaurant((prev) => (prev ? { ...prev, isRescueActive: data.isRescueActive } : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle rescue mode');
    } finally {
      setIsTogglingRescue(false);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const isClosedEarlyNow = Boolean(
    restaurant?.closedEarlyUntil && new Date(restaurant.closedEarlyUntil).getTime() > nowTs
  );

  const isManualMode = restaurant?.autoOpenEnabled === false;
  const todayLocalKey = getLocalDateKey(
    new Date(nowTs),
    restaurant?.timezone || 'Europe/Istanbul'
  );
  const needsManualOpenToday = Boolean(
    restaurant && isManualMode && restaurant.manualOpenDate !== todayLocalKey
  );
  const showReopenStoreButton = isClosedEarlyNow || needsManualOpenToday;

  const handleEarlyCloseToggle = async (closeEarly: boolean, reason?: string) => {
    if (!restaurant || isTogglingEarlyClose) return;
    setIsTogglingEarlyClose(true);
    try {
      const response = await fetch('/api/restaurant/early-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          closeEarly,
          reason: closeEarly ? reason?.trim() || undefined : undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to update store closing status');
      }
      setRestaurant((prev) =>
        prev
          ? {
              ...prev,
              closedEarlyUntil: data.closedEarlyUntil,
              closedEarlyReason: data.closedEarlyReason,
              autoOpenEnabled:
                typeof data.autoOpenEnabled === 'boolean'
                  ? data.autoOpenEnabled
                  : prev.autoOpenEnabled,
              manualOpenDate:
                data.manualOpenDate !== undefined ? data.manualOpenDate : prev.manualOpenDate,
              ...(closeEarly ? { isRescueActive: false } : {}),
            }
          : null
      );
      setNowTs(Date.now());
      setEarlyCloseModalOpen(false);
      setEarlyCloseReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update store closing status');
    } finally {
      setIsTogglingEarlyClose(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-orange-500 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading your restaurant portal...</p>
        </div>
      </div>
    );
  }

  // First-time Partner 4-Step Onboarding Wizard
  if (needsSetup) {
    return (
      <RestaurantOnboardingWizard
        onSuccess={(created) => {
          setSelectedRestaurantId(created.id);
          void fetchRestaurant(created.id);
        }}
      />
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Something went wrong</h2>
          <p className="text-gray-500 mb-4">{error}</p>
          <button
            type="button"
            onClick={() => fetchRestaurant()}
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
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <Link href="/" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                <ArrowLeft className="w-5 h-5 text-gray-600" />
              </Link>
              <div className="w-10 h-10 bg-gradient-to-br from-orange-400 to-red-500 rounded-xl flex items-center justify-center shrink-0">
                <Store className="w-5 h-5 text-white" />
              </div>

              {/* Multi-Restaurant Branch Switcher */}
              <div className="flex items-center gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">
                    Partner Portal
                  </p>
                  {ownedRestaurants.length > 1 ? (
                    <select
                      aria-label="Select restaurant branch"
                      value={restaurant?.id || ''}
                      onChange={(e) => {
                        setIsLoading(true);
                        setSelectedRestaurantId(e.target.value);
                      }}
                      className="font-bold text-gray-900 text-sm bg-transparent border border-gray-200 rounded-lg px-2 py-0.5 focus:ring-2 focus:ring-orange-500 outline-none"
                    >
                      {ownedRestaurants.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name} ({branch.city})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="font-bold text-gray-900 text-sm">
                      {restaurant?.name || 'My Restaurant'}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAddBranchWizard(true)}
                  title="Add another restaurant branch"
                  className="ml-1 inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Add Branch</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {restaurant && restaurant.isApproved && restaurant.isActive && (
                <button
                  type="button"
                  onClick={() => {
                    if (showReopenStoreButton) {
                      void handleEarlyCloseToggle(false);
                    } else {
                      setEarlyCloseReason('');
                      setEarlyCloseModalOpen(true);
                    }
                  }}
                  disabled={isTogglingEarlyClose}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-semibold text-sm transition-colors disabled:opacity-60 ${
                    showReopenStoreButton
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
                      : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                  }`}
                >
                  {isTogglingEarlyClose ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : showReopenStoreButton ? (
                    <Power className="w-4 h-4" />
                  ) : (
                    <DoorClosed className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {showReopenStoreButton
                      ? 'Reopen Store Now'
                      : isManualMode
                        ? 'Close Store Now'
                        : 'Close Early Today'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleRescueMode}
                disabled={isTogglingRescue}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-medium text-sm transition-colors disabled:opacity-60 ${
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
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-3 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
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

      {/* Live Approval / Status Banner */}
      {restaurant && (
        <div className="container mx-auto px-4 pt-5">
          {!restaurant.isActive ? (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-center gap-3 text-sm text-red-800">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" />
              <span>
                <strong>Branch Suspended or Inactive:</strong> Your restaurant is currently hidden
                from customers. Contact Admin Support for reinstatement.
              </span>
            </div>
          ) : !restaurant.isApproved ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3 text-sm text-amber-900">
              <Clock className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                <strong>Pending Admin Review:</strong> Your restaurant application is under review.
                You can build your menu and promotions now—once approved, your store goes live
                automatically!
              </span>
            </div>
          ) : pendingRequest?.status === 'CHANGES_REQUESTED' ? (
            <div className="p-3.5 bg-orange-50 border border-orange-200 rounded-xl flex items-center justify-between gap-3 text-sm text-orange-900">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-orange-600 shrink-0" />
                <span>
                  <strong>Changes Requested:</strong> {pendingRequest.adminNote || 'An admin left feedback on your profile update.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="px-3 py-1 bg-orange-600 text-white rounded-lg text-xs font-semibold shrink-0"
              >
                Review Settings
              </button>
            </div>
          ) : isClosedEarlyNow ? (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-sm text-red-900">
              <div className="flex items-center gap-3">
                <DoorClosed className="w-5 h-5 text-red-600 shrink-0" />
                <span>
                  <strong>Closed Early — Not Receiving Orders:</strong>{' '}
                  {isManualMode ? (
                    <>
                      Manual Daily Opening is active — your store will remain closed until you click{' '}
                      <strong>Reopen Store Now</strong>
                      {restaurant.closedEarlyReason ? ` (${restaurant.closedEarlyReason})` : ''}.
                    </>
                  ) : (
                    <>
                      Customers cannot place new orders until{' '}
                      <strong>
                        {restaurant.closedEarlyUntil
                          ? new Date(restaurant.closedEarlyUntil).toLocaleString()
                          : 'tomorrow'}
                      </strong>
                      {restaurant.closedEarlyReason ? ` (${restaurant.closedEarlyReason})` : ''}.
                    </>
                  )}
                </span>
              </div>
              <button
                type="button"
                disabled={isTogglingEarlyClose}
                onClick={() => void handleEarlyCloseToggle(false)}
                className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-60 shrink-0"
              >
                Reopen Store Now
              </button>
            </div>
          ) : needsManualOpenToday ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-sm text-amber-900">
              <div className="flex items-center gap-3">
                <Power className="w-5 h-5 text-amber-600 shrink-0" />
                <span>
                  <strong>Manual Opening Mode — Store Closed for Today:</strong> You configured your
                  store to open manually each day. Press <strong>Reopen Store Now</strong> when
                  you&apos;re ready to accept customer orders today.
                </span>
              </div>
              <button
                type="button"
                disabled={isTogglingEarlyClose}
                onClick={() => void handleEarlyCloseToggle(false)}
                className="px-3.5 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-60 shrink-0"
              >
                Reopen Store Now
              </button>
            </div>
          ) : (
            <div className="px-3.5 py-2 bg-green-50/80 border border-green-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs text-green-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                <span>
                  <strong>Approved &amp; Live</strong> — Accepting orders in{' '}
                  {restaurant.city || 'your area'}
                </span>
              </div>
              <span className="px-2 py-0.5 bg-white/80 border border-green-200 rounded-full text-[11px] font-semibold text-green-700">
                {isManualMode ? 'Manual Daily Open (Opened Today)' : 'Auto Daily Schedule'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="container mx-auto px-4 py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${restaurant?.id}-${activeTab}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'overview' && (
              <RestaurantOverview
                restaurantId={restaurant?.id}
                onNavigate={(tab) => setActiveTab(tab)}
              />
            )}
            {activeTab === 'analytics' && <RestaurantAnalytics restaurantId={restaurant?.id} />}
            {activeTab === 'tasks' && <RestaurantTasks restaurantId={restaurant?.id} />}
            {activeTab === 'orders' && (
              <div className="space-y-6">
                <RescuePickupVerifier restaurantId={restaurant?.id} />
                <OrdersManagement restaurantId={restaurant?.id} />
              </div>
            )}
            {activeTab === 'menu' && (
              <MenuManagement
                restaurantId={restaurant?.id}
                initialItems={restaurant?.menuItems}
                availableCategories={restaurant?.enabledCategories || []}
                menuModificationRequests={menuModificationRequests}
                onUpdate={() => fetchRestaurant(restaurant?.id)}
              />
            )}
            {activeTab === 'offers' && (
              <PartnerOffersTab
                restaurantId={restaurant?.id}
                menuItems={(restaurant?.menuItems || []).map((i) => ({
                  id: i.id,
                  name: i.name,
                  price: i.price,
                }))}
              />
            )}
            {activeTab === 'reviews' && <PartnerReviewsTab restaurantId={restaurant?.id} />}
            {activeTab === 'settings' && (
              <RestaurantSettings
                restaurantId={restaurant?.id}
                onUpdate={() => fetchRestaurant(restaurant?.id)}
              />
            )}
            {activeTab === 'support' && (
              <div className="max-w-2xl mx-auto text-center py-12 bg-white rounded-2xl border border-gray-100 shadow-sm p-8">
                <HelpCircle className="w-16 h-16 text-orange-400 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-gray-900 mb-2">Partner Support Center</h2>
                <p className="text-gray-500 mb-6 text-sm">
                  Need help with payouts, menu approvals, or delivery disputes? Open a support
                  ticket directly with your regional Admin team.
                </p>
                <Link
                  href={
                    restaurant?.id
                      ? `/profile/support?restaurantId=${encodeURIComponent(restaurant.id)}`
                      : '/profile/support'
                  }
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-orange-500 to-red-500 text-white rounded-xl font-bold hover:from-orange-600 hover:to-red-600 transition-colors"
                >
                  <HelpCircle className="w-5 h-5" />
                  Go to Support Center
                </Link>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Close Early Confirmation Modal */}
      {earlyCloseModalOpen && restaurant && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !isTogglingEarlyClose && setEarlyCloseModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-red-100 text-red-700 rounded-xl">
                  <DoorClosed className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-900">Close Restaurant Early?</h3>
                  <p className="text-xs text-gray-500">{restaurant.name}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isTogglingEarlyClose}
                onClick={() => setEarlyCloseModalOpen(false)}
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                Your store will immediately stop receiving new customer orders, hide active Nightly
                Food Rescue listings, and display as <strong>Closed Early</strong>. It will
                automatically reopen at your next scheduled opening time — or you can click{' '}
                <strong>Reopen Store Now</strong> anytime.
              </div>
              {pendingOrderCount > 0 && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 font-medium">
                  Heads up: You currently have <strong>{pendingOrderCount}</strong> active order
                  {pendingOrderCount === 1 ? '' : 's'} in your queue. Closing early prevents new
                  orders, but you must still prepare, hand over, or cancel existing orders.
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Optional Note for Customers
                </label>
                <input
                  type="text"
                  value={earlyCloseReason}
                  onChange={(e) => setEarlyCloseReason(e.target.value)}
                  placeholder="e.g., Sold out for today, kitchen maintenance..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-red-500 outline-none"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={isTogglingEarlyClose}
                onClick={() => setEarlyCloseModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Stay Open
              </button>
              <button
                type="button"
                disabled={isTogglingEarlyClose}
                onClick={() => void handleEarlyCloseToggle(true, earlyCloseReason)}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {isTogglingEarlyClose && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Close Early Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Additional Branch Modal */}
      {showAddBranchWizard && (
        <RestaurantOnboardingWizard
          isModal
          onCancel={() => setShowAddBranchWizard(false)}
          onSuccess={(created) => {
            setShowAddBranchWizard(false);
            setSelectedRestaurantId(created.id);
            void fetchRestaurant(created.id);
          }}
        />
      )}
    </div>
  );
}
