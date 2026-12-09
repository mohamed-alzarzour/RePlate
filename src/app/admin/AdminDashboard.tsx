// Admin Command Center Dashboard - Overview Charts, Restaurants, Users Directory, Orders & Global Search
'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Store,
  ShoppingBag,
  Users,
  Check,
  X,
  Loader2,
  AlertCircle,
  Clock,
  DollarSign,
  TrendingUp,
  Search,
  ChevronLeft,
  ChevronRight,
  Ban,
  ShieldCheck,
  Leaf,
  Eye,
  FileDiff,
  MessageSquare,
} from 'lucide-react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { UserDetailsModal } from '@/presentation/components/features/admin/UserDetailsModal';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';

type Tab = 'stats' | 'restaurants' | 'users' | 'orders';

interface Stats {
  totalUsers: number;
  totalRestaurants: number;
  pendingApprovals: number;
  totalOrders: number;
  totalRevenue: number;
  adminJurisdiction: string[];
  uncoveredRegions: string[];
  openTickets?: number;
  pendingModRequests?: number;
  rescueSummary?: {
    totalRescueOrders: number;
    activeListings: number;
    estimatedCo2SavedKg: number;
  };
  trend?: Array<{ date: string; revenue: number; orders: number }>;
  regionalBreakdown?: Array<{ city: string; orders: number; revenue: number }>;
}

interface AdminRestaurant {
  id: string;
  name: string;
  city: string;
  description: string | null;
  isApproved: boolean;
  isVerified: boolean;
  isActive: boolean;
  rating: number;
  createdAt: string;
  owner: { id: string; name: string; email: string };
  _count: { menuItems: number; orders?: number };
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus?: string;
  total: number;
  createdAt: string;
  isRescueOrder: boolean;
  customer: { id: string; name: string; email: string };
  restaurant: { id: string; name: string; city?: string };
  items: { name: string; quantity: number; totalPrice: number }[];
}

interface AdminUserRow {
  id: string;
  name: string;
  surname?: string | null;
  email: string;
  phone: string | null;
  employeeNumber?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  adminJurisdiction?: string[];
  role: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'COURIER' | 'ADMIN';
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  _count: { orders: number };
}

