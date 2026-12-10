// User Profile Page with Tabs & Personal Sustainability Impact
'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import { motion } from 'framer-motion';
import {
  User,
  MapPin,
  ShoppingBag,
  Heart,
  Settings,
  Bell,
  Camera,
  Edit2,
  Cake,
  Leaf,
  Bike,
  ArrowRight,
} from 'lucide-react';
import { SavedAddresses } from '@/presentation/components/features/profile/SavedAddresses';
import { OrderHistory } from '@/presentation/components/features/profile/OrderHistory';
import { Favorites } from '@/presentation/components/features/profile/Favorites';
import { SustainabilityImpactBanner } from '@/presentation/components/features/rescue/SustainabilityImpactBanner';
import { useSession } from 'next-auth/react';
import Link from 'next/link';

type Tab = 'addresses' | 'orders' | 'favorites' | 'settings';

const VALID_TABS: Tab[] = ['addresses', 'orders', 'favorites', 'settings'];

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'addresses', label: 'Addresses', icon: <MapPin className="w-5 h-5" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-5 h-5" /> },
  { id: 'favorites', label: 'Favorites', icon: <Heart className="w-5 h-5" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
];

interface UserProfile {
  name: string;
  email: string;
  phone: string | null;
  image: string | null;
  age: number | null;
  stats: {
    totalOrders: number;
    favorites: number;
    addresses: number;
    rescueOrders: number;
    savedAmount: number;
    mealsRescued?: number;
    kgFoodSaved?: number;
    kgCo2Saved?: number;
  };
}

