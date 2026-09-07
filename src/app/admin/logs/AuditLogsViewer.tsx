// Audit Logs Viewer Component
'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Shield, 
  Filter, 
  Clock, 
  User, 
  Ban, 
  DollarSign, 
  Store, 
  Settings,
  ChevronLeft,
  ChevronRight,
  Loader2
} from 'lucide-react';
import Link from 'next/link';

interface AuditLog {
  id: string;
  action: string;
  targetId: string;
  targetType: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
  admin: {
    id: string;
    name: string;
    email: string;
  };
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  USER_BANNED: <Ban className="w-4 h-4 text-red-500" />,
  USER_UNBANNED: <User className="w-4 h-4 text-green-500" />,
  ORDER_REFUNDED: <DollarSign className="w-4 h-4 text-orange-500" />,
  RESTAURANT_APPROVED: <Store className="w-4 h-4 text-green-500" />,
  RESTAURANT_SUSPENDED: <Store className="w-4 h-4 text-red-500" />,
  DEFAULT: <Settings className="w-4 h-4 text-gray-500" />,
};

const ACTION_COLORS: Record<string, string> = {
  USER_BANNED: 'bg-red-50 border-red-200',
  USER_UNBANNED: 'bg-green-50 border-green-200',
  ORDER_REFUNDED: 'bg-orange-50 border-orange-200',
  RESTAURANT_APPROVED: 'bg-green-50 border-green-200',
  RESTAURANT_SUSPENDED: 'bg-red-50 border-red-200',
  DEFAULT: 'bg-gray-50 border-gray-200',
};

export function AuditLogsViewer() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [actionFilter, setActionFilter] = useState<string>('');

  useEffect(() => {
    fetchLogs();
  }, [page, actionFilter]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' });
      if (actionFilter) params.set('action', actionFilter);
      
      const response = await fetch(`/api/admin/logs?${params}`);
      const data = await response.json();
      
      if (response.ok) {
        setLogs(data.logs);
        setTotalPages(data.pagination.totalPages);
      }
    } catch (error) {
      console.error('Fetch logs error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="p-2 hover:bg-gray-200 rounded-lg">
              <ChevronLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Shield className="w-6 h-6 text-purple-500" />
                Audit Logs
              </h1>
              <p className="text-gray-500 text-sm">Read-only history of admin actions</p>
            </div>
          </div>

          {/* Filter */}
          <select
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-purple-500"
          >
            <option value="">All Actions</option>
            <option value="USER_BANNED">User Banned</option>
            <option value="USER_UNBANNED">User Unbanned</option>
            <option value="ORDER_REFUNDED">Order Refunded</option>
            <option value="RESTAURANT_APPROVED">Restaurant Approved</option>
            <option value="RESTAURANT_SUSPENDED">Restaurant Suspended</option>
          </select>
        </div>

        {/* Logs Table */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-16 text-gray-500">
              <Shield className="w-12 h-12 mx-auto mb-4 text-gray-300" />
              <p>No audit logs found</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {logs.map((log, index) => (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.02 }}
                  className={`p-4 border-l-4 ${ACTION_COLORS[log.action] || ACTION_COLORS.DEFAULT}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-white rounded-lg shadow-sm">
                        {ACTION_ICONS[log.action] || ACTION_ICONS.DEFAULT}
                      </div>
                      <div>
                        <p className="font-medium text-gray-900">
                          {log.action.replace(/_/g, ' ')}
                        </p>
                        <p className="text-sm text-gray-500">
                          By: {log.admin.name} ({log.admin.email})
                        </p>
                        <p className="text-xs text-gray-400 mt-1">
                          Target: {log.targetType} ({log.targetId.slice(0, 8)}...)
                        </p>
                        {log.ipAddress && (
                          <p className="text-xs text-gray-400">IP: {log.ipAddress}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-sm text-gray-500">
                      <Clock className="w-4 h-4 inline mr-1" />
                      {new Date(log.createdAt).toLocaleString()}
                    </div>
                  </div>
                  {Object.keys(log.details).length > 0 && (
                    <div className="mt-2 p-2 bg-gray-50 rounded-lg text-xs font-mono text-gray-600">
                      {JSON.stringify(log.details, null, 2)}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between p-4 bg-gray-50 border-t border-gray-100">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="flex items-center gap-1 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg disabled:opacity-50"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <span className="text-sm text-gray-500">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="flex items-center gap-1 px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg disabled:opacity-50"
              >
                Next <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
