// City-Scoped Admin Couriers Monitor — Live Delivering Carriers, Delivery History & Activity Logs
'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Bike,
  Search,
  RefreshCw,
  Loader2,
  MapPin,
  Phone,
  Mail,
  Star,
  CheckCircle2,
  XCircle,
  Clock,
  Navigation,
  History,
  ScrollText,
  X,
  AlertCircle,
  Package,
  Radio,
  Shield,
  Crown,
  Globe,
  FileCheck2,
  Ban,
  Truck,
  ArrowLeftRight,
} from 'lucide-react';
import { CourierApplicationsPanel } from './CourierApplicationsPanel';
import { CourierRequestsPanel } from './CourierRequestsPanel';
import { DeliveryPricingPanel } from './DeliveryPricingPanel';
import {
  LogHistoryFilterBar,
  LogPageBar,
} from '@/presentation/components/features/admin/LogPaginationControls';
import type {
  LogDayBucket,
  LogPaginationMeta,
  LogRangePreset,
} from '@/lib/log-pagination';

interface ActiveOrderBrief {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  restaurantName: string;
  city: string;
  customerName: string;
  updatedAt: string;
}

interface AdminCourierRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  city: string | null;
  citiesOperated: string[];
  vehicleType: string;
  licensePlate: string | null;
  isAvailable: boolean;
  currentLatitude: number | null;
  currentLongitude: number | null;
  lastLocationAt: string | null;
  rating: number;
  lifetimeDeliveries: number;
  activeCount: number;
  deliveredCount: number;
  notDeliveredCount: number;
  activeOrders: ActiveOrderBrief[];
}

interface CourierSummary {
  totalCouriers: number;
  onlineCouriers: number;
  activeDeliveringCouriers: number;
  totalDelivered: number;
  totalNotDelivered: number;
}

interface CourierDeliveryDetail {
  id: string;
  orderNumber: string;
  status: string;
  outcome: 'DELIVERED' | 'NOT_DELIVERED' | 'IN_PROGRESS';
  total: number;
  deliveryFee: number;
  tip: number;
  paymentMethod: string;
  deliveryAddress: string | null;
  deliveryCity: string | null;
  cancellationReason: string | null;
  createdAt: string;
  actualPickupTime: string | null;
  actualDeliveryTime: string | null;
  cancelledAt: string | null;
  restaurant: { id: string; name: string; city: string; address: string };
  customer: { id: string; name: string; phone: string | null };
  items: Array<{ id: string; name: string; quantity: number }>;
}

interface CourierActivityLog {
  id: string;
  category:
    | 'DELIVERY_EVENT'
    | 'GPS_HEARTBEAT'
    | 'ACCOUNT_AUDIT'
    | 'COURIER_PORTAL'
    | 'COURIER_REQUEST';
  title: string;
  description: string;
  orderNumber?: string | null;
  status?: string | null;
  city?: string | null;
  timestamp: string;
}

interface CourierDetailResponse {
  courier: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role?: string;
    city: string | null;
    citiesOperated: string[];
    vehicleType: string;
    licensePlate: string | null;
    isAvailable: boolean;
    currentLatitude: number | null;
    currentLongitude: number | null;
    lastLocationAt: string | null;
    rating: number;
    suspensionInfo?: {
      isSuspended: boolean;
      applicationId: string;
      reason: string | null;
      suspendedAt: string | null;
    } | null;
  };
  stats: {
    activeCount: number;
    deliveredCount: number;
    notDeliveredCount: number;
    successRatePercent: number;
    totalDeliveryFeesEarned: number;
    totalTipsEarned: number;
  };
  deliveries: CourierDeliveryDetail[];
  activityLogs: CourierActivityLog[];
  activityPagination?: LogPaginationMeta;
  availableLogDays?: LogDayBucket[];
  logCategoryCounts?: {
    ALL: number;
    COURIER_PORTAL: number;
    COURIER_REQUEST: number;
    DELIVERY_EVENT: number;
    ACCOUNT_AUDIT: number;
  };
  activeLogDate?: string | null;
  activeLogRange?: LogRangePreset;
}

