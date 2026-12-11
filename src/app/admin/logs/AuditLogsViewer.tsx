// Pyramid-Scoped Rich Audit Logs Viewer - GLOBAL -> REGION -> CITY with Narrative Summaries, Before->After Diffs & CSV Export
'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Shield,
  Clock,
  User,
  Ban,
  DollarSign,
  Store,
  Settings,
  ChevronDown,
  ChevronUp,
  Loader2,
  Search,
  Download,
  Crown,
  Globe,
  MapPin,
  Lock,
  AlertCircle,
  Users,
  ArrowRight,
  Bike,
  MessageSquare,
  FileCode2,
  Tag,
} from 'lucide-react';
import { formatAuditLogEntry } from '@/lib/audit-log-formatter';
import { resolveAdminTier } from '@/lib/admin-hierarchy';
import {
  LogHistoryFilterBar,
  LogPageBar,
} from '@/presentation/components/features/admin/LogPaginationControls';
import type {
  LogDayBucket,
  LogPaginationMeta,
  LogRangePreset,
} from '@/lib/log-pagination';

type AdminTier = 'GLOBAL' | 'REGION' | 'CITY';

interface AuditLog {
  id: string;
  action: string;
  targetId: string;
  targetType: string;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  admin: {
    id: string;
    name: string;
    email: string;
    employeeNumber?: string | null;
    adminTier?: string | null;
    adminScopeRegion?: string | null;
    adminJurisdiction?: string[];
  };
}

interface VisibleAdminOption {
  id: string;
  name: string;
  email: string;
  employeeNumber: string | null;
  tier: AdminTier;
  adminScopeRegion: string | null;
  adminJurisdiction: string[];
  isActive?: boolean;
  isRevoked?: boolean;
}

interface LogScopeInfo {
  tier: AdminTier;
  currentAdminId: string;
  scopeRegion: string | null;
  jurisdictions: string[];
  subordinateCount: number;
}

const AUDIT_ACTION_OPTIONS = [
  'ADMIN_CREATED',
  'ADMIN_UPDATED',
  'ADMIN_REVOKED',
  'USER_BANNED',
  'USER_UNBANNED',
  'USER_ROLE_CHANGED',
  'USER_EMAIL_VERIFIED',
  'USER_SESSIONS_REVOKED',
  'ORDER_REFUNDED',
  'ORDER_PARTIAL_REFUNDED',
  'ORDER_CANCELLED',
  'ORDER_REACTIVATED',
  'ORDER_STATUS_CHANGED',
  'ORDER_COURIER_REASSIGNED',
  'ORDER_DISPUTE_RESOLVED',
  'RESTAURANT_APPROVED',
  'RESTAURANT_REJECTED',
  'RESTAURANT_SUSPENDED',
  'RESTAURANT_REINSTATED',
  'RESTAURANT_CREATED_BY_ADMIN',
  'RESTAURANT_EDITED_BY_ADMIN',
  'RESTAURANT_OWNER_TRANSFERRED',
  'MENU_ITEM_CREATED_BY_ADMIN',
  'MENU_ITEM_EDITED_BY_ADMIN',
  'MENU_ITEM_REMOVED',
  'MOD_REQUEST_APPROVED',
  'MOD_REQUEST_REJECTED',
  'MOD_REQUEST_CHANGES_REQUESTED',
  'MOD_REQUEST_REVERTED',
  'COURIER_APPLICATION_APPROVED',
  'COURIER_APPLICATION_REJECTED',
  'COURIER_APPLICATION_INFO_REQUESTED',
  'COURIER_SUSPENDED',
  'COURIER_REINSTATED',
  'COURIER_CITY_CHANGE_APPROVED',
  'COURIER_CITY_CHANGE_REJECTED',
  'COURIER_RESIGNATION_APPROVED',
  'COURIER_RESIGNATION_REJECTED',
  'DELIVERY_PRICING_UPDATED',
  'REVIEW_HIDDEN',
  'REVIEW_RESTORED',
  'TICKET_ASSIGNED',
  'TICKET_RESOLVED',
  'TICKET_CLOSED',
  'TICKET_ESCALATED',
  'TICKET_MESSAGE_SENT',
  'TICKET_TRIAGED',
  'COUPON_CREATED',
  'COUPON_UPDATED',
  'COUPON_DELETED',
  'OFFER_CREATED',
  'OFFER_UPDATED',
  'OFFER_DELETED',
  'SETTINGS_CHANGED',
  'SYSTEM_BROADCAST_SENT',
];

