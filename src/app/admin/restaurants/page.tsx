// Dedicated Admin Restaurants Directory - Global Read-Only Oversight & Area-Scoped Approvals
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Store,
  Search,
  Check,
  X,
  Ban,
  ShieldCheck,
  Loader2,
  AlertCircle,
  ExternalLink,
  Crown,
  Globe,
  MapPin,
  RefreshCw,
  Star,
  Plus,
  Pencil,
  ScrollText,
  Clock,
  Shield,
} from 'lucide-react';
import {
  RegionalCreateRestaurantModal,
  RegionalDirectEditRestaurantModal,
} from './RegionalRestaurantModals';
import { ReviewsModerationPanel } from '@/presentation/components/features/admin/ReviewsModerationPanel';

interface AdminRestaurant {
  id: string;
  name: string;
  slug: string;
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

interface PartnerActivityLogEntry {
  id: string;
  actorRole: string;
  action: string;
  summary: string;
  orderId: string | null;
  city: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export default function AdminRestaurantsPage() {
  const [restaurants, setRestaurants] = useState<AdminRestaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [isReadOnlyOversight, setIsReadOnlyOversight] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [adminScopeRegion, setAdminScopeRegion] = useState<string | null>(null);
  const [directCities, setDirectCities] = useState<string[]>([]);
  const [effectiveCities, setEffectiveCities] = useState<string[]>([]);
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingRestaurantId, setEditingRestaurantId] = useState<string | null>(null);

  // Admin-only Partner Activity Logs inspector modal
  const [activityTarget, setActivityTarget] = useState<AdminRestaurant | null>(null);
  const [activityLogs, setActivityLogs] = useState<PartnerActivityLogEntry[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityActionFilter, setActivityActionFilter] = useState('');

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'active' | 'suspended'>('all');
  const [activeSection, setActiveSection] = useState<'restaurants' | 'reviews'>('restaurants');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');