function AdminCouriersPageContent() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get('tab');
  const initialTab: 'fleet' | 'suspended' | 'applications' | 'requests' | 'pricing' =
    rawTab === 'suspended' ||
    rawTab === 'applications' ||
    rawTab === 'requests' ||
    rawTab === 'pricing'
      ? rawTab
      : 'fleet';

  const [mainTab, setMainTab] = useState<
    'fleet' | 'suspended' | 'applications' | 'requests' | 'pricing'
  >(initialTab);
  const [pendingAppCount, setPendingAppCount] = useState<number>(0);
  const [suspendedCount, setSuspendedCount] = useState<number>(0);
  const [pendingRequestCount, setPendingRequestCount] = useState<number>(0);

  const [couriers, setCouriers] = useState<AdminCourierRow[]>([]);
  const [summary, setSummary] = useState<CourierSummary>({
    totalCouriers: 0,
    onlineCouriers: 0,
    activeDeliveringCouriers: 0,
    totalDelivered: 0,
    totalNotDelivered: 0,
  });
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'delivering' | 'offline'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [directCities, setDirectCities] = useState<string[]>([]);
  const [isGlobalOversight, setIsGlobalOversight] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Inspector modal state
  const [selectedCourierId, setSelectedCourierId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CourierDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'history' | 'logs'>('history');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'DELIVERED' | 'NOT_DELIVERED' | 'IN_PROGRESS'>('all');
  const [logCategoryFilter, setLogCategoryFilter] = useState<
    'ALL' | 'COURIER_PORTAL' | 'COURIER_REQUEST' | 'DELIVERY_EVENT' | 'ACCOUNT_AUDIT'
  >('ALL');
  const [logPage, setLogPage] = useState(1);
  const [logRange, setLogRange] = useState<LogRangePreset>('all');
  const [logDate, setLogDate] = useState('');
  const [logFrom, setLogFrom] = useState('');
  const [logTo, setLogTo] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // Suspend courier modal state
  const [suspendTarget, setSuspendTarget] = useState<AdminCourierRow | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendBusy, setSuspendBusy] = useState(false);
  const [suspendError, setSuspendError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const fetchCouriers = useCallback(async () => {
    try {
      const params = new URLSearchParams({ status: statusFilter, scope: scopeMode });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/admin/couriers?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load couriers');
      setCouriers(data.couriers || []);
      if (data.summary) setSummary(data.summary);
      if (data.scope) {
        setAdminTier(data.scope.adminTier || (data.scope.isGlobal ? 'GLOBAL' : 'CITY'));
        setDirectCities(data.scope.jurisdictions || []);
        setIsGlobalOversight(Boolean(data.scope.isReadOnlyOversight || data.scope.isGlobal));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load couriers');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, scopeMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams({ status: statusFilter, scope: scopeMode });
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        const res = await fetch(`/api/admin/couriers?${params.toString()}`, { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(data.error || 'Failed to load couriers');
        setCouriers(data.couriers || []);
        if (data.summary) setSummary(data.summary);
        if (data.scope) {
          setAdminTier(data.scope.adminTier || (data.scope.isGlobal ? 'GLOBAL' : 'CITY'));
          setDirectCities(data.scope.jurisdictions || []);
          setIsGlobalOversight(Boolean(data.scope.isReadOnlyOversight || data.scope.isGlobal));
        }
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load couriers');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, searchQuery, scopeMode]);

  // Keep Suspended, Pending Applications & Courier Requests tab badges accurate even while on Active Fleet
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [appRes, reqRes] = await Promise.all([
          fetch(
            `/api/admin/courier-applications?status=ALL&scope=${encodeURIComponent(scopeMode)}`,
            { cache: 'no-store' }
          ),
          fetch(
            `/api/admin/courier-requests?status=PENDING&scope=${encodeURIComponent(scopeMode)}`,
            { cache: 'no-store' }
          ),
        ]);
        if (cancelled) return;
        if (appRes.ok) {
          const data = await appRes.json();
          if (!cancelled && data?.counts) {
            setPendingAppCount(
              (data.counts.PENDING || 0) + (data.counts.MORE_INFO_REQUESTED || 0)
            );
            setSuspendedCount(data.counts.SUSPENDED || 0);
          }
        }
        if (reqRes.ok) {
          const reqData = await reqRes.json();
          if (!cancelled && reqData?.counts) {
            setPendingRequestCount(reqData.counts.PENDING || 0);
          }
        }
      } catch {
        // Non-critical badge refresh
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scopeMode]);

  const fetchCourierDetail = useCallback(
    async (
      courierId: string,
      opts?: {
        page?: number;
        range?: LogRangePreset;
        date?: string;
        from?: string;
        to?: string;
        q?: string;
        category?: 'ALL' | 'COURIER_PORTAL' | 'COURIER_REQUEST' | 'DELIVERY_EVENT' | 'ACCOUNT_AUDIT';
      }
    ) => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const params = new URLSearchParams({
          logPage: String(opts?.page ?? 1),
          logLimit: '20',
          logCategory: opts?.category ?? 'ALL',
        });
        const effRange = opts?.range ?? 'all';
        if (opts?.date) {
          params.set('logDate', opts.date);
        } else if (effRange && effRange !== 'all') {
          params.set('logRange', effRange);
        }
        if (opts?.from) params.set('logFrom', opts.from);
        if (opts?.to) params.set('logTo', opts.to);
        if (opts?.q?.trim()) params.set('logQ', opts.q.trim());

        const res = await fetch(
          `/api/admin/couriers/${encodeURIComponent(courierId)}?${params.toString()}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load courier details');
        setDetail(data);
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : 'Failed to load courier details');
      } finally {
        setDetailLoading(false);
      }
    },
    []
  );

  const openCourierInspector = async (courierId: string, initialTab: 'history' | 'logs' = 'history') => {
    setSelectedCourierId(courierId);
    setDetailTab(initialTab);
    setDeliveryFilter('all');
    setLogCategoryFilter('ALL');
    setLogPage(1);
    setLogRange('all');
    setLogDate('');
    setLogFrom('');
    setLogTo('');
    setLogSearch('');
    setDetail(null);
    await fetchCourierDetail(courierId, {
      page: 1,
      range: 'all',
      date: '',
      from: '',
      to: '',
      q: '',
      category: 'ALL',
    });
  };

  // Support direct deep-links from Admin Search Panel (?inspectCourier=<id>&inspectTab=logs|history)
  const inspectCourierParam = searchParams.get('inspectCourier');
  const inspectTabParam = searchParams.get('inspectTab');
  useEffect(() => {
    if (!inspectCourierParam) return;
    const t = setTimeout(() => {
      void openCourierInspector(
        inspectCourierParam,
        inspectTabParam === 'history' ? 'history' : 'logs'
      );
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inspectCourierParam, inspectTabParam]);

  // Refetch courier logs when pagination / date / search / category filters change while inspector is open
  useEffect(() => {
    if (!selectedCourierId || detailTab !== 'logs') return;
    const timer = setTimeout(() => {
      void fetchCourierDetail(selectedCourierId, {
        page: logPage,
        range: logRange,
        date: logDate,
        from: logFrom,
        to: logTo,
        q: logSearch,
        category: logCategoryFilter,
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [
    selectedCourierId,
    detailTab,
    logPage,
    logRange,
    logDate,
    logFrom,
    logTo,
    logSearch,
    logCategoryFilter,
    fetchCourierDetail,
  ]);

  const handleConfirmSuspend = async () => {
    if (!suspendTarget || suspendReason.trim().length < 3) return;
    setSuspendBusy(true);
    setSuspendError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/admin/couriers/${encodeURIComponent(suspendTarget.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUSPEND',
          reason: suspendReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to suspend courier');
      setActionSuccess(
        `${suspendTarget.name} has been suspended and returned to a Customer account. View or reinstate them anytime in the Suspended Couriers tab.`
      );
      setSuspendTarget(null);
      setSuspendReason('');
      setSuspendedCount((c) => c + 1);
      await fetchCouriers();
    } catch (err) {
      setSuspendError(err instanceof Error ? err.message : 'Failed to suspend courier');
    } finally {
      setSuspendBusy(false);
    }
  };

  const filteredDeliveries = (detail?.deliveries || []).filter((d) =>
    deliveryFilter === 'all' ? true : d.outcome === deliveryFilter
  );

  const displayedActivityLogs = detail?.activityLogs || [];
  const totalAllLogsCount =
    detail?.logCategoryCounts?.ALL ??
    detail?.activityPagination?.total ??
    displayedActivityLogs.length;

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Bike className="w-6 h-6 text-blue-600" />
            Delivering Carriers &amp; Courier Fleet
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Monitor couriers operating in your city jurisdiction, their active deliveries, delivered vs. not-delivered history, and activity logs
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
          {isGlobalOversight && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-xl text-xs font-semibold">
              <Crown className="w-3.5 h-3.5" /> Global Oversight · Read-Only
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchCouriers();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Top Mode Tabs: Active Fleet | Suspended Couriers | Applications | Delivery Pricing */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 shadow-xs">
        <button
          type="button"
          onClick={() => setMainTab('fleet')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            mainTab === 'fleet'
              ? 'bg-gray-900 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Bike className="w-4 h-4" />
          Active Fleet ({summary.totalCouriers})
        </button>
        <button
          type="button"
          onClick={() => setMainTab('suspended')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            mainTab === 'suspended'
              ? 'bg-rose-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Ban className="w-4 h-4" />
          Suspended Couriers
          {suspendedCount > 0 && (
            <span
              className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                mainTab === 'suspended'
                  ? 'bg-white text-rose-700'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              {suspendedCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMainTab('applications')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            mainTab === 'applications'
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          Applications
          {pendingAppCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-amber-400 text-gray-900 rounded-full text-[10px] font-extrabold">
              {pendingAppCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMainTab('requests')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            mainTab === 'requests'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          Area &amp; Quit Requests
          {pendingRequestCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 bg-amber-400 text-gray-900 rounded-full text-[10px] font-extrabold">
              {pendingRequestCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMainTab('pricing')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            mainTab === 'pricing'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Truck className="w-4 h-4" />
          Delivery Pricing
        </button>
      </div>

      {mainTab === 'suspended' ? (
        <CourierApplicationsPanel
          key="suspended-panel"
          mode="suspended"
          scopeMode={scopeMode}
          onPendingCountChange={setPendingAppCount}
          onSuspendedCountChange={setSuspendedCount}
          onApproved={() => void fetchCouriers()}
          onInspectCourier={(id, tab) => void openCourierInspector(id, tab)}
        />
      ) : mainTab === 'applications' ? (
        <CourierApplicationsPanel
          key="applications-panel"
          mode="applications"
          scopeMode={scopeMode}
          onPendingCountChange={setPendingAppCount}
          onSuspendedCountChange={setSuspendedCount}
          onApproved={() => void fetchCouriers()}
        />
      ) : mainTab === 'requests' ? (
        <CourierRequestsPanel
          scopeMode={scopeMode}
          onPendingCountChange={setPendingRequestCount}
          onProcessed={() => void fetchCouriers()}
          onInspectCourier={(id, tab) => void openCourierInspector(id, tab)}
        />
      ) : mainTab === 'pricing' ? (
        <DeliveryPricingPanel />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-semibold uppercase">Couriers in Scope</p>
            <p className="text-2xl font-bold text-gray-900 mt-0.5">{summary.totalCouriers}</p>
            <p className="text-xs text-green-600 font-medium">{summary.onlineCouriers} online now</p>
          </div>
          <div className="p-3 bg-blue-50 rounded-xl">
            <Bike className="w-5 h-5 text-blue-600" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-semibold uppercase">Currently Delivering</p>
            <p className="text-2xl font-bold text-indigo-700 mt-0.5">
              {summary.activeDeliveringCouriers}
            </p>
            <p className="text-xs text-gray-500">Active on routes</p>
          </div>
          <div className="p-3 bg-indigo-50 rounded-xl">
            <Radio className="w-5 h-5 text-indigo-600" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-semibold uppercase">Delivered Orders</p>
            <p className="text-2xl font-bold text-green-700 mt-0.5">{summary.totalDelivered}</p>
            <p className="text-xs text-gray-500">Completed successfully</p>
          </div>
          <div className="p-3 bg-green-50 rounded-xl">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 font-semibold uppercase">Not Delivered</p>
            <p className="text-2xl font-bold text-red-600 mt-0.5">{summary.totalNotDelivered}</p>
            <p className="text-xs text-gray-500">Cancelled / refunded</p>
          </div>
          <div className="p-3 bg-red-50 rounded-xl">
            <XCircle className="w-5 h-5 text-red-600" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all' as const, label: 'All Couriers' },
            { id: 'delivering' as const, label: 'Delivering Now' },
            { id: 'online' as const, label: 'Online' },
            { id: 'offline' as const, label: 'Offline' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setLoading(true);
                setStatusFilter(f.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                statusFilter === f.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, phone, city, plate..."
            className="w-full pl-9 pr-3 py-1.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-sm text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {actionSuccess}
          </span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="p-1 hover:bg-emerald-100 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* Couriers List */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      ) : couriers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-14 text-center text-gray-500">
          <Bike className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="font-semibold text-gray-800">No couriers found in your city scope</p>
          <p className="text-xs text-gray-400 mt-1">
            Couriers operating in your assigned city/region will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3.5 text-left">Courier &amp; Vehicle</th>
                  <th className="px-5 py-3.5 text-left">City &amp; Contact</th>
                  <th className="px-5 py-3.5 text-left">Live Status &amp; Active Delivery</th>
                  <th className="px-5 py-3.5 text-left">Delivery Record</th>
                  <th className="px-5 py-3.5 text-right">History &amp; Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {couriers.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50/70 align-top">
                    <td className="px-5 py-4">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 font-bold text-sm flex items-center justify-center shrink-0">
                          {c.name
                            .split(' ')
                            .map((p) => p[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{c.name}</p>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 mt-0.5">
                            <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded font-medium">
                              {c.vehicleType}
                            </span>
                            {c.licensePlate && (
                              <span className="font-mono text-[11px] bg-gray-50 border border-gray-200 px-1.5 py-0.5 rounded">
                                {c.licensePlate}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              {c.rating.toFixed(1)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4 space-y-1 text-xs">
                      <div className="flex flex-wrap gap-1">
                        {c.city ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full font-semibold">
                            <MapPin className="w-3 h-3" />
                            {c.city}
                          </span>
                        ) : (
                          <span className="text-gray-400">City not set</span>
                        )}
                      </div>
                      <p className="text-gray-600 flex items-center gap-1">
                        <Mail className="w-3 h-3 text-gray-400" />
                        {c.email}
                      </p>
                      {c.phone && (
                        <p className="text-gray-600 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-gray-400" />
                          {c.phone}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 space-y-1.5 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold ${
                          c.isAvailable
                            ? 'bg-green-100 text-green-800'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            c.isAvailable ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
                          }`}
                        />
                        {c.isAvailable ? 'Online' : 'Offline'}
                      </span>

                      {c.activeOrders.length > 0 ? (
                        <div className="space-y-1">
                          {c.activeOrders.map((ord) => (
                            <div
                              key={ord.id}
                              className="px-2.5 py-1.5 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-900"
                            >
                              <p className="font-semibold">
                                #{ord.orderNumber} · {ord.status.replace(/_/g, ' ')}
                              </p>
                              <p className="text-[11px] text-indigo-700">
                                {ord.restaurantName} → {ord.customerName}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-400">No active delivery</p>
                      )}

                      {c.lastLocationAt && (
                        <p className="text-[11px] text-gray-400 flex items-center gap-1">
                          <Navigation className="w-3 h-3" />
                          GPS: {new Date(c.lastLocationAt).toLocaleTimeString()}
                        </p>
                      )}
                    </td>

                    <td className="px-5 py-4 space-y-1 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 bg-green-50 text-green-700 border border-green-200 rounded-lg font-bold inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {c.deliveredCount} Delivered
                        </span>
                        <span className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded-lg font-bold inline-flex items-center gap-1">
                          <XCircle className="w-3 h-3" />
                          {c.notDeliveredCount} Not Delivered
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Lifetime deliveries: {c.lifetimeDeliveries}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openCourierInspector(c.id, 'history')}
                          className="px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <History className="w-3.5 h-3.5" />
                          History
                        </button>
                        <button
                          type="button"
                          onClick={() => openCourierInspector(c.id, 'logs')}
                          className="px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 hover:bg-purple-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <ScrollText className="w-3.5 h-3.5" />
                          Logs
                        </button>
                        {!isGlobalOversight && (
                          <button
                            type="button"
                            onClick={() => {
                              setSuspendTarget(c);
                              setSuspendReason('');
                              setSuspendError(null);
                            }}
                            className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Suspend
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
      )}
        </>
      )}

      {/* Courier Delivery History & Activity Logs Modal (Accessible from both Active Fleet & Suspended Couriers) */}
      {selectedCourierId && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedCourierId(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-100 text-blue-700 rounded-xl">
                  <Bike className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-900">
                      {detail?.courier.name || 'Courier Inspector'}
                    </h3>
                    {detail?.courier.suspensionInfo?.isSuspended && (
                      <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-200 rounded-full text-[10px] font-bold">
                        SUSPENDED COURIER
                      </span>
                    )}
                  </div>
                  {detail && (
                    <p className="text-xs text-gray-500">
                      {detail.courier.email}
                      {detail.courier.phone ? ` · ${detail.courier.phone}` : ''}
                      {detail.courier.city ? ` · ${detail.courier.city}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCourierId(null)}
                aria-label="Close inspector"
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            {detailLoading ? (
              <div className="p-16 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
              </div>
            ) : detailError ? (
              <div className="p-10 text-center text-red-600 space-y-2">
                <AlertCircle className="w-8 h-8 mx-auto" />
                <p className="text-sm font-medium">{detailError}</p>
              </div>
            ) : detail ? (
              <>
                {/* Stats Strip */}
                <div className="px-5 py-4 bg-gray-50 border-b border-gray-100 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="bg-white p-3 rounded-xl border border-gray-200">
                    <p className="text-gray-500">Active</p>
                    <p className="text-lg font-bold text-indigo-700">{detail.stats.activeCount}</p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-green-200">
                    <p className="text-gray-500">Delivered</p>
                    <p className="text-lg font-bold text-green-700">
                      {detail.stats.deliveredCount}
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-red-200">
                    <p className="text-gray-500">Not Delivered</p>
                    <p className="text-lg font-bold text-red-600">
                      {detail.stats.notDeliveredCount}
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-blue-200">
                    <p className="text-gray-500">Completion Rate</p>
                    <p className="text-lg font-bold text-blue-700">
                      {detail.stats.successRatePercent}%
                    </p>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-emerald-200">
                    <p className="text-gray-500">Fees + Tips</p>
                    <p className="text-lg font-bold text-emerald-700">
                      ₺
                      {(
                        detail.stats.totalDeliveryFeesEarned + detail.stats.totalTipsEarned
                      ).toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Modal Tabs */}
                <div className="flex border-b border-gray-200 px-5">
                  <button
                    type="button"
                    onClick={() => setDetailTab('history')}
                    className={`px-4 py-3 text-sm font-semibold border-b-2 inline-flex items-center gap-1.5 ${
                      detailTab === 'history'
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <History className="w-4 h-4" />
                    Delivery History ({detail.deliveries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('logs')}
                    className={`px-4 py-3 text-sm font-semibold border-b-2 inline-flex items-center gap-1.5 ${
                      detailTab === 'logs'
                        ? 'border-purple-600 text-purple-600'
                        : 'border-transparent text-gray-500 hover:text-gray-800'
                    }`}
                  >
                    <ScrollText className="w-4 h-4" />
                    Activity &amp; Delivery Logs ({totalAllLogsCount})
                  </button>
                </div>

                <div className="p-5 overflow-y-auto flex-1 space-y-4">
                  {detailTab === 'history' ? (
                    <>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'all' as const, label: `All (${detail.deliveries.length})` },
                          {
                            id: 'IN_PROGRESS' as const,
                            label: `In Progress (${detail.stats.activeCount})`,
                          },
                          {
                            id: 'DELIVERED' as const,
                            label: `Delivered (${detail.stats.deliveredCount})`,
                          },
                          {
                            id: 'NOT_DELIVERED' as const,
                            label: `Not Delivered (${detail.stats.notDeliveredCount})`,
                          },
                        ].map((pill) => (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => setDeliveryFilter(pill.id)}
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              deliveryFilter === pill.id
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {pill.label}
                          </button>
                        ))}
                      </div>

                      {filteredDeliveries.length === 0 ? (
                        <p className="text-center py-10 text-sm text-gray-500">
                          No orders match this delivery outcome filter.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {filteredDeliveries.map((ord) => (
                            <div
                              key={ord.id}
                              className={`p-4 rounded-xl border text-xs space-y-1.5 ${
                                ord.outcome === 'DELIVERED'
                                  ? 'bg-green-50/40 border-green-200'
                                  : ord.outcome === 'NOT_DELIVERED'
                                    ? 'bg-red-50/40 border-red-200'
                                    : 'bg-indigo-50/40 border-indigo-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-gray-900">
                                    #{ord.orderNumber}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      ord.outcome === 'DELIVERED'
                                        ? 'bg-green-100 text-green-800'
                                        : ord.outcome === 'NOT_DELIVERED'
                                          ? 'bg-red-100 text-red-800'
                                          : 'bg-indigo-100 text-indigo-800'
                                    }`}
                                  >
                                    {ord.outcome === 'DELIVERED'
                                      ? 'DELIVERED'
                                      : ord.outcome === 'NOT_DELIVERED'
                                        ? `NOT DELIVERED (${ord.status})`
                                        : ord.status.replace(/_/g, ' ')}
                                  </span>
                                  <span className="text-gray-500">{ord.restaurant.city}</span>
                                </div>
                                <span className="font-bold text-gray-900">
                                  ₺{ord.total.toFixed(2)} (Fee ₺{ord.deliveryFee.toFixed(0)}
                                  {ord.tip > 0 ? ` + ₺${ord.tip.toFixed(0)} tip` : ''})
                                </span>
                              </div>
                              <p className="font-semibold text-gray-800">
                                {ord.restaurant.name} → {ord.customer.name}
                                {ord.customer.phone ? ` (${ord.customer.phone})` : ''}
                              </p>
                              <p className="text-gray-500">
                                Dropoff: {ord.deliveryAddress || ord.deliveryCity || '—'} · Items:{' '}
                                {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  Ordered: {new Date(ord.createdAt).toLocaleString()}
                                </span>
                                {ord.actualDeliveryTime && (
                                  <span className="text-green-700 font-medium">
                                    Delivered: {new Date(ord.actualDeliveryTime).toLocaleString()}
                                  </span>
                                )}
                                {ord.cancelledAt && (
                                  <span className="text-red-700 font-medium">
                                    Cancelled: {new Date(ord.cancelledAt).toLocaleString()}
                                  </span>
                                )}
                              </div>
                              {ord.cancellationReason && (
                                <p className="text-red-700 font-semibold pt-0.5">
                                  Reason: {ord.cancellationReason}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <LogHistoryFilterBar
                        range={logRange}
                        selectedDate={logDate}
                        dateFrom={logFrom}
                        dateTo={logTo}
                        searchQuery={logSearch}
                        searchPlaceholder="Search activity, order #, city, request..."
                        availableDays={detail.availableLogDays || []}
                        accent="purple"
                        onSelectRange={(nextRange) => {
                          setLogRange(nextRange);
                          setLogDate('');
                          if (nextRange !== 'custom') {
                            setLogFrom('');
                            setLogTo('');
                          }
                          setLogPage(1);
                        }}
                        onSelectDate={(isoDay) => {
                          setLogDate(isoDay);
                          setLogRange('day');
                          setLogFrom('');
                          setLogTo('');
                          setLogPage(1);
                        }}
                        onDateFromChange={(val) => {
                          setLogFrom(val);
                          setLogRange('custom');
                          setLogDate('');
                          setLogPage(1);
                        }}
                        onDateToChange={(val) => {
                          setLogTo(val);
                          setLogRange('custom');
                          setLogDate('');
                          setLogPage(1);
                        }}
                        onSearchChange={(q) => {
                          setLogSearch(q);
                          setLogPage(1);
                        }}
                      />

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          {
                            id: 'ALL' as const,
                            label: `All (${detail.logCategoryCounts?.ALL ?? totalAllLogsCount})`,
                          },
                          {
                            id: 'COURIER_PORTAL' as const,
                            label: `Courier Activity (${detail.logCategoryCounts?.COURIER_PORTAL ?? 0})`,
                          },
                          {
                            id: 'COURIER_REQUEST' as const,
                            label: `Requests (${detail.logCategoryCounts?.COURIER_REQUEST ?? 0})`,
                          },
                          {
                            id: 'DELIVERY_EVENT' as const,
                            label: `Deliveries (${detail.logCategoryCounts?.DELIVERY_EVENT ?? 0})`,
                          },
                          {
                            id: 'ACCOUNT_AUDIT' as const,
                            label: `Admin Audits (${detail.logCategoryCounts?.ACCOUNT_AUDIT ?? 0})`,
                          },
                        ].map((pill) => (
                          <button
                            key={pill.id}
                            type="button"
                            onClick={() => {
                              setLogCategoryFilter(pill.id);
                              setLogPage(1);
                            }}
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              logCategoryFilter === pill.id
                                ? 'bg-purple-600 text-white'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {pill.label}
                          </button>
                        ))}
                      </div>

                      {detail.activityPagination && (
                        <LogPageBar
                          pagination={detail.activityPagination}
                          activeDate={detail.activeLogDate}
                          accent="purple"
                          onPageChange={(nextPage) => setLogPage(nextPage)}
                        />
                      )}

                      {displayedActivityLogs.length === 0 ? (
                        <p className="text-center py-10 text-sm text-gray-500">
                          No courier activity logs match the selected day or filter.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {displayedActivityLogs.map((log) => (
                            <div
                              key={log.id}
                              className="p-3.5 rounded-xl border border-gray-200 bg-white flex flex-wrap items-start justify-between gap-2 text-xs"
                            >
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <div
                                  className={`p-2 rounded-lg shrink-0 ${
                                    log.category === 'DELIVERY_EVENT'
                                      ? 'bg-blue-50 text-blue-600'
                                      : log.category === 'GPS_HEARTBEAT'
                                        ? 'bg-green-50 text-green-600'
                                        : log.category === 'COURIER_PORTAL'
                                          ? 'bg-sky-50 text-sky-600'
                                          : log.category === 'COURIER_REQUEST'
                                            ? 'bg-amber-50 text-amber-700'
                                            : 'bg-purple-50 text-purple-600'
                                  }`}
                                >
                                  {log.category === 'DELIVERY_EVENT' ? (
                                    <Package className="w-4 h-4" />
                                  ) : log.category === 'GPS_HEARTBEAT' ? (
                                    <Navigation className="w-4 h-4" />
                                  ) : log.category === 'COURIER_PORTAL' ? (
                                    <Bike className="w-4 h-4" />
                                  ) : log.category === 'COURIER_REQUEST' ? (
                                    <ArrowLeftRight className="w-4 h-4" />
                                  ) : (
                                    <Shield className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="font-bold text-gray-900">{log.title}</p>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                        log.category === 'DELIVERY_EVENT'
                                          ? 'bg-blue-50 text-blue-700'
                                          : log.category === 'GPS_HEARTBEAT'
                                            ? 'bg-green-50 text-green-700'
                                            : log.category === 'COURIER_PORTAL'
                                              ? 'bg-sky-50 text-sky-700'
                                              : log.category === 'COURIER_REQUEST'
                                                ? 'bg-amber-50 text-amber-800'
                                                : 'bg-purple-50 text-purple-700'
                                      }`}
                                    >
                                      {log.category === 'COURIER_PORTAL'
                                        ? 'COURIER ACTIVITY'
                                        : log.category === 'COURIER_REQUEST'
                                          ? 'REQUEST'
                                          : log.category === 'DELIVERY_EVENT'
                                            ? 'DELIVERY'
                                            : log.category === 'GPS_HEARTBEAT'
                                              ? 'GPS'
                                              : 'ADMIN AUDIT'}
                                    </span>
                                    {log.city && (
                                      <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-medium">
                                        {log.city}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-gray-600 mt-0.5 break-words">{log.description}</p>
                                </div>
                              </div>
                              <span className="text-[11px] text-gray-400 inline-flex items-center gap-1 shrink-0">
                                <Clock className="w-3 h-3" />
                                {new Date(log.timestamp).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {detail.activityPagination && detail.activityPagination.totalPages > 1 && (
                        <LogPageBar
                          pagination={detail.activityPagination}
                          activeDate={detail.activeLogDate}
                          accent="purple"
                          onPageChange={(nextPage) => setLogPage(nextPage)}
                        />
                      )}
                    </>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
      {/* Suspend Courier Modal */}
      {suspendTarget && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => !suspendBusy && setSuspendTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Suspend Courier Access</h3>
                <p className="text-xs text-gray-500">
                  {suspendTarget.name} · {suspendTarget.city || 'Courier'}
                </p>
              </div>
              <button
                type="button"
                disabled={suspendBusy}
                onClick={() => setSuspendTarget(null)}
                className="p-1.5 hover:bg-gray-100 rounded-lg"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              {suspendError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {suspendError}
                </div>
              )}
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                Suspending reverts <strong>{suspendTarget.name}</strong> to a standard{' '}
                <strong>Customer</strong> account, releases any unpicked orders back to the queue,
                and displays your explanation inside their{' '}
                <strong>Become a Courier</strong> page where they can message you directly.
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Suspension Reason (sent to courier) *
                </label>
                <textarea
                  rows={3}
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Explain clearly why courier access is being suspended..."
                  className="w-full p-3 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-red-500 outline-none resize-none"
                />
              </div>
            </div>
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-2">
              <button
                type="button"
                disabled={suspendBusy}
                onClick={() => setSuspendTarget(null)}
                className="px-4 py-2 text-xs font-medium text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspendBusy || suspendReason.trim().length < 3}
                onClick={() => void handleConfirmSuspend()}
                className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {suspendBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Ban className="w-3.5 h-3.5" />
                )}
                Suspend Courier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminCouriersPage() {
  return (
    <Suspense
      fallback={
        <div className="container mx-auto px-4 py-12 text-center text-gray-500">
          Loading couriers...
        </div>
      }
    >
      <AdminCouriersPageContent />
    </Suspense>
  );
}