const TARGET_TYPES = [
  'USER',
  'ORDER',
  'RESTAURANT',
  'MENU_ITEM',
  'COURIER_APPLICATION',
  'DELIVERY_PRICING',
  'REVIEW',
  'TICKET',
  'MOD_REQUEST',
  'COUPON',
  'OFFER',
  'SYSTEM',
];

function getActionIcon(action: string) {
  if (action.includes('BANNED') || action.includes('REVOKED')) {
    return <Ban className="w-4 h-4 text-red-500" />;
  }
  if (action.includes('COURIER')) {
    return <Bike className="w-4 h-4 text-sky-600" />;
  }
  if (action.includes('RESTAURANT') || action.includes('MENU_ITEM') || action.includes('MOD_REQUEST')) {
    return <Store className="w-4 h-4 text-emerald-600" />;
  }
  if (action.includes('ORDER')) {
    return <DollarSign className="w-4 h-4 text-orange-500" />;
  }
  if (action.includes('TICKET')) {
    return <MessageSquare className="w-4 h-4 text-purple-600" />;
  }
  if (action.includes('COUPON') || action.includes('OFFER')) {
    return <Tag className="w-4 h-4 text-amber-600" />;
  }
  if (action.includes('ADMIN') || action.includes('USER')) {
    return <User className="w-4 h-4 text-indigo-600" />;
  }
  return <Settings className="w-4 h-4 text-gray-500" />;
}

function getActionBorderClass(action: string): string {
  if (
    action.includes('BANNED') ||
    action.includes('REJECTED') ||
    action.includes('SUSPENDED') ||
    action.includes('REVOKED') ||
    action.includes('DELETED') ||
    action.includes('REMOVED')
  ) {
    return 'border-l-red-500 bg-red-50/30';
  }
  if (
    action.includes('APPROVED') ||
    action.includes('CREATED') ||
    action.includes('REINSTATED') ||
    action.includes('UNBANNED') ||
    action.includes('RESOLVED')
  ) {
    return 'border-l-emerald-500 bg-emerald-50/30';
  }
  if (action.includes('REFUND') || action.includes('CANCELLED') || action.includes('INFO_REQUESTED')) {
    return 'border-l-amber-500 bg-amber-50/30';
  }
  if (action.includes('EDITED') || action.includes('UPDATED') || action.includes('ESCALATED')) {
    return 'border-l-indigo-500 bg-indigo-50/25';
  }
  return 'border-l-gray-300 bg-white';
}

function getTierBadge(admin: AuditLog['admin']) {
  const tier = resolveAdminTier({
    adminTier: admin.adminTier,
    adminJurisdiction: admin.adminJurisdiction,
    adminScopeRegion: admin.adminScopeRegion,
  });
  if (tier === 'GLOBAL') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
        Super Admin
      </span>
    );
  }
  if (tier === 'REGION') {
    return (
      <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
        Normal Admin · Region{admin.adminScopeRegion ? ` (${admin.adminScopeRegion})` : ''}
      </span>
    );
  }
  return (
    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
      Normal Admin · City
    </span>
  );
}