function ProfileSettings() {
  const [notifications, setNotifications] = useState({
    orderUpdates: true,
    rescueDeals: true,
    promotions: false,
    newsletter: false,
  });

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
          <User className="w-5 h-5 text-green-500" />
          Profile Settings
        </h3>
        <p className="text-gray-500 text-sm mb-4">
          Update your personal information, profile picture, and notification preferences.
        </p>
        <Link
          href="/profile/settings"
          className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-colors"
        >
          <Settings className="w-4 h-4" />
          Edit Profile
        </Link>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
          <Bell className="w-5 h-5 text-green-500" />
          Quick Notification Preferences
        </h3>
        <div className="space-y-3">
          {[
            {
              key: 'orderUpdates',
              label: 'Order Updates',
              desc: 'Get notified about your order status',
            },
            {
              key: 'rescueDeals',
              label: 'Rescue Deals',
              desc: 'Be the first to know about new nightly rescue offers',
            },
            {
              key: 'promotions',
              label: 'Promotions',
              desc: 'Receive special offers and discounts',
            },
            {
              key: 'newsletter',
              label: 'Newsletter',
              desc: 'Weekly tips and food waste sustainability insights',
            },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-colors"
            >
              <div>
                <p className="font-medium text-gray-900">{item.label}</p>
                <p className="text-sm text-gray-500">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={notifications[item.key as keyof typeof notifications]}
                onChange={(e) =>
                  setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="rounded border-gray-300 text-green-500 focus:ring-green-500 w-5 h-5"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-red-100 p-6">
        <h3 className="text-lg font-bold text-red-600 mb-4">Security &amp; Account</h3>
        <p className="text-gray-500 text-sm mb-4">
          Change your password or deactivate your account.
        </p>
        <Link
          href="/profile/settings"
          className="px-4 py-2 border border-red-500 text-red-600 rounded-xl font-medium hover:bg-red-50 transition-colors inline-flex items-center gap-2"
        >
          Manage Account
        </Link>
      </div>
    </div>
  );
}

function ProfilePageContent() {
  const router = useRouter();
  const { data: session } = useSession();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab') as Tab | null;
  const resolvedUrlTab: Tab | null = rawTab && VALID_TABS.includes(rawTab) ? rawTab : null;

  const [activeTab, setActiveTab] = useState<Tab>(resolvedUrlTab || 'orders');
  const [prevUrlTab, setPrevUrlTab] = useState<Tab | null>(resolvedUrlTab);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  if (resolvedUrlTab !== prevUrlTab) {
    setPrevUrlTab(resolvedUrlTab);
    if (resolvedUrlTab) {
      setActiveTab(resolvedUrlTab);
    }
  }

  useEffect(() => {
    let active = true;

    fetch('/api/user/profile', { cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) {
          const returnUrl = encodeURIComponent(window.location.pathname);
          router.replace(`/login?callbackUrl=${returnUrl}`);
          return null;
        }
        return { ok: response.ok, data: await response.json() };
      })
      .then((result) => {
        if (!active || !result) return;
        const { ok, data } = result;
        if (ok && data.user) {
          setUser({
            name: data.user.name || 'User',
            email: data.user.email,
            phone: data.user.phone,
            image: data.user.image,
            age: data.user.age,
            stats: {
              totalOrders: data.user.stats?.totalOrders || 0,
              favorites: data.user.stats?.favorites || 0,
              addresses: data.user.stats?.addresses || 0,
              rescueOrders: data.user.stats?.rescueOrders || 0,
              savedAmount: data.user.stats?.savedAmount || 0,
              mealsRescued: data.user.stats?.mealsRescued || 0,
              kgFoodSaved: data.user.stats?.kgFoodSaved || 0,
              kgCo2Saved: data.user.stats?.kgCo2Saved || 0,
            },
          });
        }
      })
      .catch((error) => {
        console.error('Failed to fetch profile:', error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full" />
      </div>
    );
  }

  const displayName = user?.name || session?.user?.name || 'User';
  const displayEmail = user?.email || session?.user?.email || '';

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Profile Header */}
      <div className="bg-gradient-to-r from-green-600 to-emerald-600 text-white">
        <div className="container mx-auto px-4 py-8">
          <div className="flex flex-col md:flex-row items-center gap-6">
            {/* Avatar */}
            <div className="relative">
              <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center text-3xl font-bold overflow-hidden">
                {user?.image ? (
                  <Image
                    src={user.image}
                    alt={displayName}
                    width={96}
                    height={96}
                    className="w-full h-full rounded-full object-cover"
                    unoptimized
                  />
                ) : (
                  displayName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()
                    .slice(0, 2) || 'U'
                )}
              </div>
              <Link
                href="/profile/settings"
                aria-label="Update profile photo"
                className="absolute bottom-0 right-0 p-2 bg-white text-green-600 rounded-full shadow-lg hover:bg-gray-100 transition-colors"
              >
                <Camera className="w-4 h-4" />
              </Link>
            </div>

            {/* User Info */}
            <div className="text-center md:text-left flex-1">
              <h1 className="text-2xl font-bold flex items-center justify-center md:justify-start gap-2">
                {displayName}
                {user?.age && (
                  <span className="text-lg font-normal text-green-100 flex items-center gap-1">
                    <Cake className="w-4 h-4" />
                    {user.age} yrs
                  </span>
                )}
                <Link
                  href="/profile/settings"
                  aria-label="Edit profile"
                  className="p-1 hover:bg-white/20 rounded"
                >
                  <Edit2 className="w-4 h-4" />
                </Link>
              </h1>
              <p className="text-green-100">{displayEmail}</p>
              {(user?.stats.kgCo2Saved ?? 0) > 0 && (
                <div className="inline-flex items-center gap-1.5 mt-2 px-3 py-1 bg-white/15 rounded-full text-xs font-semibold text-green-50">
                  <Leaf className="w-3.5 h-3.5" />
                  Saved {user?.stats.kgFoodSaved?.toFixed(1)} kg food ·{' '}
                  {user?.stats.kgCo2Saved?.toFixed(1)} kg CO₂ prevented
                </div>
              )}
            </div>

            {/* Stats */}
            <div className="flex gap-8">
              <div className="text-center">
                <p className="text-3xl font-bold">{user?.stats.totalOrders || 0}</p>
                <p className="text-green-100 text-sm">Orders</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold">{user?.stats.rescueOrders || 0}</p>
                <p className="text-green-100 text-sm">Rescues</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold">₺{(user?.stats.savedAmount || 0).toFixed(0)}</p>
                <p className="text-green-100 text-sm">Saved</p>
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="container mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto pb-px">
            {TABS.map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 font-medium text-sm whitespace-nowrap transition-colors border-b-2 ${
                  activeTab === tab.id
                    ? 'border-white text-white'
                    : 'border-transparent text-green-200 hover:text-white'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="container mx-auto px-4 py-8">
        <SustainabilityImpactBanner variant="personal" />

        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          {activeTab === 'addresses' && <SavedAddresses />}
          {activeTab === 'orders' && <OrderHistory />}
          {activeTab === 'favorites' && <Favorites />}
          {activeTab === 'settings' && <ProfileSettings />}
        </motion.div>

        {/* Courier Program CTA (Customer -> Apply; Courier -> Open Courier Portal) */}
        {session?.user?.role === 'CUSTOMER' && (
          <div className="mt-8 bg-white rounded-2xl border border-sky-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-sky-50 text-sky-600 rounded-xl shrink-0">
                <Bike className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Want to deliver with RePlate?</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Apply directly from your account — pick your city, upload your license/vehicle
                  details, and your local area admin will verify and unlock your Courier Portal.
                </p>
              </div>
            </div>
            <Link
              href="/profile/become-courier"
              className="px-4 py-2.5 bg-sky-600 text-white rounded-xl text-xs font-bold hover:bg-sky-700 inline-flex items-center gap-1.5 shadow-xs"
            >
              Become a Courier <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {session?.user?.role === 'COURIER' && (
          <div className="mt-8 bg-white rounded-2xl border border-emerald-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
                <Bike className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">RePlate Courier Portal Active</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Go online, claim available deliveries in your city, and track your delivery
                  history and earnings.
                </p>
              </div>
            </div>
            <Link
              href="/courier"
              className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-1.5 shadow-xs"
            >
              Open Courier Portal <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="animate-spin w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full" />
        </div>
      }
    >
      <ProfilePageContent />
    </Suspense>
  );
}
