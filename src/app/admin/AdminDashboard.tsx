// Admin Command Center Executive Overview - Role-Aware Governance, KPIs, Charts & Dedicated Directory Links
'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Store,
  ShoppingBag,
  Users,
  Loader2,
  AlertCircle,
  Clock,
  DollarSign,
  Search,
  Leaf,
  FileDiff,
  MessageSquare,
  Crown,
  Globe,
  MapPin,
  UserCog,
  Bike,
  ScrollText,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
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
import { formatMoney, getCurrencySymbol } from '@/lib/currency';

interface Stats {
  totalUsers: number;
  totalRestaurants: number;
  pendingApprovals: number;
  totalOrders: number;
  totalRevenue: number;
  primaryCurrency?: string;
  adminJurisdiction: string[];
  effectiveCities?: string[];
  adminTier?: 'GLOBAL' | 'REGION' | 'CITY';
  adminScopeRegion?: string | null;
  isReadOnlyOversight?: boolean;
  openTickets?: number;
  pendingInternalInbox?: number;
  pendingModRequests?: number;
  adminSummary?: {
    totalAdmins: number;
    superAdminCount: number;
    regionAdminCount: number;
    cityAdminCount: number;
  };
  rescueSummary?: {
    totalRescueOrders: number;
    activeListings: number;
    estimatedCo2SavedKg: number;
  };
  trend?: Array<{ date: string; revenue: number; orders: number }>;
  regionalBreakdown?: Array<{ city: string; orders: number; revenue: number }>;
}

interface GlobalSearchResults {
  users: Array<{ id: string; name: string; email: string; role: string }>;
  restaurants: Array<{ id: string; name: string; city: string; isApproved: boolean }>;
  orders: Array<{ id: string; orderNumber: string; status: string; total: number; currency?: string }>;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');