  const fetchRestaurants = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        tab: 'restaurants',
        scope: scopeMode,
      });
      if (cityFilter.trim()) params.set('city', cityFilter.trim());

      const res = await fetch(`/api/admin?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load restaurants');

      setRestaurants(data.restaurants || []);
      setIsReadOnlyOversight(Boolean(data.isReadOnlyOversight));
      setAdminTier(data.adminTier || 'CITY');
      setAdminScopeRegion(data.adminScopeRegion ?? null);
      setDirectCities(data.directCities || []);
      setEffectiveCities(data.effectiveCities || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load restaurants');
    } finally {
      setIsLoading(false);
    }
  }, [scopeMode, cityFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchRestaurants();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchRestaurants]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (typeof window !== 'undefined') {
        const tab = new URLSearchParams(window.location.search).get('tab');
        if (tab === 'reviews') {
          setActiveSection('reviews');
        }
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleAction = async (
    action: 'approve_restaurant' | 'reject_restaurant' | 'suspend_restaurant' | 'reinstate_restaurant',
    id: string
  ) => {
    if (isReadOnlyOversight) return;
    let reason: string | undefined;
    if (action === 'reject_restaurant' || action === 'suspend_restaurant') {
      const raw = prompt(`Optional reason for ${action.replace('_', ' ')}:`);
      if (raw === null) return;
      reason = raw.trim() || undefined;
    }
    setActionLoading(id);
    setError(null);
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      await fetchRestaurants();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const openPartnerLogs = async (restaurant: AdminRestaurant, actionFilter = '') => {
    setActivityTarget(restaurant);
    setActivityActionFilter(actionFilter);
    setActivityLoading(true);
    setActivityError(null);
    try {
      const qs = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : '';
      const res = await fetch(
        `/api/admin/restaurants/${encodeURIComponent(restaurant.id)}/activity${qs}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load partner activity logs');
      setActivityLogs(data.logs || []);
    } catch (err) {
      setActivityError(
        err instanceof Error ? err.message : 'Failed to load partner activity logs'
      );
      setActivityLogs([]);
    } finally {
      setActivityLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants.filter((r) => {
      if (statusFilter === 'pending' && (r.isApproved || !r.isActive)) return false;
      if (statusFilter === 'active' && (!r.isApproved || !r.isActive)) return false;
      if (statusFilter === 'suspended' && r.isActive) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.owner.name.toLowerCase().includes(q) ||
        r.owner.email.toLowerCase().includes(q)
      );
    });
  }, [restaurants, statusFilter, search]);

  const pendingCount = restaurants.filter((r) => !r.isApproved && r.isActive).length;
  const activeCount = restaurants.filter((r) => r.isApproved && r.isActive).length;
  const suspendedCount = restaurants.filter((r) => !r.isActive).length;

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Store className="w-6 h-6 text-orange-600" />
            Restaurants Directory
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isReadOnlyOversight
              ? 'Platform-wide read-only oversight across every onboarded restaurant.'
              : adminTier === 'REGION'
                ? `Approve, verify, and oversee restaurants across ${adminScopeRegion || 'your region'}.`
                : 'Manage restaurants and approvals strictly inside your assigned city area.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {adminTier === 'REGION' && directCities.length > 0 && (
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

          {adminTier === 'REGION' && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="px-3.5 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Add Restaurant
            </button>
          )}

          <button
            type="button"
            onClick={() => void fetchRestaurants()}
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {isReadOnlyOversight && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-purple-600 shrink-0" />
            <span>
              <strong>Global Oversight · View &amp; Search Only:</strong> Restaurant approvals,
              suspensions, and storefront change requests are managed by City and Regional Admins.
            </span>
          </div>
          <span className="px-2.5 py-0.5 bg-white border border-purple-200 rounded-full text-[11px] font-bold text-purple-700">
            READ-ONLY
          </span>
        </div>
      )}

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Section Switcher: Restaurants Directory vs. Reviews Moderation */}
      <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSection('restaurants')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            activeSection === 'restaurants'
              ? 'bg-orange-600 text-white'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Restaurants ({restaurants.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('reviews')}
          className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
            activeSection === 'reviews'
              ? 'bg-orange-600 text-white'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Reviews Moderation
        </button>
      </div>

      {activeSection === 'reviews' ? (
        <ReviewsModerationPanel
          scopeMode={scopeMode}
          cityFilter={cityFilter}
          isReadOnlyOversight={isReadOnlyOversight}
        />
      ) : (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All (${restaurants.length})` },
                { id: 'pending', label: `Pending (${pendingCount})` },
                { id: 'active', label: `Active (${activeCount})` },
                { id: 'suspended', label: `Suspended (${suspendedCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurant, owner, or city..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 outline-none"
            />
          </div>

          {(isReadOnlyOversight || adminTier === 'REGION') && (
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Filter city..."
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm w-40 focus:ring-2 focus:ring-orange-500 outline-none"
            />
          )}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            <Store className="w-10 h-10 mx-auto mb-2 text-gray-300" />
            <p className="font-medium">No restaurants found in this scope.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left">Restaurant</th>
                  <th className="px-4 py-3 text-left">Owner</th>
                  <th className="px-4 py-3 text-left">City</th>
                  <th className="px-4 py-3 text-left">Menu / Orders</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">{r.name}</p>
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                        {(r.rating ?? 0).toFixed(1)} · Joined{' '}
                        {new Date(r.createdAt).toLocaleDateString()}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{r.owner.name}</p>
                      <p className="text-xs text-gray-500">{r.owner.email}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-semibold whitespace-nowrap">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {r.city}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 whitespace-nowrap">
                      <span className="font-semibold text-gray-900">{r._count.menuItems}</span> items ·{' '}
                      <span className="font-semibold text-gray-900">{r._count.orders ?? 0}</span> orders
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {!r.isActive ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-700 whitespace-nowrap">
                          Suspended
                        </span>
                      ) : !r.isApproved ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 whitespace-nowrap">
                          Pending Approval
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-700 whitespace-nowrap">
                          Approved &amp; Live
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/restaurants/${r.slug}`}
                          target="_blank"
                          className="px-2.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" /> Storefront
                        </Link>
                        <button
                          type="button"
                          onClick={() => void openPartnerLogs(r)}
                          className="px-2.5 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold hover:bg-purple-100 inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ScrollText className="w-3.5 h-3.5 shrink-0" /> Partner Logs
                        </button>
                        {adminTier === 'REGION' && (
                          <button
                            type="button"
                            onClick={() => setEditingRestaurantId(r.id)}
                            className="px-2.5 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-semibold hover:bg-indigo-100 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" /> Edit Directly
                          </button>
                        )}
                        {!isReadOnlyOversight && (
                          <>
                            {!r.isApproved && r.isActive && (
                              <>
                                <button
                                  type="button"
                                  disabled={actionLoading === r.id}
                                  onClick={() => void handleAction('approve_restaurant', r.id)}
                                  className="px-2.5 py-1.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <Check className="w-3.5 h-3.5" /> Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoading === r.id}
                                  onClick={() => void handleAction('reject_restaurant', r.id)}
                                  className="px-2.5 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1 disabled:opacity-50"
                                >
                                  <X className="w-3.5 h-3.5" /> Reject
                                </button>
                              </>
                            )}
                            {r.isApproved && r.isActive && (
                              <button
                                type="button"
                                disabled={actionLoading === r.id}
                                onClick={() => void handleAction('suspend_restaurant', r.id)}
                                className="px-2.5 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-semibold hover:bg-red-100 inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <Ban className="w-3.5 h-3.5" /> Suspend
                              </button>
                            )}
                            {!r.isActive && (
                              <button
                                type="button"
                                disabled={actionLoading === r.id}
                                onClick={() => void handleAction('reinstate_restaurant', r.id)}
                                className="px-2.5 py-1.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 inline-flex items-center gap-1 disabled:opacity-50"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" /> Reinstate
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {adminTier === 'REGION' && (
        <>
          <RegionalCreateRestaurantModal
            isOpen={createModalOpen}
            onClose={() => setCreateModalOpen(false)}
            onCreated={() => void fetchRestaurants()}
            allowedCities={effectiveCities.length > 0 ? effectiveCities : directCities}
            regionLabel={adminScopeRegion}
          />
          <RegionalDirectEditRestaurantModal
            restaurantId={editingRestaurantId}
            onClose={() => setEditingRestaurantId(null)}
            onUpdated={() => void fetchRestaurants()}
            allowedCities={effectiveCities.length > 0 ? effectiveCities : directCities}
          />
        </>
      )}

      {/* Admin-Only Restaurant Partner Activity Logs Modal */}
      {activityTarget && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setActivityTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-100 text-purple-700 rounded-xl">
                  <ScrollText className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-900">
                      Partner Activity Logs — {activityTarget.name}
                    </h3>
                    <span className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                      <Shield className="w-3 h-3" /> ADMIN-ONLY
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {activityTarget.city} · Owner: {activityTarget.owner.name} (
                    {activityTarget.owner.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActivityTarget(null)}
                aria-label="Close partner activity logs"
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-gray-600">
                Forensic partner portal actions (orders, menu changes, store open/close, rescue,
                offers, review replies) — hidden from partners.
              </span>
              <select
                value={activityActionFilter}
                onChange={(e) => void openPartnerLogs(activityTarget, e.target.value)}
                aria-label="Filter partner log action"
                className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-xs font-medium"
              >
                <option value="">All Actions</option>
                <option value="PARTNER_ORDER_STATUS_UPDATED">Order Status Updates</option>
                <option value="PARTNER_ORDER_CANCELLED">Order Cancellations</option>
                <option value="PARTNER_STORE_OPENED">Store Manual Opens</option>
                <option value="PARTNER_STORE_CLOSED_EARLY">Store Early Closes</option>
                <option value="PARTNER_OPENING_MODE_CHANGED">Opening Mode Changes</option>
                <option value="PARTNER_MENU_ITEM_CREATED">Menu Items Created</option>
                <option value="PARTNER_MENU_ITEM_UPDATED">Menu Stock / Updates</option>
                <option value="PARTNER_MENU_ITEM_UPDATE_REQUESTED">Menu Edit Requests</option>
                <option value="PARTNER_MENU_ITEM_DELETED">Menu Items Deleted</option>
                <option value="PARTNER_RESCUE_MODE_TOGGLED">Rescue Mode Toggles</option>
                <option value="PARTNER_RESCUE_ITEMS_UPDATED">Rescue Inventory Updates</option>
                <option value="PARTNER_RESCUE_PIN_VERIFIED">Rescue PIN Verifications</option>
                <option value="PARTNER_RESCUE_MANUAL_OVERRIDE">Rescue Manual Overrides</option>
                <option value="PARTNER_OFFER_CREATED">Offers Created</option>
                <option value="PARTNER_REVIEW_REPLIED">Review Replies</option>
              </select>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-2.5">
              {activityLoading ? (
                <div className="py-12 flex justify-center">
                  <Loader2 className="w-7 h-7 animate-spin text-purple-600" />
                </div>
              ) : activityError ? (
                <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {activityError}
                </div>
              ) : activityLogs.length === 0 ? (
                <div className="py-14 text-center text-gray-500">
                  <ScrollText className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                  <p className="font-medium text-sm">No partner portal activity recorded yet.</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Actions performed by this restaurant owner in their Partner Portal will appear
                    here automatically.
                  </p>
                </div>
              ) : (
                activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-1 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 bg-purple-50 text-purple-800 border border-purple-200 rounded-md font-mono text-[10px] font-bold">
                          {log.action.replace(/^PARTNER_/, '').replace(/_/g, ' ')}
                        </span>
                        <span className="font-semibold text-gray-800">
                          {log.actor?.name || 'Partner'}
                        </span>
                        <span className="text-gray-400">({log.actor?.email})</span>
                      </div>
                      <span className="text-[11px] text-gray-400 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-gray-700 leading-relaxed">{log.summary}</p>
                    {log.ipAddress && (
                      <p className="text-[10px] text-gray-400 font-mono">IP: {log.ipAddress}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