export function AuditLogsViewer() {
  const searchParams = useSearchParams();
  const initialAdminId = searchParams.get('adminId') || '';

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [scope, setScope] = useState<LogScopeInfo | null>(null);
  const [visibleAdmins, setVisibleAdmins] = useState<VisibleAdminOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<LogPaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
    startItem: 0,
    endItem: 0,
  });
  const [availableDays, setAvailableDays] = useState<LogDayBucket[]>([]);
  const [activeDate, setActiveDate] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [selectedAdminId, setSelectedAdminId] = useState(initialAdminId);
  const [range, setRange] = useState<LogRangePreset>('all');
  const [selectedDate, setSelectedDate] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedJsonIds, setExpandedJsonIds] = useState<Record<string, boolean>>({});

  const total = pagination.total;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '20',
        });
        if (actionFilter) params.set('action', actionFilter);
        if (targetTypeFilter) params.set('targetType', targetTypeFilter);
        if (selectedAdminId) params.set('adminId', selectedAdminId);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (selectedDate) {
          params.set('date', selectedDate);
        } else if (range && range !== 'all') {
          params.set('range', range);
        }
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);

        const res = await fetch(`/api/admin/logs?${params.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setErrorMessage(data.error || 'Failed to load audit logs');
          setLogs([]);
          return;
        }
        setErrorMessage(null);
        setLogs(data.logs || []);
        setScope(data.scope || null);
        setVisibleAdmins(data.visibleAdmins || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
        setAvailableDays(data.availableDays || []);
        setActiveDate(data.activeDate ?? null);
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(err instanceof Error ? err.message : 'Failed to load audit logs');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    page,
    actionFilter,
    targetTypeFilter,
    selectedAdminId,
    searchQuery,
    range,
    selectedDate,
    fromDate,
    toDate,
  ]);

  const toggleRawJson = (id: string) => {
    setExpandedJsonIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const exportCsv = () => {
    const header = [
      'Timestamp',
      'Action',
      'Summary',
      'Entity',
      'City',
      'Reason',
      'Changes',
      'Admin Name',
      'Admin Email',
      'Employee #',
      'Target Type',
      'Target ID',
      'IP',
    ];
    const rows = logs.map((l) => {
      const f = formatAuditLogEntry(l);
      const changesText = f.changes
        .map((c) => `${c.label}: ${c.fromText} -> ${c.toText}`)
        .join(' | ');
      return [
        new Date(l.createdAt).toISOString(),
        l.action,
        f.summary,
        f.entityName || '',
        f.city || '',
        f.reason || '',
        changesText,
        l.admin.name,
        l.admin.email,
        l.admin.employeeNumber || '',
        l.targetType,
        l.targetId,
        l.ipAddress || '',
      ];
    });
    const csv = [header, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `replate-audit-logs-p${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canSelectOtherAdmins =
    scope && (scope.tier === 'GLOBAL' || (scope.tier === 'REGION' && visibleAdmins.length > 1));

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-purple-600" />
            Detailed Audit Logs
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Append-only action history with narrative summaries, before → after field changes, and
            strict 3-tier pyramid visibility ({total.toLocaleString()} entries).
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={logs.length === 0}
          className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1.5 shadow-xs"
        >
          <Download className="w-4 h-4" />
          Export Detailed CSV
        </button>
      </div>

      {/* Pyramid Scope Banner */}
      {scope && (
        <div
          className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
            scope.tier === 'GLOBAL'
              ? 'bg-purple-50 border-purple-200 text-purple-900'
              : scope.tier === 'REGION'
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {scope.tier === 'GLOBAL' ? (
              <Crown className="w-4 h-4 text-purple-600 mt-0.5 shrink-0" />
            ) : scope.tier === 'REGION' ? (
              <Globe className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
            )}
            <div>
              <p className="font-bold">
                {scope.tier === 'GLOBAL'
                  ? 'Tier 1 · Super Admin (Global Audit Access)'
                  : scope.tier === 'REGION'
                    ? `Tier 2 · Regional Admin Audit Scope (${scope.scopeRegion || 'Assigned Region'})`
                    : 'Tier 3 · City Admin Personal Audit Scope'}
              </p>
              <p className="mt-0.5 opacity-90">
                {scope.tier === 'GLOBAL'
                  ? 'Full visibility into every detailed action recorded by Super Admins, Regional Admins, and City Admins.'
                  : scope.tier === 'REGION'
                    ? `Viewing your own detailed actions plus ${scope.subordinateCount} subordinate City Admin${scope.subordinateCount === 1 ? '' : 's'} below you.`
                    : 'Viewing strictly your own recorded actions. Logs from other admins are isolated.'}
              </p>
            </div>
          </div>

          {canSelectOtherAdmins && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 opacity-70" />
              <select
                aria-label="Filter logs by administrator"
                value={selectedAdminId}
                onChange={(e) => {
                  setLoading(true);
                  setSelectedAdminId(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold"
              >
                <option value="">
                  {scope.tier === 'GLOBAL' ? 'All Administrators' : 'My Logs + My City Admins'}
                </option>
                {visibleAdmins.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.id === scope.currentAdminId ? ' (You)' : ''}
                    {a.isRevoked ? ' [Revoked]' : a.isActive === false ? ' [Inactive]' : ''} ·{' '}
                    {a.tier === 'GLOBAL'
                      ? 'Super Admin'
                      : a.tier === 'REGION'
                        ? `Region: ${a.adminScopeRegion || ''}`
                        : `City: ${a.adminJurisdiction.join(', ')}`}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMessage}
        </div>
      )}

      {/* Filters: Search + Action + Entity + Unified Day-by-Day & Date Range History */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setLoading(true);
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, admin name, email, entity ID..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs focus:ring-2 focus:ring-purple-500 outline-none"
            />
          </div>

          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => {
              setLoading(true);
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
          >
            <option value="">All Actions</option>
            {AUDIT_ACTION_OPTIONS.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by target entity"
            value={targetTypeFilter}
            onChange={(e) => {
              setLoading(true);
              setTargetTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
          >
            <option value="">All Entities</option>
            {TARGET_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>

        <LogHistoryFilterBar
          range={range}
          selectedDate={selectedDate}
          dateFrom={fromDate}
          dateTo={toDate}
          showSearch={false}
          availableDays={availableDays}
          accent="purple"
          onSelectRange={(nextRange) => {
            setLoading(true);
            setRange(nextRange);
            setSelectedDate('');
            if (nextRange !== 'custom') {
              setFromDate('');
              setToDate('');
            }
            setPage(1);
          }}
          onSelectDate={(isoDay) => {
            setLoading(true);
            setSelectedDate(isoDay);
            setRange('day');
            setFromDate('');
            setToDate('');
            setPage(1);
          }}
          onDateFromChange={(val) => {
            setLoading(true);
            setFromDate(val);
            setRange('custom');
            setSelectedDate('');
            setPage(1);
          }}
          onDateToChange={(val) => {
            setLoading(true);
            setToDate(val);
            setRange('custom');
            setSelectedDate('');
            setPage(1);
          }}
        />
      </div>

      {/* Top Pagination Bar (20 per page) */}
      <LogPageBar
        pagination={pagination}
        activeDate={activeDate}
        accent="purple"
        onPageChange={(nextPage) => {
          setLoading(true);
          setPage(nextPage);
        }}
      />

      {/* Rich Logs Feed */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Shield className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium text-gray-700">No audit logs match these filters.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {logs.map((log) => {
              const formatted = formatAuditLogEntry(log);
              const isRawOpen = Boolean(expandedJsonIds[log.id]);
              return (
                <div
                  key={log.id}
                  className={`p-4 sm:p-5 border-l-4 transition-colors ${getActionBorderClass(log.action)}`}
                >
                  {/* Top Summary & Timestamp */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="p-2 bg-white rounded-xl border border-gray-200 shadow-xs shrink-0 mt-0.5">
                        {getActionIcon(log.action)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-gray-900">
                            {formatted.headline}
                          </span>
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md font-mono text-[10px] font-semibold">
                            {log.action}
                          </span>
                          {formatted.city && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[11px] font-semibold">
                              <MapPin className="w-3 h-3" />
                              {formatted.city}
                            </span>
                          )}
                        </div>

                        {/* Plain-English Narrative Summary */}
                        <p className="text-sm text-gray-800 mt-1.5 leading-relaxed font-medium">
                          {formatted.summary}
                        </p>

                        {/* Actor & Target Meta */}
                        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 mt-2">
                          <span>
                            By: <strong className="text-gray-900">{log.admin.name}</strong> (
                            {log.admin.email})
                          </span>
                          {log.admin.employeeNumber && (
                            <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded font-mono text-[10px]">
                              {log.admin.employeeNumber}
                            </span>
                          )}
                          {getTierBadge(log.admin)}
                          <span className="text-gray-400 font-mono text-[11px]">
                            • {log.targetType}: {log.targetId}
                            {log.ipAddress ? ` • IP ${log.ipAddress}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="text-xs text-gray-500 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(log.createdAt).toLocaleString()}
                      </div>
                      {scope &&
                        (scope.tier === 'GLOBAL' || scope.tier === 'REGION') &&
                        log.admin.id !== scope.currentAdminId && (
                          <Link
                            href={`/admin/support?contactAdminId=${encodeURIComponent(log.admin.id)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-[11px] font-semibold hover:bg-purple-100 transition-colors"
                          >
                            <MessageSquare className="w-3 h-3" />
                            Message Admin
                          </Link>
                        )}
                    </div>
                  </div>

                  {/* Reason / Admin Note Callout */}
                  {formatted.reason && (
                    <div className="mt-3 ml-11 px-3 py-2 bg-amber-50/80 border border-amber-200 rounded-xl text-xs text-amber-900">
                      <span className="font-bold uppercase text-[10px] tracking-wide mr-1.5">
                        Reason / Note:
                      </span>
                      {formatted.reason}
                    </div>
                  )}

                  {/* Visual Before -> After Field Changes */}
                  {formatted.changes.length > 0 && (
                    <div className="mt-3 ml-11 bg-white border border-gray-200 rounded-xl overflow-hidden">
                      <div className="px-3 py-1.5 bg-gray-50 border-b border-gray-100 text-[11px] font-bold uppercase text-gray-500">
                        Exact Field Changes ({formatted.changes.length})
                      </div>
                      <div className="divide-y divide-gray-100">
                        {formatted.changes.map((c) => (
                          <div
                            key={`${log.id}-${c.field}`}
                            className="px-3 py-2 text-xs flex flex-wrap items-center gap-2"
                          >
                            <span className="font-semibold text-gray-700 min-w-[130px]">
                              {c.label}:
                            </span>
                            <span className="px-2 py-0.5 bg-red-50 text-red-700 rounded line-through max-w-xs truncate">
                              {c.fromText}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded font-semibold max-w-xs truncate">
                              {c.toText}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Structured Metadata Highlights */}
                  {formatted.highlights.length > 0 && (
                    <div className="mt-2.5 ml-11 flex flex-wrap gap-1.5">
                      {formatted.highlights.map((h) => (
                        <span
                          key={`${log.id}-${h.label}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-gray-200 rounded-lg text-[11px] text-gray-700"
                        >
                          <span className="text-gray-400">{h.label}:</span>
                          <strong className="font-semibold">{h.value}</strong>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Collapsible Raw JSON Payload */}
                  {formatted.rawDetails && (
                    <div className="mt-2.5 ml-11">
                      <button
                        type="button"
                        onClick={() => toggleRawJson(log.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 hover:text-gray-800"
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        {isRawOpen ? 'Hide Technical Payload' : 'Inspect Full Technical Payload'}
                        {isRawOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isRawOpen && (
                        <pre className="mt-1.5 p-3 bg-gray-50 border border-gray-200 rounded-xl text-[11px] font-mono text-gray-700 overflow-x-auto">
                          {JSON.stringify(formatted.rawDetails, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="p-3 border-t border-gray-100">
            <LogPageBar
              pagination={pagination}
              activeDate={activeDate}
              accent="purple"
              onPageChange={(nextPage) => {
                setLoading(true);
                setPage(nextPage);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
