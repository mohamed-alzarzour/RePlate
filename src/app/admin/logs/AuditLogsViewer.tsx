// Audit Logs Viewer Component - Null-safe details, ALL AuditAction filters, Date Range, Search & CSV Export
'use client';

import { useState, useEffect } from 'react';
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
} from 'lucide-react';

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
  };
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

export function AuditLogsViewer() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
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
        if (actionFilter) params.set('action', actionFilter);
        if (targetTypeFilter) params.set('targetType', targetTypeFilter);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (fromDate) params.set('from', fromDate);
        if (toDate) params.set('to', toDate);

        const response = await fetch(`/api/admin/logs?${params.toString()}`);
        const data = await response.json();
        if (!cancelled && response.ok) {
          setLogs(data.logs || []);
          setTotalPages(data.pagination?.totalPages || 1);
          setTotal(data.pagination?.total || 0);
        }
      } catch (error) {
        console.error('Fetch logs error:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, actionFilter, targetTypeFilter, searchQuery, fromDate, toDate]);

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

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-purple-600" />
            Immutable Audit Logs ({total})
          </h2>
          <p className="text-gray-500 text-sm">
            Append-only security record of administrative actions across RePlate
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
            placeholder="Admin, email, or target ID..."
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
            <p className="text-sm">No audit logs match these filters.</p>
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
                        <p className="text-xs text-gray-600">
                          By: {log.admin.name} ({log.admin.email})
                        </p>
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