  // Scoped quick search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GlobalSearchResults>({
    users: [],
    restaurants: [],
    orders: [],
  });
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin?tab=stats&scope=${scopeMode}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load dashboard overview');
      setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview');
    } finally {
      setIsLoading(false);
    }
  }, [scopeMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin?tab=stats&scope=${scopeMode}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load dashboard overview');
        setStats(data.stats);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard overview');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scopeMode]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(data.results || { users: [], restaurants: [], orders: [] });
          setShowSearchResults(true);
        }
      } catch {
        // Non-blocking search
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isGlobal = Boolean(stats?.isReadOnlyOversight || stats?.adminTier === 'GLOBAL');
  const isRegion = stats?.adminTier === 'REGION';
  const directCities = stats?.adminJurisdiction || [];

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-6">
      {/* Header Row + Global Search + Regional Scope Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">
            {isGlobal
              ? 'Global Governance Overview'
              : isRegion
                ? `${stats?.adminScopeRegion || 'Regional'} Operations Overview`
                : 'City Operations Overview'}
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {isGlobal
              ? 'Oversee all admins, monitor platform-wide directories (read-only), and handle direct admin escalations.'
              : isRegion
                ? 'Manage your direct cities and supervise every city and admin across your region.'
                : `Independent local command center for ${directCities.join(', ') || 'your city area'}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRegion && directCities.length > 0 && (
            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setScopeMode('region')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'region'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> All Region Cities
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('direct')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                  scopeMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" /> My Direct Cities ({directCities.length})
              </button>
            </div>
          )}

          {/* Scoped Search Box */}
          <div className="relative w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (val.trim().length < 2) {
                  setSearchResults({ users: [], restaurants: [], orders: [] });
                  setShowSearchResults(false);
                }
              }}
              onFocus={() => searchQuery.trim().length >= 2 && setShowSearchResults(true)}
              onBlur={() => setTimeout(() => setShowSearchResults(false), 180)}
              placeholder={
                isGlobal ? 'Search platform users, stores, orders...' : 'Search in your area...'
              }
              className="w-full pl-9 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-purple-500 outline-none"
            />
            {isSearching && (
              <Loader2 className="w-4 h-4 animate-spin text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
            )}

            {showSearchResults &&
              (searchResults.users.length > 0 ||
                searchResults.restaurants.length > 0 ||
                searchResults.orders.length > 0) && (
                <div className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-white rounded-2xl shadow-xl border border-gray-200 z-50 overflow-hidden">
                  <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">
                    {searchResults.users.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-bold uppercase text-gray-400">
                          Users
                        </p>
                        {searchResults.users.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onMouseDown={() => setSelectedUserId(u.id)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 flex items-center justify-between text-xs"
                          >
                            <div>
                              <p className="font-semibold text-gray-900">{u.name}</p>
                              <p className="text-gray-500">{u.email}</p>
                            </div>
                            <span className="px-2 py-0.5 bg-gray-100 rounded-full text-[10px] font-semibold">
                              {u.role}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.restaurants.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-bold uppercase text-gray-400">
                          Restaurants
                        </p>
                        {searchResults.restaurants.map((r) => (
                          <Link
                            key={r.id}
                            href="/admin/restaurants"
                            className="block px-2.5 py-1.5 rounded-lg hover:bg-gray-50 text-xs"
                          >
                            <p className="font-semibold text-gray-900">{r.name}</p>
                            <p className="text-gray-500">{r.city}</p>
                          </Link>
                        ))}
                      </div>
                    )}
                    {searchResults.orders.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[11px] font-bold uppercase text-gray-400">
                          Orders
                        </p>
                        {searchResults.orders.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            onMouseDown={() => setSelectedOrderId(o.id)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 flex items-center justify-between text-xs"
                          >
                            <span className="font-mono font-semibold text-gray-900">
                              {o.orderNumber}
                            </span>
                            <span className="font-semibold text-emerald-700">
                              {formatMoney(o.total, o.currency || stats?.primaryCurrency || 'TRY')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
          </div>

          <button
            type="button"
            onClick={() => void fetchStats()}
            className="p-2 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50"
            aria-label="Refresh overview"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {isLoading || !stats ? (
        <div className="flex items-center justify-center py-20 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
      ) : (
        <>
          {/* Super Admin Dedicated Governance Pyramid Banner */}
          {isGlobal && stats.adminSummary && (
            <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-purple-800 rounded-2xl p-6 text-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-white/15 rounded-full text-xs font-semibold mb-2">
                    <Crown className="w-3.5 h-3.5" />
                    Global Governance · Not Assigned to Any Specific City
                  </div>
                  <h3 className="text-xl font-bold">Admin Pyramid &amp; Support Control</h3>
                  <p className="text-xs text-purple-100 mt-1 max-w-2xl">
                    Create and organize Super Admins, Regional Admins, and City Admins (up to 3
                    cities), respond to direct admin support tickets addressed to you, and audit
                    every platform directory in dedicated read-only views.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/admin/users/admins"
                    className="px-4 py-2.5 bg-white text-purple-800 rounded-xl text-xs font-bold hover:bg-purple-50 inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <UserCog className="w-4 h-4" /> Manage Admin Staff
                  </Link>
                  <Link
                    href="/admin/support"
                    className="px-4 py-2.5 bg-purple-950/60 border border-white/20 text-white rounded-xl text-xs font-bold hover:bg-purple-950/80 inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-4 h-4" /> Admin Support ({stats.pendingInternalInbox ?? 0})
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
                <div className="bg-white/10 rounded-xl p-3.5 border border-white/15">
                  <p className="text-[11px] text-purple-200 uppercase font-semibold">Super Admins</p>
                  <p className="text-2xl font-bold mt-0.5">{stats.adminSummary.superAdminCount}</p>
                </div>
                <div className="bg-white/10 rounded-xl p-3.5 border border-white/15">
                  <p className="text-[11px] text-purple-200 uppercase font-semibold">
                    Regional Admins
                  </p>
                  <p className="text-2xl font-bold mt-0.5">{stats.adminSummary.regionAdminCount}</p>
                </div>
                <div className="bg-white/10 rounded-xl p-3.5 border border-white/15">
                  <p className="text-[11px] text-purple-200 uppercase font-semibold">City Admins</p>
                  <p className="text-2xl font-bold mt-0.5">{stats.adminSummary.cityAdminCount}</p>
                </div>
                <div className="bg-white/10 rounded-xl p-3.5 border border-white/15">
                  <p className="text-[11px] text-purple-200 uppercase font-semibold">
                    Open Requests to Me
                  </p>
                  <p className="text-2xl font-bold mt-0.5">{stats.pendingInternalInbox ?? 0}</p>
                </div>
              </div>
            </div>
          )}

          {/* Core Platform / Area KPI Cards (Click through to dedicated pages) */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              href="/admin/users"
              className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-blue-300 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
                  <Users className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-blue-600 transition-colors" />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-3">
                {stats.totalUsers.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {isGlobal ? 'All Platform Users (View Only)' : 'Area Users'}
              </p>
            </Link>

            <Link
              href="/admin/restaurants"
              className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-orange-300 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="p-2.5 bg-orange-50 text-orange-600 rounded-xl">
                  <Store className="w-5 h-5" />
                </span>
                {stats.pendingApprovals > 0 ? (
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full text-[11px] font-bold">
                    {stats.pendingApprovals} pending
                  </span>
                ) : (
                  <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-orange-600" />
                )}
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-3">
                {stats.totalRestaurants.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {isGlobal ? 'All Restaurants (View Only)' : 'Area Restaurants'}
              </p>
            </Link>

            <Link
              href="/admin/orders"
              className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 hover:border-emerald-300 transition-all group"
            >
              <div className="flex items-center justify-between">
                <span className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                  <ShoppingBag className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-emerald-600" />
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-3">
                {stats.totalOrders.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {isGlobal ? 'All Platform Orders (View Only)' : 'Area Orders'}
              </p>
            </Link>

            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className="flex items-center justify-between">
                <span className="p-2.5 bg-green-50 text-green-600 rounded-xl">
                  <DollarSign className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                  Settled
                </span>
              </div>
              <p className="text-2xl font-bold text-gray-900 mt-3">
                {formatMoney(stats.totalRevenue, stats.primaryCurrency || 'TRY')}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">Completed Order GMV</p>
            </div>
          </div>

          {/* Dedicated Sections Quick Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              href="/admin/couriers"
              className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-blue-300 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-sky-50 text-sky-600 rounded-xl">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-gray-900">Couriers Fleet</p>
                  <p className="text-xs text-gray-500">Live carriers, history &amp; logs</p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </Link>

            <Link
              href="/admin/support"
              className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-purple-300 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-gray-900">
                    {isGlobal ? 'Admin Support & Oversight' : 'Support Desk'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {isGlobal
                      ? `${stats.pendingInternalInbox ?? 0} direct admin tickets`
                      : `${stats.openTickets ?? 0} open customer tickets`}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </Link>

            {!isGlobal ? (
              <Link
                href="/admin/requests"
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-amber-300 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
                    <FileDiff className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-gray-900">Change Requests</p>
                    <p className="text-xs text-gray-500">
                      {stats.pendingModRequests ?? 0} awaiting review
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </Link>
            ) : (
              <Link
                href="/admin/users/admins"
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-purple-300 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
                    <UserCog className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-sm text-gray-900">Admin Staff</p>
                    <p className="text-xs text-gray-500">
                      {stats.adminSummary?.totalAdmins ?? 0} active admins
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </Link>
            )}

            <Link
              href="/admin/logs"
              className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 hover:border-gray-300 flex items-center justify-between"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-gray-100 text-gray-700 rounded-xl">
                  <ScrollText className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-gray-900">Audit Logs</p>
                  <p className="text-xs text-gray-500">
                    {isGlobal
                      ? 'All admins (pyramid)'
                      : isRegion
                        ? 'Own + City Admins'
                        : 'My activity only'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </Link>
          </div>

          {/* Nightly Food Rescue Impact */}
          {stats.rescueSummary && (
            <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-600 text-white rounded-xl">
                  <Leaf className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-sm font-bold text-emerald-950">Nightly Food Rescue Impact</p>
                  <p className="text-xs text-emerald-800">
                    {stats.rescueSummary.totalRescueOrders} surplus meals rescued ·{' '}
                    {stats.rescueSummary.activeListings} live listings
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-emerald-700">
                  {stats.rescueSummary.estimatedCo2SavedKg} kg
                </p>
                <p className="text-xs text-emerald-700 font-medium">Estimated CO₂ Prevented</p>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-2xl p-5 shadow-sm border border-gray-100 min-w-0">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-bold text-gray-900">14-Day Revenue Trend</h3>
                  <p className="text-xs text-gray-500">
                    Daily order revenue ({getCurrencySymbol(stats.primaryCurrency || 'TRY')}) within scope
                  </p>
                </div>
                <Clock className="w-4 h-4 text-gray-400" />
              </div>
              <div className="w-full min-w-0">
                <ResponsiveContainer width="100%" height={260} minWidth={0}>
                  <AreaChart data={stats.trend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke={isGlobal ? '#7c3aed' : '#ef4444'}
                      fill={isGlobal ? '#ede9fe' : '#fee2e2'}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 min-w-0">
              <h3 className="font-bold text-gray-900 mb-1">Top Cities (14d)</h3>
              <p className="text-xs text-gray-500 mb-4">Order volume by city</p>
              <div className="w-full min-w-0">
                <ResponsiveContainer width="100%" height={260} minWidth={0}>
                  <BarChart data={stats.regionalBreakdown || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="city" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar
                      dataKey="orders"
                      fill={isGlobal ? '#6366f1' : '#f97316'}
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}

      {selectedUserId && (
        <UserDetailsModal
          userId={selectedUserId}
          isOpen={Boolean(selectedUserId)}
          onClose={() => setSelectedUserId(null)}
          readOnly={isGlobal}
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
