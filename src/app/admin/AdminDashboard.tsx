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
  ShieldAlert,
  CheckCircle2,
  Activity,
  Send,
  UserX,
  ChevronDown,
  ChevronUp,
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

interface GovernanceHealthData {
  adminTier: 'GLOBAL' | 'REGION';
  summary: {
    uncoveredCityCount: number;
    nullRegionTicketCount: number;
    orphanedModRequestCount: number;
    orphanedTicketCount: number;
    brokenHierarchyCount: number;
    totalIssues: number;
  };
  uncoveredCities: Array<{
    city: string;
    pendingRestaurants: number;
    pendingCourierApps: number;
    openTickets: number;
    activeOrders: number;
    totalRestaurants: number;
  }>;
  nullRegionTickets: Array<{
    id: string;
    subject: string;
    status: string;
    priority: string;
    createdAt: string;
    user: { id: string; name: string; email: string; role: string };
  }>;
  orphanedModRequests: Array<{
    id: string;
    type: string;
    status: string;
    targetCity: string;
    restaurantName: string;
    assignedAdminId: string;
    assignedAdminName: string;
    createdAt: string;
  }>;
  orphanedTickets: Array<{
    id: string;
    channel: 'CUSTOMER_SUPPORT' | 'ADMIN_INTERNAL';
    subject: string;
    status: string;
    priority: string;
    region: string | null;
    assignedAdminId: string | null;
    assignedAdminName: string | null;
    reason: string;
  }>;
  brokenRegionalAdmins: Array<{
    id: string;
    name: string;
    email: string;
    adminTier: string;
    adminScopeRegion: string | null;
    issue: string;
  }>;
  citySlaHealth: Array<{
    city: string;
    stuckOrdersOver45m: number;
    unassignedDeliveries: number;
    overdueTicketsOver2h: number;
    pendingRestaurantApprovals: number;
    pendingCourierApps: number;
    onlineCouriers: number;
    isCovered: boolean;
    assignedAdminsCount: number;
  }>;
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
  const [health, setHealth] = useState<GovernanceHealthData | null>(null);
  const [isSlaMonitorOpen, setIsSlaMonitorOpen] = useState(false);
  const [isRadarOpen, setIsRadarOpen] = useState(true);
  const [triageInputs, setTriageInputs] = useState<Record<string, string>>({});
  const [radarBusyId, setRadarBusyId] = useState<string | null>(null);
  const [radarFeedback, setRadarFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const fetchGovernanceHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/governance-health', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setHealth(data);
      }
    } catch {
      // Non-blocking radar fetch
    }
  }, []);

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin?tab=stats&scope=${scopeMode}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load dashboard overview');
      setStats(data.stats);
      if (data.stats?.adminTier === 'GLOBAL' || data.stats?.adminTier === 'REGION') {
        void fetchGovernanceHealth();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard overview');
    } finally {
      setIsLoading(false);
    }
  }, [scopeMode, fetchGovernanceHealth]);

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
        if (data.stats?.adminTier === 'GLOBAL' || data.stats?.adminTier === 'REGION') {
          const hRes = await fetch('/api/admin/governance-health', { cache: 'no-store' });
          if (hRes.ok && !cancelled) {
            setHealth(await hRes.json());
          }
        }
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

  const handleTriageTicket = async (ticketId: string) => {
    const city = (triageInputs[ticketId] || '').trim();
    if (!city) {
      setRadarFeedback({ type: 'error', text: 'Enter a target city before routing the ticket.' });
      return;
    }
    setRadarBusyId(ticketId);
    setRadarFeedback(null);
    try {
      const res = await fetch(`/api/admin/support/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'triage_region', region: city }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to route ticket');
      setRadarFeedback({
        type: 'success',
        text: `Ticket routed to ${city} and local area admins notified.`,
      });
      await fetchGovernanceHealth();
    } catch (err) {
      setRadarFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to route ticket',
      });
    } finally {
      setRadarBusyId(null);
    }
  };

  const handleUnclaimModRequest = async (reqId: string) => {
    setRadarBusyId(reqId);
    setRadarFeedback(null);
    try {
      const res = await fetch(`/api/admin/modification-requests/${encodeURIComponent(reqId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UNCLAIM' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to unclaim request');
      setRadarFeedback({
        type: 'success',
        text: 'Orphaned modification request unclaimed back to the open city queue.',
      });
      await fetchGovernanceHealth();
    } catch (err) {
      setRadarFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to unclaim request',
      });
    } finally {
      setRadarBusyId(null);
    }
  };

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

          {/* Super Admin Live Governance Health Radar */}
          {isGlobal && health && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3 bg-gray-50">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl ${
                      health.summary.totalIssues > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {health.summary.totalIssues > 0 ? (
                      <ShieldAlert className="w-5 h-5" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 text-sm">
                      Global Governance Health Radar
                    </h3>
                    <p className="text-xs text-gray-500">
                      {health.summary.totalIssues === 0
                        ? 'All active cities are covered and zero orphaned or unrouted queues exist.'
                        : `${health.summary.totalIssues} governance gap${health.summary.totalIssues === 1 ? '' : 's'} require triage or admin assignment.`}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                    Uncovered Cities: {health.summary.uncoveredCityCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-purple-50 text-purple-800 border border-purple-200 whitespace-nowrap">
                    Unrouted Tickets: {health.summary.nullRegionTicketCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
                    Orphaned Work: {health.summary.orphanedModRequestCount + health.summary.orphanedTicketCount}
                  </span>
                  {health.summary.totalIssues > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsRadarOpen((v) => !v)}
                      aria-expanded={isRadarOpen}
                      className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-100"
                    >
                      {isRadarOpen ? (
                        <>
                          Fold <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Expand <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {radarFeedback && (
                <div
                  className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-medium ${
                    radarFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {radarFeedback.text}
                </div>
              )}

              {health.summary.totalIssues > 0 && isRadarOpen && (
                <div className="p-4 space-y-4">
                  {/* Uncovered Cities */}
                  {health.uncoveredCities.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase text-gray-500 mb-2">
                        Uncovered Cities With Live / Pending Activity
                      </p>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {health.uncoveredCities.map((c) => (
                          <div
                            key={c.city}
                            className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-gray-900 truncate">{c.city}</p>
                              <p className="text-[11px] text-gray-600">
                                {c.pendingRestaurants} stores · {c.pendingCourierApps} couriers ·{' '}
                                {c.openTickets} tickets · {c.activeOrders} orders
                              </p>
                            </div>
                            <Link
                              href="/admin/users/admins"
                              className="px-2.5 py-1.5 bg-purple-600 text-white rounded-lg text-[11px] font-bold hover:bg-purple-700 shrink-0"
                            >
                              Assign Admin
                            </Link>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Null-Region Unrouted Tickets */}
                  {health.nullRegionTickets.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase text-gray-500 mb-2">
                        Unrouted Tickets (No City Attached — Triage Override)
                      </p>
                      <div className="space-y-2">
                        {health.nullRegionTickets.slice(0, 6).map((t) => (
                          <div
                            key={t.id}
                            className="p-3 rounded-xl border border-purple-200 bg-purple-50/40 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-xs text-gray-900 truncate">
                                {t.subject}
                              </p>
                              <p className="text-[11px] text-gray-500">
                                {t.user.name} ({t.user.role}) · {t.user.email}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={triageInputs[t.id] || ''}
                                onChange={(e) =>
                                  setTriageInputs((prev) => ({ ...prev, [t.id]: e.target.value }))
                                }
                                placeholder="Target city (e.g. Karabük)"
                                className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white w-44"
                              />
                              <button
                                type="button"
                                disabled={radarBusyId === t.id}
                                onClick={() => void handleTriageTicket(t.id)}
                                className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 disabled:opacity-50 inline-flex items-center gap-1"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Route
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Orphaned Mod Requests */}
                  {health.orphanedModRequests.length > 0 && (
                    <div>
                      <p className="text-xs font-bold uppercase text-gray-500 mb-2">
                        Orphaned Modification Requests (Claimed by Inactive Admin)
                      </p>
                      <div className="space-y-2">
                        {health.orphanedModRequests.slice(0, 6).map((mr) => (
                          <div
                            key={mr.id}
                            className="p-3 rounded-xl border border-red-200 bg-red-50/40 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <p className="font-semibold text-xs text-gray-900">
                                {mr.restaurantName} ({mr.targetCity}) · {mr.type.replace(/_/g, ' ')}
                              </p>
                              <p className="text-[11px] text-gray-500">
                                Previously claimed by {mr.assignedAdminName}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={radarBusyId === mr.id}
                              onClick={() => void handleUnclaimModRequest(mr.id)}
                              className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                            >
                              Unclaim to Open Queue
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Orphaned Tickets & Broken Hierarchy */}
                  {(health.orphanedTickets.length > 0 || health.brokenRegionalAdmins.length > 0) && (
                    <div className="grid md:grid-cols-2 gap-3">
                      {health.orphanedTickets.length > 0 && (
                        <div className="p-3 rounded-xl border border-orange-200 bg-orange-50/50 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
                              <UserX className="w-4 h-4" />
                              Orphaned Tickets ({health.orphanedTickets.length})
                            </p>
                            <Link
                              href="/admin/support"
                              className="text-xs font-semibold text-orange-700 underline"
                            >
                              Open Support
                            </Link>
                          </div>
                          {health.orphanedTickets.slice(0, 4).map((ot) => (
                            <p key={ot.id} className="text-[11px] text-orange-900 truncate">
                              • [{ot.channel === 'ADMIN_INTERNAL' ? 'Internal' : ot.region || 'No City'}]{' '}
                              {ot.subject} ({ot.reason})
                            </p>
                          ))}
                        </div>
                      )}
                      {health.brokenRegionalAdmins.length > 0 && (
                        <div className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <p className="text-xs font-bold text-indigo-900">
                              Hierarchy Anomalies ({health.brokenRegionalAdmins.length})
                            </p>
                            <Link
                              href="/admin/users/admins"
                              className="text-xs font-semibold text-indigo-700 underline"
                            >
                              Fix in Admins
                            </Link>
                          </div>
                          {health.brokenRegionalAdmins.slice(0, 4).map((ba) => (
                            <p key={ba.id} className="text-[11px] text-indigo-900 truncate">
                              • {ba.name}: {ba.issue}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Regional Admin City-by-City Operational SLA Health Table (Foldable) */}
          {isRegion && health && health.citySlaHealth.length > 0 && (() => {
            const totalStuck = health.citySlaHealth.reduce((sum, r) => sum + r.stuckOrdersOver45m, 0);
            const totalOverdue = health.citySlaHealth.reduce((sum, r) => sum + r.overdueTicketsOver2h, 0);
            const totalPendingStores = health.citySlaHealth.reduce((sum, r) => sum + r.pendingRestaurantApprovals, 0);
            return (
              <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-gray-50">
                  <button
                    type="button"
                    onClick={() => setIsSlaMonitorOpen((v) => !v)}
                    aria-expanded={isSlaMonitorOpen}
                    className="flex items-center gap-2.5 text-left group flex-1 min-w-[220px]"
                  >
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                      <Activity className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-gray-900 group-hover:text-indigo-600 transition-colors">
                        City-by-City Operational Health &amp; SLA Monitor
                      </h3>
                      <p className="text-xs text-gray-500">
                        {health.citySlaHealth.length} monitored cit
                        {health.citySlaHealth.length === 1 ? 'y' : 'ies'} · Click to{' '}
                        {isSlaMonitorOpen ? 'collapse' : 'expand'} city breakdown
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-1 bg-white border border-gray-200 rounded-full text-[11px] font-semibold text-gray-700 whitespace-nowrap">
                      {health.citySlaHealth.length} Cities
                    </span>
                    {totalStuck > 0 && (
                      <span className="px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 rounded-full text-[11px] font-bold whitespace-nowrap">
                        {totalStuck} Stuck (&gt;45m)
                      </span>
                    )}
                    {totalOverdue > 0 && (
                      <span className="px-2.5 py-1 bg-purple-50 text-purple-800 border border-purple-200 rounded-full text-[11px] font-bold whitespace-nowrap">
                        {totalOverdue} Overdue Tickets
                      </span>
                    )}
                    {totalPendingStores > 0 && (
                      <span className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[11px] font-bold whitespace-nowrap">
                        {totalPendingStores} Pending Stores
                      </span>
                    )}
                    {health.uncoveredCities.length > 0 && (
                      <Link
                        href="/admin/users/admins"
                        className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-[11px] font-bold hover:bg-amber-200 whitespace-nowrap"
                      >
                        {health.uncoveredCities.length} Uncovered — Assign Admin
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsSlaMonitorOpen((v) => !v)}
                      aria-expanded={isSlaMonitorOpen}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                    >
                      {isSlaMonitorOpen ? (
                        <>
                          Fold <ChevronUp className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          Expand <ChevronDown className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isSlaMonitorOpen && (
                  <div className="overflow-x-auto border-t border-gray-100">
                    <table className="w-full text-xs">
                      <thead className="bg-gray-50 text-gray-500 uppercase text-[11px] border-b border-gray-100">
                        <tr>
                          <th className="px-4 py-2.5 text-left">City</th>
                          <th className="px-3 py-2.5 text-center">Stuck Orders (&gt;45m)</th>
                          <th className="px-3 py-2.5 text-center">Unassigned</th>
                          <th className="px-3 py-2.5 text-center">Overdue Tickets (&gt;2h)</th>
                          <th className="px-3 py-2.5 text-center">Pending Stores</th>
                          <th className="px-3 py-2.5 text-center">Courier Apps</th>
                          <th className="px-3 py-2.5 text-center">Online Couriers</th>
                          <th className="px-4 py-2.5 text-right">Coverage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {health.citySlaHealth.slice(0, 15).map((row) => (
                          <tr key={row.city} className="hover:bg-gray-50/70">
                            <td className="px-4 py-2.5 font-bold text-gray-900 whitespace-nowrap">
                              {row.city}
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  row.stuckOrdersOver45m > 0
                                    ? 'bg-red-100 text-red-700'
                                    : 'text-gray-400'
                                }`}
                              >
                                {row.stuckOrdersOver45m}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  row.unassignedDeliveries > 0
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'text-gray-400'
                                }`}
                              >
                                {row.unassignedDeliveries}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full font-bold ${
                                  row.overdueTicketsOver2h > 0
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'text-gray-400'
                                }`}
                              >
                                {row.overdueTicketsOver2h}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-center font-medium text-gray-700">
                              {row.pendingRestaurantApprovals}
                            </td>
                            <td className="px-3 py-2.5 text-center font-medium text-gray-700">
                              {row.pendingCourierApps}
                            </td>
                            <td className="px-3 py-2.5 text-center font-semibold text-emerald-700">
                              {row.onlineCouriers}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap">
                              {row.isCovered ? (
                                <span className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold whitespace-nowrap">
                                  {row.assignedAdminsCount} Admin
                                  {row.assignedAdminsCount === 1 ? '' : 's'}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-full text-[10px] font-bold whitespace-nowrap">
                                  Uncovered
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })()}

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
