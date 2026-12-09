// Pyramid-Scoped Audit Logs Viewer - GLOBAL -> REGION -> CITY access with Admin Filter & CSV Export
'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Shield,
  Clock,
  User,
  Ban,
  DollarSign,
  Store,
  Settings,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  Download,
  Crown,
  Globe,
  MapPin,
  Lock,
  AlertCircle,
  Users,
} from 'lucide-react';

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
}

interface LogScopeInfo {
  tier: AdminTier;
  currentAdminId: string;
  scopeRegion: string | null;
  jurisdictions: string[];
  subordinateCount: number;
}

const AUDIT_ACTION_OPTIONS = [
  'USER_BANNED',
  'USER_UNBANNED',
  'USER_ROLE_CHANGED',
  'USER_SUSPENDED',
  'USER_REINSTATED',
  'ORDER_REFUNDED',
  'ORDER_CANCELLED',
  'ORDER_EDITED',
  'ORDER_STATUS_CHANGED',
  'RESTAURANT_APPROVED',
  'RESTAURANT_REJECTED',
  'RESTAURANT_SUSPENDED',
  'RESTAURANT_REINSTATED',
  'TICKET_ASSIGNED',
  'TICKET_RESOLVED',
  'TICKET_CLOSED',
  'TICKET_ESCALATED',
  'TICKET_MESSAGE_SENT',
  'COUPON_CREATED',
  'COUPON_UPDATED',
  'COUPON_DELETED',
  'OFFER_CREATED',
  'OFFER_UPDATED',
  'OFFER_DELETED',
  'SETTINGS_CHANGED',
  'MENU_ITEM_REMOVED',
  'MOD_REQUEST_APPROVED',
  'MOD_REQUEST_REJECTED',
  'MOD_REQUEST_CHANGES_REQUESTED',
];

const TARGET_TYPES = [
  'USER',
  'ORDER',
  'RESTAURANT',
  'TICKET',
  'MENU_ITEM',
  'COUPON',
  'OFFER',
  'MOD_REQUEST',
  'SYSTEM',
];

const ACTION_ICONS: Record<string, React.ReactNode> = {
  USER_BANNED: <Ban className="w-4 h-4 text-red-500" />,
  USER_UNBANNED: <User className="w-4 h-4 text-green-500" />,
  ORDER_REFUNDED: <DollarSign className="w-4 h-4 text-orange-500" />,
  RESTAURANT_APPROVED: <Store className="w-4 h-4 text-green-500" />,
  RESTAURANT_SUSPENDED: <Store className="w-4 h-4 text-red-500" />,
  DEFAULT: <Settings className="w-4 h-4 text-gray-500" />,
};

const ACTION_COLORS: Record<string, string> = {
  USER_BANNED: 'bg-red-50/50 border-red-400',
  USER_UNBANNED: 'bg-green-50/50 border-green-400',
  ORDER_REFUNDED: 'bg-orange-50/50 border-orange-400',
  RESTAURANT_APPROVED: 'bg-green-50/50 border-green-400',
  RESTAURANT_SUSPENDED: 'bg-red-50/50 border-red-400',
  MOD_REQUEST_APPROVED: 'bg-green-50/50 border-green-400',
  MOD_REQUEST_REJECTED: 'bg-red-50/50 border-red-400',
  DEFAULT: 'bg-white border-gray-300',
};

