// Unified Scoped Admin Search Panel — Connected-Entity Investigation across Orders, Customers, Restaurants, Couriers, Tickets & Admins
'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Search,
  ShoppingBag,
  Users,
  Store,
  Bike,
  MessageSquare,
  UserCog,
  Loader2,
  AlertCircle,
  Crown,
  Globe,
  MapPin,
  XCircle,
  Eye,
  ScrollText,
  History,
  Link2,
  Ban,
  CheckCircle2,
  Clock,
  Star,
} from 'lucide-react';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';
import { formatMoney } from '@/lib/currency';

interface SearchOrderResult {
  type: 'order';
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  deliveryType: string;
  disputeStatus: string | null;
  total: number;
  refundedAmount: number;
  currency: string;
  isRescueOrder: boolean;
  cancellationReason: string | null;
  cancelledAt: string | null;
  cancelledBy: { id: string; name: string; email: string; role: string } | null;
  createdAt: string;
  customer: { id: string; name: string; email: string; phone: string | null } | null;
  restaurant: { id: string; name: string; slug: string; city: string } | null;
  courier: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    vehicleType: string;
    licensePlate: string | null;
    city: string | null;
  } | null;
  items: Array<{ id: string; name: string; quantity: number; totalPrice: number }>;
}

interface SearchUserResult {
  type: 'user';
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isBanned: boolean;
  banReason: string | null;
  city: string | null;
  orderCount: number;
  createdAt: string;
  linkedFromOrders: string[];
}

interface SearchRestaurantResult {
  type: 'restaurant';
  id: string;
  name: string;
  slug: string;
  city: string;
  phone: string | null;
  isActive: boolean;
  isApproved: boolean;
  rating: number;
  owner: { id: string; name: string; email: string } | null;
  orderCount: number;
  menuItemCount: number;
  linkedFromOrders: string[];
}

interface SearchCourierResult {
  type: 'courier';
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  city: string | null;
  vehicleType: string;
  licensePlate: string | null;
  isAvailable: boolean;
  totalDeliveries: number;
  rating: number;
  isSuspended: boolean;
  linkedFromOrders: string[];
}

interface SearchTicketResult {
  type: 'ticket';
  id: string;
  subject: string;
  status: string;
  priority: string;
  channel: string;
  region: string | null;
  orderId: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string; role: string };
}

interface SearchAdminResult {
  type: 'admin';
  id: string;
  name: string;
  email: string;
  phone: string | null;
  employeeNumber: string | null;
  jobTitle: string | null;
  tier: 'GLOBAL' | 'REGION' | 'CITY';
  adminScopeRegion: string | null;
  adminJurisdiction: string[];
  isActive: boolean;
}

interface SearchResponse {
  query: string;
  scope: {
    tier: 'GLOBAL' | 'REGION' | 'CITY';
    isGlobal: boolean;
    region: string | null;
    cities: string[];
  };
  results: {
    orders: SearchOrderResult[];
    users: SearchUserResult[];
    restaurants: SearchRestaurantResult[];
    couriers: SearchCourierResult[];
    tickets: SearchTicketResult[];
    admins: SearchAdminResult[];
  };
  counts: {
    orders: number;
    users: number;
    restaurants: number;
    couriers: number;
    tickets: number;
    admins: number;
  };
  total: number;
}

function formatRole(role: string): string {
  const r = role.toUpperCase();
  if (r === 'RESTAURANT_OWNER') return 'Restaurant Owner';
  if (r === 'ADMIN') return 'Administrator';
  if (r === 'COURIER') return 'Courier';
  if (r === 'CUSTOMER') return 'Customer';
  return role;
}

function getOrderStatusClass(status: string): string {
  switch (status) {
    case 'CANCELLED':
      return 'bg-red-100 text-red-800 border-red-200';
    case 'REFUNDED':
      return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'PENDING':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    default:
      return 'bg-blue-100 text-blue-800 border-blue-200';
  }
}

function AdminSearchContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQuery = searchParams.get('q') || '';

  const [syncedQuery, setSyncedQuery] = useState(initialQuery);
  const [inputQuery, setInputQuery] = useState(initialQuery);
  if (syncedQuery !== initialQuery) {
    setSyncedQuery(initialQuery);
    setInputQuery(initialQuery);
  }
  const [activeTab, setActiveTab] = useState<
    'all' | 'orders' | 'users' | 'restaurants' | 'couriers' | 'tickets' | 'admins'
  >('all');
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectOrderId, setInspectOrderId] = useState<string | null>(null);

  const executeSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setData(null);
      setError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Search failed');
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void executeSearch(inputQuery);
    }, 220);
    return () => clearTimeout(t);
  }, [inputQuery, executeSearch]);

  const applyQuery = (q: string) => {
    setInputQuery(q);
    router.replace(`/admin/search?q=${encodeURIComponent(q)}`);
  };

  const counts = data?.counts ?? {
    orders: 0,
    users: 0,
    restaurants: 0,
    couriers: 0,
    tickets: 0,
    admins: 0,
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-5">
      {/* Header + Scope Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Search className="w-6 h-6 text-purple-600" />
            Admin Command Search
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Search any order #, customer, restaurant, courier, license plate, or ticket — connected
            entities appear together automatically.
          </p>
        </div>

        {data?.scope && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold bg-white border-gray-200 text-gray-700">
            {data.scope.isGlobal ? (
              <>
                <Crown className="w-4 h-4 text-purple-600" />
                <span>Global Scope · Searching Entire Platform</span>
              </>
            ) : data.scope.tier === 'REGION' ? (
              <>
                <Globe className="w-4 h-4 text-indigo-600" />
                <span>
                  Regional Scope · {data.scope.region || 'Assigned Region'} (
                  {data.scope.cities.join(', ')})
                </span>
              </>
            ) : (
              <>
                <MapPin className="w-4 h-4 text-blue-600" />
                <span>City Scope · {data.scope.cities.join(', ')}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Main Search Input */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (inputQuery.trim().length >= 2) {
              router.replace(`/admin/search?q=${encodeURIComponent(inputQuery.trim())}`);
              void executeSearch(inputQuery.trim());
            }
          }}
          className="relative flex items-center gap-2"
        >
          <Search className="w-5 h-5 text-gray-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Type an Order # (e.g. RP-... or cmx...), customer name/email/phone, restaurant, courier name or plate..."
            className="w-full pl-11 pr-28 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 focus:bg-white focus:ring-2 focus:ring-purple-500 outline-none"
          />
          <button
            type="submit"
            className="absolute right-2 px-4 py-2 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 transition-colors"
          >
            Search
          </button>
        </form>

        {/* Category Filter Tabs */}
        {data && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {[
              { id: 'all' as const, label: `All Results (${data.total})`, icon: Search },
              { id: 'orders' as const, label: `Orders (${counts.orders})`, icon: ShoppingBag },
              { id: 'users' as const, label: `Customers (${counts.users})`, icon: Users },
              { id: 'restaurants' as const, label: `Restaurants (${counts.restaurants})`, icon: Store },
              { id: 'couriers' as const, label: `Couriers (${counts.couriers})`, icon: Bike },
              { id: 'tickets' as const, label: `Tickets (${counts.tickets})`, icon: MessageSquare },
              ...(data.scope.tier !== 'CITY'
                ? [{ id: 'admins' as const, label: `Admins (${counts.admins})`, icon: UserCog }]
                : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    isSelected
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-gray-500 gap-2">
          <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
          <p className="text-sm">Searching across your authorized scope...</p>
        </div>
      ) : inputQuery.trim().length < 2 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-3">
          <Search className="w-12 h-12 text-gray-300 mx-auto" />
          <h2 className="text-base font-bold text-gray-800">
            Enter at least 2 characters to search
          </h2>
          <p className="text-xs text-gray-500 max-w-lg mx-auto">
            When you search an <strong>Order #</strong>, RePlate automatically pulls up the full{' '}
            <strong>Order</strong> (including who cancelled it &amp; why), along with its connected{' '}
            <strong>Customer</strong>, <strong>Restaurant</strong>, and{' '}
            <strong>Assigned Courier</strong>.
          </p>
        </div>
      ) : data && data.total === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-2">
          <Search className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="font-bold text-gray-800">
            No results found for &ldquo;{data.query}&rdquo; in your administrative scope
          </p>
          <p className="text-xs text-gray-500">
            Try searching by order number, customer email/phone, restaurant name, courier name, or
            license plate.
          </p>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* 1. ORDERS SECTION (with inline Customer, Restaurant, Courier & Cancellation Forensics) */}
          {(activeTab === 'all' || activeTab === 'orders') && data.results.orders.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-600" />
                Orders ({data.results.orders.length})
              </h2>
              <div className="space-y-3">
                {data.results.orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-gray-900">
                          #{ord.orderNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getOrderStatusClass(ord.status)}`}
                        >
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                        {ord.disputeStatus === 'PENDING_REVIEW' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white">
                            DISPUTE PENDING
                          </span>
                        )}
                        <span className="text-xs text-gray-500">
                          {formatMoney(ord.total, ord.currency)} · {ord.paymentStatus} (
                          {ord.paymentMethod.replace(/_/g, ' ')})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-gray-400 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(ord.createdAt).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => setInspectOrderId(ord.id)}
                          className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-bold hover:bg-purple-700 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect Order &amp; Timeline
                        </button>
                      </div>
                    </div>

                    {/* Inline Cancellation Forensics Strip */}
                    {(ord.status === 'CANCELLED' || ord.status === 'REFUNDED') && (
                      <div className="p-3 bg-red-50/80 border border-red-200 rounded-xl text-xs flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                          <div>
                            <p className="font-bold text-red-900">
                              Cancelled by:{' '}
                              {ord.cancelledBy
                                ? `${ord.cancelledBy.name} (${formatRole(ord.cancelledBy.role)})`
                                : 'System / Unrecorded Actor'}
                            </p>
                            <p className="text-red-800 mt-0.5">
                              Reason: {ord.cancellationReason || 'No reason recorded'}
                            </p>
                          </div>
                        </div>
                        {ord.cancelledAt && (
                          <span className="text-[11px] text-red-700">
                            {new Date(ord.cancelledAt).toLocaleString()}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Connected Entities Strip: Customer + Restaurant + Courier */}
                    <div className="grid md:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-gray-500 inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-blue-600" /> Customer
                          </span>
                          {ord.customer && (
                            <button
                              type="button"
                              onClick={() => applyQuery(ord.customer!.email)}
                              className="text-[11px] font-semibold text-blue-600 hover:underline"
                            >
                              Search →
                            </button>
                          )}
                        </div>
                        <p className="font-bold text-gray-900">{ord.customer?.name || 'Unknown'}</p>
                        <p className="text-gray-500 truncate">
                          {ord.customer?.email}
                          {ord.customer?.phone ? ` · ${ord.customer.phone}` : ''}
                        </p>
                      </div>

                      <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-gray-500 inline-flex items-center gap-1">
                            <Store className="w-3 h-3 text-emerald-600" /> Restaurant
                          </span>
                          {ord.restaurant && (
                            <Link
                              href={`/admin/restaurants?openLogs=${encodeURIComponent(ord.restaurant.id)}`}
                              className="text-[11px] font-semibold text-purple-600 hover:underline"
                            >
                              Partner Logs →
                            </Link>
                          )}
                        </div>
                        <p className="font-bold text-gray-900">
                          {ord.restaurant?.name || 'Unknown'}
                        </p>
                        <p className="text-gray-500">{ord.restaurant?.city || '—'}</p>
                      </div>

                      <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-gray-500 inline-flex items-center gap-1">
                            <Bike className="w-3 h-3 text-sky-600" /> Courier
                          </span>
                          {ord.courier && (
                            <Link
                              href={`/admin/couriers?inspectCourier=${encodeURIComponent(ord.courier.id)}&inspectTab=logs`}
                              className="text-[11px] font-semibold text-purple-600 hover:underline"
                            >
                              Courier Logs →
                            </Link>
                          )}
                        </div>
                        {ord.courier ? (
                          <>
                            <p className="font-bold text-gray-900">{ord.courier.name}</p>
                            <p className="text-gray-500">
                              {ord.courier.vehicleType}
                              {ord.courier.licensePlate ? ` · ${ord.courier.licensePlate}` : ''}
                              {ord.courier.phone ? ` · ${ord.courier.phone}` : ''}
                            </p>
                          </>
                        ) : (
                          <p className="text-gray-500 font-medium">
                            {ord.deliveryType === 'PICKUP'
                              ? 'Self Pickup (No Courier)'
                              : 'Unassigned'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. CUSTOMERS & USERS SECTION */}
          {(activeTab === 'all' || activeTab === 'users') && data.results.users.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Customers &amp; Users ({data.results.users.length})
              </h2>
              <div className="grid md:grid-cols-2 gap-3">
                {data.results.users.map((u) => (
                  <div
                    key={u.id}
                    className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col justify-between gap-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-sm text-gray-900">{u.name}</p>
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                            {formatRole(u.role)}
                          </span>
                          {u.isBanned && (
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold inline-flex items-center gap-0.5">
                              <Ban className="w-3 h-3" /> Banned
                            </span>
                          )}
                        </div>
                        <p className="text-gray-500 mt-0.5">
                          {u.email}
                          {u.phone ? ` · ${u.phone}` : ''}
                          {u.city ? ` · ${u.city}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyQuery(u.email)}
                        className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 rounded-lg text-[11px] font-semibold text-gray-700 shrink-0"
                      >
                        Show Related
                      </button>
                    </div>
                    {u.linkedFromOrders.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[11px] text-purple-700">
                        <Link2 className="w-3 h-3" />
                        <span>Linked via {u.linkedFromOrders.join(', ')}</span>
                      </div>
                    )}
                    {u.banReason && (
                      <p className="text-[11px] text-red-700">Ban reason: {u.banReason}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. RESTAURANTS SECTION */}
          {(activeTab === 'all' || activeTab === 'restaurants') &&
            data.results.restaurants.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                  <Store className="w-4 h-4 text-emerald-600" />
                  Restaurants ({data.results.restaurants.length})
                </h2>
                <div className="grid md:grid-cols-2 gap-3">
                  {data.results.restaurants.map((r) => (
                    <div
                      key={r.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-sm text-gray-900">{r.name}</p>
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                              {r.city}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                !r.isActive
                                  ? 'bg-red-100 text-red-700'
                                  : r.isApproved
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {!r.isActive
                                ? 'Suspended'
                                : r.isApproved
                                  ? 'Approved & Live'
                                  : 'Pending'}
                            </span>
                          </div>
                          {r.owner && (
                            <p className="text-gray-500 mt-0.5">
                              Owner: {r.owner.name} ({r.owner.email})
                            </p>
                          )}
                          <p className="text-gray-400 mt-0.5 inline-flex items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              {r.rating.toFixed(1)}
                            </span>
                            <span>{r.orderCount} orders</span>
                            {r.menuItemCount > 0 && <span>{r.menuItemCount} menu items</span>}
                          </p>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <Link
                            href={`/admin/restaurants?openLogs=${encodeURIComponent(r.id)}`}
                            className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <ScrollText className="w-3 h-3" /> Partner Logs
                          </Link>
                          <button
                            type="button"
                            onClick={() => applyQuery(r.name)}
                            className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 rounded-lg text-[11px] font-semibold text-gray-700"
                          >
                            Show Orders
                          </button>
                        </div>
                      </div>
                      {r.linkedFromOrders.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-purple-700">
                          <Link2 className="w-3 h-3" />
                          <span>Linked via {r.linkedFromOrders.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

          {/* 4. COURIERS SECTION */}
          {(activeTab === 'all' || activeTab === 'couriers') &&
            data.results.couriers.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                  <Bike className="w-4 h-4 text-sky-600" />
                  Couriers ({data.results.couriers.length})
                </h2>
                <div className="grid md:grid-cols-2 gap-3">
                  {data.results.couriers.map((c) => (
                    <div
                      key={c.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-sm text-gray-900">{c.name}</p>
                            {c.city && (
                              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                {c.city}
                              </span>
                            )}
                            {c.isSuspended ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                                Suspended
                              </span>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  c.isAvailable
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {c.isAvailable ? 'Online' : 'Offline'}
                              </span>
                            )}
                          </div>
                          <p className="text-gray-500 mt-0.5">
                            {c.email}
                            {c.phone ? ` · ${c.phone}` : ''}
                          </p>
                          <p className="text-gray-500 mt-0.5">
                            {c.vehicleType}
                            {c.licensePlate ? ` · Plate ${c.licensePlate}` : ''} ·{' '}
                            {c.totalDeliveries} lifetime deliveries
                          </p>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <Link
                            href={`/admin/couriers?inspectCourier=${encodeURIComponent(c.id)}&inspectTab=logs`}
                            className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <ScrollText className="w-3 h-3" /> Courier Logs
                          </Link>
                          <Link
                            href={`/admin/couriers?inspectCourier=${encodeURIComponent(c.id)}&inspectTab=history`}
                            className="px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <History className="w-3 h-3" /> Deliveries
                          </Link>
                        </div>
                      </div>
                      {c.linkedFromOrders.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-purple-700">
                          <Link2 className="w-3 h-3" />
                          <span>Linked via {c.linkedFromOrders.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

          {/* 5. SUPPORT TICKETS SECTION */}
          {(activeTab === 'all' || activeTab === 'tickets') &&
            data.results.tickets.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-amber-600" />
                  Support Tickets ({data.results.tickets.length})
                </h2>
                <div className="grid md:grid-cols-2 gap-3">
                  {data.results.tickets.map((t) => (
                    <div
                      key={t.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-gray-900">{t.subject}</p>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                            {t.status}
                          </span>
                          {t.region && (
                            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px]">
                              {t.region}
                            </span>
                          )}
                        </div>
                        <p className="text-gray-500 mt-1">
                          By {t.user.name} ({t.user.email}) · {formatRole(t.user.role)}
                        </p>
                      </div>
                      <Link
                        href="/admin/support"
                        className="px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 rounded-lg text-[11px] font-semibold shrink-0"
                      >
                        Open Support
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}

          {/* 6. ADMINS SECTION (Global & Regional Only) */}
          {(activeTab === 'all' || activeTab === 'admins') &&
            data.results.admins.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-gray-600 flex items-center gap-2">
                  <UserCog className="w-4 h-4 text-purple-600" />
                  Administrators ({data.results.admins.length})
                </h2>
                <div className="grid md:grid-cols-2 gap-3">
                  {data.results.admins.map((a) => (
                    <div
                      key={a.id}
                      className="bg-white rounded-2xl border border-gray-200 p-4 flex items-start justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-bold text-sm text-gray-900">{a.name}</p>
                          <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
                            {a.tier === 'GLOBAL'
                              ? 'Super Admin'
                              : a.tier === 'REGION'
                                ? `Region (${a.adminScopeRegion || ''})`
                                : `City (${a.adminJurisdiction.join(', ')})`}
                          </span>
                          {a.isActive ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Ban className="w-3.5 h-3.5 text-red-600" />
                          )}
                        </div>
                        <p className="text-gray-500 mt-0.5">
                          {a.email}
                          {a.employeeNumber ? ` · ${a.employeeNumber}` : ''}
                          {a.phone ? ` · ${a.phone}` : ''}
                        </p>
                      </div>
                      <Link
                        href={`/admin/logs?adminId=${encodeURIComponent(a.id)}`}
                        className="px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <ScrollText className="w-3 h-3" /> Audit Logs
                      </Link>
                    </div>
                  ))}
                </div>
              </section>
            )}
        </div>
      ) : null}

      {/* Inline Full Order Forensics Modal */}
      {inspectOrderId && (
        <OrderDetailModal
          orderId={inspectOrderId}
          isOpen={Boolean(inspectOrderId)}
          onClose={() => setInspectOrderId(null)}
          onUpdated={() => void executeSearch(inputQuery)}
        />
      )}
    </div>
  );
}

export default function AdminSearchPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-12 text-center text-gray-500">
          Loading admin search...
        </div>
      }
    >
      <AdminSearchContent />
    </Suspense>
  );
}