interface GlobalSearchResults {
  users: Array<{ id: string; name: string; email: string; role: string }>;
  restaurants: Array<{ id: string; name: string; city: string; isApproved: boolean }>;
  orders: Array<{ id: string; orderNumber: string; status: string; total: number }>;
}

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'stats', label: 'Overview & Charts', icon: <TrendingUp className="w-4 h-4" /> },
  { id: 'restaurants', label: 'Restaurants & Approvals', icon: <Store className="w-4 h-4" /> },
  { id: 'users', label: 'Users Directory', icon: <Users className="w-4 h-4" /> },
  { id: 'orders', label: 'Orders & Refunds', icon: <ShoppingBag className="w-4 h-4" /> },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('stats');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Global search
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState<GlobalSearchResults>({
    users: [],
    restaurants: [],
    orders: [],
  });
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Modals
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  // Data states
  const [stats, setStats] = useState<Stats | null>(null);
  const [restaurants, setRestaurants] = useState<AdminRestaurant[]>([]);
  const [restaurantFilter, setRestaurantFilter] = useState<'all' | 'pending' | 'active' | 'suspended'>('all');
  const [restaurantSearch, setRestaurantSearch] = useState('');

  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderSearch, setOrderSearch] = useState('');

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [callerIsGlobalAdmin, setCallerIsGlobalAdmin] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [userTotal, setUserTotal] = useState(0);

  const fetchTabData = useCallback(
    async (tab: Tab) => {
      setIsLoading(true);
      setError(null);
      try {
        if (tab === 'users') {
          const params = new URLSearchParams({
            tab: 'users',
            page: String(userPage),
            limit: '20',
          });
          if (userSearch.trim()) params.set('q', userSearch.trim());
          if (userRoleFilter) params.set('role', userRoleFilter);
          if (userStatusFilter) params.set('status', userStatusFilter);

          const res = await fetch(`/api/admin?${params.toString()}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed to load users');
          setUsers(data.users || []);
          setCallerIsGlobalAdmin(Boolean(data.callerIsGlobalAdmin));
          setUserTotalPages(data.pagination?.totalPages || 1);
          setUserTotal(data.pagination?.total || 0);
          return;
        }

        const res = await fetch(`/api/admin?tab=${tab}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load data');

        if (tab === 'stats') setStats(data.stats);
        if (tab === 'restaurants') setRestaurants(data.restaurants || []);
        if (tab === 'orders') setOrders(data.orders || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setIsLoading(false);
      }
    },
    [userPage, userSearch, userRoleFilter, userStatusFilter]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (activeTab === 'users') {
          const params = new URLSearchParams({
            tab: 'users',
            page: String(userPage),
            limit: '20',
          });
          if (userSearch.trim()) params.set('q', userSearch.trim());
          if (userRoleFilter) params.set('role', userRoleFilter);
          if (userStatusFilter) params.set('status', userStatusFilter);

          const res = await fetch(`/api/admin?${params.toString()}`);
          const data = await res.json();
          if (cancelled) return;
          if (!res.ok) throw new Error(data.error || 'Failed to load users');
          setUsers(data.users || []);
          setCallerIsGlobalAdmin(Boolean(data.callerIsGlobalAdmin));
          setUserTotalPages(data.pagination?.totalPages || 1);
          setUserTotal(data.pagination?.total || 0);
          setError(null);
          return;
        }

        const res = await fetch(`/api/admin?tab=${activeTab}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load data');

        if (activeTab === 'stats') setStats(data.stats);
        if (activeTab === 'restaurants') setRestaurants(data.restaurants || []);
        if (activeTab === 'orders') setOrders(data.orders || []);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load data');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, userPage, userSearch, userRoleFilter, userStatusFilter]);

  const handleAction = async (action: string, id: string, promptReason?: string) => {
    let reason: string | undefined;
    if (promptReason) {
      const entered = prompt(promptReason);
      if (entered === null) return;
      reason = entered.trim() || undefined;
    }

    setActionLoading(id);
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Action failed');
      await fetchTabData(activeTab);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUserQuickPatch = async (
    userId: string,
    payload: { isActive?: boolean; role?: AdminUserRow['role']; reason?: string }
  ) => {
    setActionLoading(userId);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user');
      await fetchTabData('users');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setActionLoading(null);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return 'bg-green-100 text-green-700';
      case 'CANCELLED':
        return 'bg-red-100 text-red-700';
      case 'REFUNDED':
        return 'bg-purple-100 text-purple-700';
      case 'PENDING':
        return 'bg-yellow-100 text-yellow-700';
      case 'PREPARING':
        return 'bg-blue-100 text-blue-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const filteredRestaurants = restaurants.filter((r) => {
    const matchesStatus =
      restaurantFilter === 'all'
        ? true
        : restaurantFilter === 'pending'
          ? !r.isApproved && r.isActive
          : restaurantFilter === 'active'
            ? r.isApproved && r.isActive
            : !r.isActive;
    const q = restaurantSearch.toLowerCase().trim();
    const matchesQuery =
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q) ||
      r.owner.email.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const pendingRestaurantCount = restaurants.filter((r) => !r.isApproved && r.isActive).length;

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-6">
      {/* Sub-header: Tabs + Global Search */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex gap-1.5 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl font-medium text-sm transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.id === 'restaurants' && (stats?.pendingApprovals || pendingRestaurantCount) > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[11px] font-bold rounded-full ${
                    activeTab === 'restaurants'
                      ? 'bg-white text-red-600'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {activeTab === 'restaurants' ? pendingRestaurantCount : stats?.pendingApprovals}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Global Search Bar (All 3 entity types clickable!) */}
        <div className="relative w-full lg:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={globalSearchQuery}
            onChange={async (e) => {
              const query = e.target.value;
              setGlobalSearchQuery(query);
              if (query.trim().length >= 2) {
                setIsSearching(true);
                setShowSearchResults(true);
                try {
                  const res = await fetch(
                    `/api/admin/search?q=${encodeURIComponent(query.trim())}`
                  );
                  const data = await res.json();
                  if (res.ok && data.results) setGlobalSearchResults(data.results);
                } finally {
                  setIsSearching(false);
                }
              } else {
                setShowSearchResults(false);
              }
            }}
            onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
            placeholder="Global search: users, restaurants, orders..."
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
          />

          {showSearchResults && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-200 max-h-96 overflow-y-auto z-50">
              {isSearching ? (
                <div className="p-4 text-center">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-red-500" />
                </div>
              ) : (
                <>
                  {globalSearchResults.users?.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-[11px] font-bold text-gray-400">USERS</p>
                      {globalSearchResults.users.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onMouseDown={() => {
                            setShowSearchResults(false);
                            setSelectedUserId(u.id);
                          }}
                          className="w-full text-left p-2 hover:bg-gray-50 rounded-lg"
                        >
                          <p className="font-medium text-sm text-gray-900">{u.name}</p>
                          <p className="text-xs text-gray-500">
                            {u.email} • {u.role}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.restaurants?.length > 0 && (
                    <div className="p-2 border-t border-gray-100">
                      <p className="px-2 py-1 text-[11px] font-bold text-gray-400">RESTAURANTS</p>
                      {globalSearchResults.restaurants.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onMouseDown={() => {
                            setShowSearchResults(false);
                            setRestaurantFilter('all');
                            setRestaurantSearch(r.name);
                            setActiveTab('restaurants');
                          }}
                          className="w-full text-left p-2 hover:bg-gray-50 rounded-lg"
                        >
                          <p className="font-medium text-sm text-gray-900">{r.name}</p>
                          <p className="text-xs text-gray-500">
                            {r.city} • {r.isApproved ? 'Approved' : 'Pending'}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.orders?.length > 0 && (
                    <div className="p-2 border-t border-gray-100">
                      <p className="px-2 py-1 text-[11px] font-bold text-gray-400">ORDERS</p>
                      {globalSearchResults.orders.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onMouseDown={() => {
                            setShowSearchResults(false);
                            setSelectedOrderId(o.id);
                          }}
                          className="w-full text-left p-2 hover:bg-gray-50 rounded-lg"
                        >
                          <p className="font-medium text-sm font-mono text-gray-900">
                            #{(o.orderNumber || o.id).slice(0, 12)}
                          </p>
                          <p className="text-xs text-gray-500">
                            {o.status} • ₺{o.total.toFixed(2)}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {!globalSearchResults.users?.length &&
                    !globalSearchResults.restaurants?.length &&
                    !globalSearchResults.orders?.length && (
                      <div className="p-4 text-center text-gray-500 text-sm">No results found</div>
                    )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="text-red-700 text-sm">{error}</p>
          <button
            type="button"
            onClick={() => fetchTabData(activeTab)}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-medium"
          >
            Retry
          </button>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            {/* OVERVIEW TAB */}
            {activeTab === 'stats' && stats && (
              <div className="space-y-6">
                {/* Action Queue Highlights */}
                <div className="grid sm:grid-cols-3 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setRestaurantFilter('pending');
                      setActiveTab('restaurants');
                    }}
                    className="bg-gradient-to-br from-red-500 to-orange-500 rounded-2xl p-5 text-white text-left hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-white/80 text-xs uppercase font-semibold">
                          Pending Restaurants
                        </p>
                        <p className="text-3xl font-bold mt-1">{stats.pendingApprovals}</p>
                      </div>
                      <Clock className="w-8 h-8 text-white/80" />
                    </div>
                  </button>

                  <Link
                    href="/admin/requests"
                    className="bg-white rounded-2xl p-5 border border-gray-200 hover:border-blue-300 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-500 text-xs uppercase font-semibold">
                          Change Requests
                        </p>
                        <p className="text-3xl font-bold text-gray-900 mt-1">
                          {stats.pendingModRequests ?? 0}
                        </p>
                      </div>
                      <FileDiff className="w-8 h-8 text-blue-500" />
                    </div>
                  </Link>

                  <Link
                    href="/admin/support"
                    className="bg-white rounded-2xl p-5 border border-gray-200 hover:border-purple-300 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-500 text-xs uppercase font-semibold">
                          Open Support Tickets
                        </p>
                        <p className="text-3xl font-bold text-gray-900 mt-1">
                          {stats.openTickets ?? 0}
                        </p>
                      </div>
                      <MessageSquare className="w-8 h-8 text-purple-500" />
                    </div>
                  </Link>
                </div>

                {/* Primary KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-500">Total Users</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.totalUsers}</p>
                    </div>
                    <div className="p-3 bg-blue-100 rounded-xl">
                      <Users className="w-5 h-5 text-blue-600" />
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-500">Restaurants in Scope</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.totalRestaurants}</p>
                    </div>
                    <div className="p-3 bg-orange-100 rounded-xl">
                      <Store className="w-5 h-5 text-orange-600" />
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-500">Total Orders</p>
                      <p className="text-2xl font-bold text-gray-900">{stats.totalOrders}</p>
                    </div>
                    <div className="p-3 bg-purple-100 rounded-xl">
                      <ShoppingBag className="w-5 h-5 text-purple-600" />
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-gray-500">Completed GMV</p>
                      <p className="text-2xl font-bold text-green-600">
                        ₺{stats.totalRevenue.toFixed(0)}
                      </p>
                    </div>
                    <div className="p-3 bg-green-100 rounded-xl">
                      <DollarSign className="w-5 h-5 text-green-600" />
                    </div>
                  </div>
                </div>

                {/* Nightly Rescue Impact Strip */}
                {stats.rescueSummary && (
                  <div className="bg-gradient-to-r from-emerald-600 to-green-600 rounded-2xl p-5 text-white grid sm:grid-cols-3 gap-4">
                    <div className="flex items-center gap-3">
                      <Leaf className="w-7 h-7 text-green-100 shrink-0" />
                      <div>
                        <p className="text-xs text-green-100">Rescue Orders Fulfilled</p>
                        <p className="text-2xl font-bold">
                          {stats.rescueSummary.totalRescueOrders}
                        </p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-green-100">Active Rescue Listings</p>
                      <p className="text-2xl font-bold">{stats.rescueSummary.activeListings}</p>
                    </div>
                    <div>
                      <p className="text-xs text-green-100">Est. CO₂ Emissions Prevented</p>
                      <p className="text-2xl font-bold">
                        {stats.rescueSummary.estimatedCo2SavedKg} kg
                      </p>
                    </div>
                  </div>
                )}

                {/* Platform Charts */}
                <div className="grid lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                    <h3 className="font-bold text-gray-900 mb-4">
                      14-Day Platform Revenue Trend (₺)
                    </h3>
                    <div className="h-64 w-full min-w-0">
                      <ResponsiveContainer width="100%" height={256} minWidth={0}>
                        <AreaChart data={stats.trend || []}>
                          <defs>
                            <linearGradient id="adminRev" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ef4444" stopOpacity={0.2} />
                              <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                          <XAxis
                            dataKey="date"
                            tick={{ fontSize: 11 }}
                            tickFormatter={(d: string) => d.slice(5)}
                          />
                          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `₺${v}`} />
                          <Tooltip
                            formatter={(val) => [`₺${Number(val ?? 0).toFixed(2)}`, 'Revenue']}
                          />
                          <Area
                            type="monotone"
                            dataKey="revenue"
                            stroke="#ef4444"
                            fill="url(#adminRev)"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="min-w-0 bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
                    <h3 className="font-bold text-gray-900 mb-4">Regional Breakdown (14d)</h3>
                    {(stats.regionalBreakdown || []).length === 0 ? (
                      <p className="text-sm text-gray-400 py-16 text-center">
                        No recent regional orders yet
                      </p>
                    ) : (
                      <div className="h-64 w-full min-w-0">
                        <ResponsiveContainer width="100%" height={256} minWidth={0}>
                          <BarChart data={stats.regionalBreakdown || []} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                            <XAxis type="number" tick={{ fontSize: 11 }} />
                            <YAxis
                              dataKey="city"
                              type="category"
                              width={80}
                              tick={{ fontSize: 11 }}
                            />
                            <Tooltip
                              formatter={(val) => [`₺${Number(val ?? 0).toFixed(0)}`, 'Revenue']}
                            />
                            <Bar dataKey="revenue" fill="#f97316" radius={[0, 6, 6, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </div>

                {stats.uncoveredRegions && stats.uncoveredRegions.length > 0 && (
                  <div className="p-4 bg-orange-50 border border-orange-200 rounded-2xl flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-bold text-orange-900">Unassigned Cities Detected</p>
                      <p className="text-xs text-orange-700 mt-0.5">
                        These cities have active restaurants without a dedicated regional admin:{' '}
                        {stats.uncoveredRegions.join(', ')}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* RESTAURANTS DIRECTORY & APPROVALS */}
            {activeTab === 'restaurants' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'pending', label: `Pending (${pendingRestaurantCount})` },
                        { id: 'active', label: 'Active & Approved' },
                        { id: 'suspended', label: 'Suspended / Rejected' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRestaurantFilter(f.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                          restaurantFilter === f.id
                            ? 'bg-gray-900 text-white'
                            : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      value={restaurantSearch}
                      onChange={(e) => setRestaurantSearch(e.target.value)}
                      placeholder="Filter restaurants or cities..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                {filteredRestaurants.length === 0 ? (
                  <div className="bg-white rounded-2xl p-12 text-center border border-gray-100 text-gray-500">
                    No restaurants match this filter.
                  </div>
                ) : (
                  <div className="grid gap-4">
                    {filteredRestaurants.map((r) => (
                      <div
                        key={r.id}
                        className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-gray-900 text-base">{r.name}</h3>
                            <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full text-xs">
                              {r.city}
                            </span>
                            {!r.isActive ? (
                              <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-semibold">
                                Suspended / Inactive
                              </span>
                            ) : !r.isApproved ? (
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-xs font-semibold">
                                Pending Approval
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
                                Approved &amp; Live
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500">
                            Owner: {r.owner.name} ({r.owner.email}) • {r._count.menuItems} menu
                            items • {r._count.orders ?? 0} orders
                          </p>
                          {r.description && (
                            <p className="text-sm text-gray-600 line-clamp-2">{r.description}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 shrink-0">
                          {!r.isApproved && r.isActive && (
                            <>
                              <button
                                type="button"
                                disabled={actionLoading === r.id}
                                onClick={() => handleAction('approve_restaurant', r.id)}
                                className="px-4 py-2 bg-green-600 text-white rounded-xl text-xs font-semibold hover:bg-green-700 inline-flex items-center gap-1.5"
                              >
                                <Check className="w-4 h-4" /> Approve
                              </button>
                              <button
                                type="button"
                                disabled={actionLoading === r.id}
                                onClick={() =>
                                  handleAction(
                                    'reject_restaurant',
                                    r.id,
                                    'Reason for rejecting this restaurant application:'
                                  )
                                }
                                className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1.5"
                              >
                                <X className="w-4 h-4" /> Reject
                              </button>
                            </>
                          )}
                          {r.isApproved && r.isActive && (
                            <button
                              type="button"
                              disabled={actionLoading === r.id}
                              onClick={() =>
                                handleAction(
                                  'suspend_restaurant',
                                  r.id,
                                  'Reason for suspending this restaurant:'
                                )
                              }
                              className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1.5"
                            >
                              <Ban className="w-3.5 h-3.5" /> Suspend
                            </button>
                          )}
                          {!r.isActive && (
                            <button
                              type="button"
                              disabled={actionLoading === r.id}
                              onClick={() => handleAction('reinstate_restaurant', r.id)}
                              className="px-4 py-2 bg-green-600 text-white rounded-xl text-xs font-semibold hover:bg-green-700 inline-flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" /> Reinstate
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* USERS DIRECTORY */}
            {activeTab === 'users' && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      value={userSearch}
                      onChange={(e) => {
                        setUserSearch(e.target.value);
                        setUserPage(1);
                      }}
                      placeholder="Search users by name, email, or phone..."
                      className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                  <select
                    value={userRoleFilter}
                    onChange={(e) => {
                      setUserRoleFilter(e.target.value);
                      setUserPage(1);
                    }}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  >
                    <option value="">All Roles</option>
                    <option value="CUSTOMER">Customers</option>
                    <option value="RESTAURANT_OWNER">Partners</option>
                    <option value="COURIER">Couriers</option>
                    <option value="ADMIN">Admins</option>
                  </select>
                  <select
                    value={userStatusFilter}
                    onChange={(e) => {
                      setUserStatusFilter(e.target.value);
                      setUserPage(1);
                    }}
                    className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="banned">Banned</option>
                  </select>
                  <span className="text-xs font-semibold text-gray-500">
                    {userTotal} total user{userTotal === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="px-5 py-3 text-left">User</th>
                          <th className="px-5 py-3 text-left">Role</th>
                          <th className="px-5 py-3 text-left">Status</th>
                          <th className="px-5 py-3 text-left">Orders</th>
                          <th className="px-5 py-3 text-left">Joined</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {users.map((u) => (
                          <tr key={u.id} className="hover:bg-gray-50">
                            <td className="px-5 py-3">
                              <p className="font-semibold text-gray-900">
                                {u.name}
                                {u.employeeNumber && (
                                  <span className="ml-1.5 px-1.5 py-0.5 bg-purple-50 text-purple-700 rounded font-mono text-[10px]">
                                    {u.employeeNumber}
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-gray-500">
                                {u.email}
                                {u.phone ? ` · ${u.phone}` : ''}
                              </p>
                            </td>
                            <td className="px-5 py-3">
                              {u.role === 'ADMIN' && !callerIsGlobalAdmin ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold">
                                  ADMIN (Protected)
                                </span>
                              ) : (
                                <select
                                  aria-label={`Change role for ${u.name}`}
                                  value={u.role}
                                  disabled={actionLoading === u.id}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as AdminUserRow['role'];
                                    if (confirm(`Change ${u.name}'s role to ${nextRole}?`)) {
                                      void handleUserQuickPatch(u.id, { role: nextRole });
                                    }
                                  }}
                                  className="px-2 py-1 border border-gray-200 rounded-lg text-xs font-semibold bg-white"
                                >
                                  <option value="CUSTOMER">CUSTOMER</option>
                                  <option value="RESTAURANT_OWNER">RESTAURANT_OWNER</option>
                                  <option value="COURIER">COURIER</option>
                                  {callerIsGlobalAdmin && <option value="ADMIN">ADMIN</option>}
                                </select>
                              )}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                                  u.isActive
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {u.isActive ? 'Active' : 'Banned'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-gray-600">{u._count.orders}</td>
                            <td className="px-5 py-3 text-xs text-gray-500">
                              {new Date(u.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedUserId(u.id)}
                                  className="px-2.5 py-1 text-xs font-medium bg-gray-100 hover:bg-gray-200 rounded-lg inline-flex items-center gap-1"
                                >
                                  <Eye className="w-3.5 h-3.5" /> Inspect
                                </button>
                                {(u.role !== 'ADMIN' || callerIsGlobalAdmin) && (
                                  <button
                                    type="button"
                                    disabled={actionLoading === u.id}
                                    onClick={() => {
                                      if (u.isActive) {
                                        const reason =
                                          prompt(`Reason for banning ${u.name}:`) || undefined;
                                        void handleUserQuickPatch(u.id, { isActive: false, reason });
                                      } else {
                                        void handleUserQuickPatch(u.id, { isActive: true });
                                      }
                                    }}
                                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${
                                      u.isActive
                                        ? 'bg-red-50 text-red-700 hover:bg-red-100'
                                        : 'bg-green-50 text-green-700 hover:bg-green-100'
                                    }`}
                                  >
                                    {u.isActive ? 'Ban' : 'Unban'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {userTotalPages > 1 && (
                    <div className="flex items-center justify-between px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs">
                      <button
                        type="button"
                        disabled={userPage <= 1}
                        onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border rounded-lg disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Previous
                      </button>
                      <span className="text-gray-600">
                        Page {userPage} of {userTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={userPage >= userTotalPages}
                        onClick={() => setUserPage((p) => Math.min(userTotalPages, p + 1))}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border rounded-lg disabled:opacity-40"
                      >
                        Next <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ORDERS & REFUNDS TAB */}
            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-gray-900">
                    Platform Orders ({orders.length})
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order #, customer, store..."
                      className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="px-5 py-3 text-left">Order #</th>
                          <th className="px-5 py-3 text-left">Customer</th>
                          <th className="px-5 py-3 text-left">Restaurant</th>
                          <th className="px-5 py-3 text-left">Total</th>
                          <th className="px-5 py-3 text-left">Status</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {orders
                          .filter(
                            (o) =>
                              o.orderNumber.toLowerCase().includes(orderSearch.toLowerCase()) ||
                              o.customer.name.toLowerCase().includes(orderSearch.toLowerCase()) ||
                              o.restaurant.name.toLowerCase().includes(orderSearch.toLowerCase())
                          )
                          .map((order) => (
                            <tr key={order.id} className="hover:bg-gray-50">
                              <td className="px-5 py-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrderId(order.id)}
                                  className="font-mono font-semibold text-blue-600 hover:underline"
                                >
                                  #{order.orderNumber.slice(0, 12)}
                                </button>
                                {order.isRescueOrder && (
                                  <span className="ml-2 px-1.5 py-0.5 bg-green-100 text-green-700 text-[10px] font-bold rounded-full">
                                    RESCUE
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-3">
                                <button
                                  type="button"
                                  onClick={() => setSelectedUserId(order.customer.id)}
                                  className="text-left hover:underline"
                                >
                                  <p className="font-medium text-gray-900">{order.customer.name}</p>
                                  <p className="text-xs text-gray-500">{order.customer.email}</p>
                                </button>
                              </td>
                              <td className="px-5 py-3 text-gray-700">{order.restaurant.name}</td>
                              <td className="px-5 py-3 font-semibold">₺{order.total.toFixed(2)}</td>
                              <td className="px-5 py-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(order.status)}`}
                                >
                                  {order.status.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="px-5 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedOrderId(order.id)}
                                    className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-medium"
                                  >
                                    Details
                                  </button>
                                  {!['CANCELLED', 'DELIVERED', 'REFUNDED'].includes(order.status) && (
                                    <button
                                      type="button"
                                      disabled={actionLoading === order.id}
                                      onClick={() =>
                                        handleAction(
                                          'cancel_order',
                                          order.id,
                                          'Cancellation reason:'
                                        )
                                      }
                                      className="px-2.5 py-1 bg-red-50 text-red-600 rounded-lg text-xs font-semibold hover:bg-red-100"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                  {order.status !== 'REFUNDED' &&
                                    (order.status === 'CANCELLED' ||
                                      order.status === 'DELIVERED') && (
                                      <button
                                        type="button"
                                        disabled={actionLoading === order.id}
                                        onClick={() =>
                                          handleAction(
                                            'refund_order',
                                            order.id,
                                            'Refund reason (processes real Stripe refund for card payments):'
                                          )
                                        }
                                        className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold hover:bg-amber-100"
                                      >
                                        Refund
                                      </button>
                                    )}
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}

      {selectedUserId && (
        <UserDetailsModal
          userId={selectedUserId}
          isOpen={Boolean(selectedUserId)}
          onClose={() => setSelectedUserId(null)}
          onUpdated={() => {
            if (activeTab === 'users') void fetchTabData('users');
          }}
        />
      )}

      {selectedOrderId && (
        <OrderDetailModal
          orderId={selectedOrderId}
          isOpen={Boolean(selectedOrderId)}
          onClose={() => setSelectedOrderId(null)}
        />
      )}
    </div>
  );
}