function getTierBadge(admin: AuditLog['admin']) {
  const isGlobal =
    admin.adminTier === 'GLOBAL' || !admin.adminJurisdiction || admin.adminJurisdiction.length === 0;
  if (isGlobal) {
    return (
      <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold">
        Super Admin
      </span>
    );
  }
  if (admin.adminTier === 'REGION') {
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
  const [selectedAdminId, setSelectedAdminId] = useState(initialAdminId);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams({ page: String(page), limit: '30' });
        if (selectedAdminId) params.set('adminId', selectedAdminId);
        if (actionFilter) params.set('action', actionFilter);
        if (targetTypeFilter) params.set('targetType', targetTypeFilter);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);

        const response = await fetch(`/api/admin/logs?${params.toString()}`, { cache: 'no-store' });
        const data = await response.json();
        if (cancelled) return;
        if (response.ok) {
          setLogs(data.logs || []);
          if (data.scope) setScope(data.scope);
          if (Array.isArray(data.visibleAdmins)) setVisibleAdmins(data.visibleAdmins);
          setTotalPages(data.pagination?.totalPages || 1);
          setTotal(data.pagination?.total || 0);
          setErrorMsg(null);
        } else {
          setLogs([]);
          setTotal(0);
          setErrorMsg(data.error || 'Unable to load audit logs');
        }
      } catch (error) {
        console.error('Fetch logs error:', error);
        if (!cancelled) setErrorMsg('Network error loading audit logs');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, selectedAdminId, actionFilter, targetTypeFilter, searchQuery, fromDate, toDate]);

  const handleExportCsv = () => {
    const rows = [
      ['Timestamp', 'Action', 'Admin Name', 'Admin Email', 'Target Type', 'Target ID', 'IP', 'Details'],
      ...logs.map((log) => [
        new Date(log.createdAt).toISOString(),
        log.action,
        log.admin.name,
        log.admin.email,
        log.targetType,
        log.targetId,
        log.ipAddress || '',
        log.details ? JSON.stringify(log.details) : '',
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `replate-audit-logs-page${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canSelectOtherAdmins = scope !== null && (scope.tier === 'GLOBAL' || scope.tier === 'REGION');

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-purple-600" />
            Immutable Audit Logs ({total})
          </h2>
          <p className="text-gray-500 text-sm">
            Pyramid-scoped security record of administrative actions across RePlate
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={logs.length === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 disabled:opacity-40"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      {/* Pyramid Access Scope Banner */}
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
              <Crown className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
            ) : scope.tier === 'REGION' ? (
              <Globe className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            )}
            <div>
              {scope.tier === 'GLOBAL' && (
                <>
                  <p className="font-bold">Super Admin (Top of Pyramid · Global Access)</p>
                  <p className="opacity-85 mt-0.5">
                    You have full oversight over audit logs for all administrators (Super, Region-access,
                    and City-access Normal Admins).
                  </p>
                </>
              )}
              {scope.tier === 'REGION' && (
                <>
                  <p className="font-bold">
                    Normal Admin · Region Access
                    {scope.scopeRegion ? ` (${scope.scopeRegion})` : ''}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    Viewing your own activity logs plus {scope.subordinateCount} City-level Normal Admin
                    {scope.subordinateCount === 1 ? '' : 's'} under your regional pyramid. Super Admin
                    and other regions&apos; logs remain private.
                  </p>
                </>
              )}
              {scope.tier === 'CITY' && (
                <>
                  <p className="font-bold">
                    Normal Admin · City Access
                    {scope.jurisdictions.length > 0 ? ` (${scope.jurisdictions.join(', ')})` : ''}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    For security isolation, you can view only your own activity logs.
                  </p>
                </>
              )}
            </div>
          </div>

          {canSelectOtherAdmins && visibleAdmins.length > 1 && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 opacity-70" />
              <select
                aria-label="Filter by administrator"
                value={selectedAdminId}
                onChange={(e) => {
                  setLoading(true);
                  setSelectedAdminId(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-800 shadow-sm"
              >
                <option value="">
                  {scope.tier === 'GLOBAL'
                    ? `All Administrators (${visibleAdmins.length})`
                    : `All in My Region Scope (${visibleAdmins.length})`}
                </option>
                {visibleAdmins.map((adm) => {
                  const isSelf = adm.id === scope.currentAdminId;
                  const roleTag =
                    adm.tier === 'GLOBAL'
                      ? 'Super Admin'
                      : adm.tier === 'REGION'
                        ? `Region${adm.adminScopeRegion ? `: ${adm.adminScopeRegion}` : ''}`
                        : `City${adm.adminJurisdiction.length ? `: ${adm.adminJurisdiction.join(', ')}` : ''}`;
                  return (
                    <option key={adm.id} value={adm.id}>
                      {isSelf ? `★ My Logs (${adm.name})` : `${adm.name}`} — [{roleTag}]
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </span>
          {selectedAdminId && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setSelectedAdminId('');
                setPage(1);
              }}
              className="text-xs font-bold underline"
            >
              Reset to My Scope
            </button>
          )}
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={searchQuery}
            onChange={(e) => {
              setLoading(true);
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Action, email, or target ID..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs"
          />
        </div>

        <select
          aria-label="Filter by audit action"
          value={actionFilter}
          onChange={(e) => {
            setLoading(true);
            setActionFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-200 rounded-xl text-xs bg-white"
        >
          <option value="">All Actions ({AUDIT_ACTION_OPTIONS.length})</option>
          {AUDIT_ACTION_OPTIONS.map((act) => (
            <option key={act} value={act}>
              {act.replace(/_/g, ' ')}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by target type"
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

        <input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setLoading(true);
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
        />

        <input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setLoading(true);
            setToDate(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-gray-200 rounded-xl text-xs"
        />
      </div>

      {/* Logs Feed */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-purple-500" />
          </div>
        ) : logs.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Shield className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium text-gray-700">No audit logs match these filters.</p>
            {scope?.tier === 'CITY' && (
              <p className="text-xs text-gray-400 mt-1">
                Only actions performed by your account appear here.
              </p>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {logs.map((log) => {
              const hasDetails =
                log.details !== null &&
                typeof log.details === 'object' &&
                !Array.isArray(log.details) &&
                Object.keys(log.details).length > 0;
              return (
                <div
                  key={log.id}
                  className={`p-4 border-l-4 ${ACTION_COLORS[log.action] || ACTION_COLORS.DEFAULT}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-white rounded-lg border border-gray-100 shadow-sm">
                        {ACTION_ICONS[log.action] || ACTION_ICONS.DEFAULT}
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-gray-900">
                          {log.action.replace(/_/g, ' ')}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-600 mt-0.5">
                          <span>
                            By: <strong>{log.admin.name}</strong> ({log.admin.email})
                          </span>
                          {log.admin.employeeNumber && (
                            <span className="px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded font-mono text-[10px]">
                              {log.admin.employeeNumber}
                            </span>
                          )}
                          {getTierBadge(log.admin)}
                          {log.admin.adminJurisdiction && log.admin.adminJurisdiction.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] text-gray-400">
                              <MapPin className="w-3 h-3" />
                              {log.admin.adminJurisdiction.slice(0, 3).join(', ')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5 font-mono">
                          {log.targetType}: {log.targetId}
                          {log.ipAddress ? ` • IP: ${log.ipAddress}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-xs text-gray-500 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>

                  {hasDetails && (
                    <pre className="mt-2 p-2.5 bg-gray-50 rounded-lg text-[11px] font-mono text-gray-700 overflow-x-auto">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between p-4 bg-gray-50 border-t border-gray-100 text-xs">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(1, p - 1));
              }}
              disabled={page === 1}
              className="flex items-center gap-1 px-3 py-1.5 bg-white border rounded-lg disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" /> Previous
            </button>
            <span className="text-gray-600">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.min(totalPages, p + 1));
              }}
              disabled={page === totalPages}
              className="flex items-center gap-1 px-3 py-1.5 bg-white border rounded-lg disabled:opacity-40"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
