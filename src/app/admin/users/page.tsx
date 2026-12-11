// Dedicated Admin Users Directory - Global Read-Only Oversight & Strict Area-Scoped Management
'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  Search,
  Eye,
  Ban,
  ShieldCheck,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Crown,
  UserCog,
  MapPin,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { UserDetailsModal } from '@/presentation/components/features/admin/UserDetailsModal';
import {
  BanUserModal,
  type BanSubmission,
} from '@/presentation/components/features/admin/BanUserModal';

interface AdminUserRow {
  id: string;
  name: string;
  surname?: string | null;
  email: string;
  phone: string | null;
  employeeNumber?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  primaryCity?: string | null;
  adminJurisdiction?: string[];
  role: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'COURIER' | 'ADMIN';
  isActive: boolean;
  bannedAt?: string | null;
  banExpiresAt?: string | null;
  banReason?: string | null;
  bannedByAdmin?: { id: string; name: string; employeeNumber: string | null } | null;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  _count: { orders: number };
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [isReadOnlyOversight, setIsReadOnlyOversight] = useState(false);
  const [adminTier, setAdminTier] = useState<'GLOBAL' | 'REGION' | 'CITY'>('CITY');
  const [adminScopeRegion, setAdminScopeRegion] = useState<string | null>(null);
  const [directCities, setDirectCities] = useState<string[]>([]);
  const [scopeMode, setScopeMode] = useState<'region' | 'direct'>('region');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [banTarget, setBanTarget] = useState<AdminUserRow | null>(null);
  const [banError, setBanError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        tab: 'users',
        page: String(page),
        limit: '20',
        scope: scopeMode,
      });
      if (search.trim()) params.set('q', search.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (cityFilter.trim()) params.set('city', cityFilter.trim());

      const res = await fetch(`/api/admin?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load users');

      setUsers(data.users || []);
      setIsReadOnlyOversight(Boolean(data.isReadOnlyOversight));
      setAdminTier(data.adminTier || 'CITY');
      setAdminScopeRegion(data.adminScopeRegion ?? null);
      setDirectCities(data.directCities || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setIsLoading(false);
    }
  }, [page, scopeMode, search, roleFilter, statusFilter, cityFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchUsers();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchUsers]);

  const handleToggleBan = async (user: AdminUserRow) => {
    if (isReadOnlyOversight) return;
    if (user.isActive) {
      setBanError(null);
      setBanTarget(user);
      return;
    }
    setActionLoading(user.id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reinstate user');
      await fetchUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reinstate user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmBan = async (payload: BanSubmission) => {
    if (!banTarget) return;
    setActionLoading(banTarget.id);
    setBanError(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(banTarget.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: false,
          banDuration: payload.banDuration,
          banExpiresAt: payload.banExpiresAt,
          reason: payload.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to ban user');
      setBanTarget(null);
      await fetchUsers();
    } catch (err) {
      setBanError(err instanceof Error ? err.message : 'Failed to ban user');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-600" />
            Platform Users Directory
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {isReadOnlyOversight
              ? 'Global read-only directory across all customers, partners, couriers, and admins.'
              : adminTier === 'REGION'
                ? `Area-independent user directory for ${adminScopeRegion || 'your region'}.`
                : 'Strictly local user directory for your assigned city area.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {adminTier === 'REGION' && directCities.length > 0 && (
            <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setScopeMode('region');
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  scopeMode === 'region'
                    ? 'bg-indigo-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                All Region Cities
              </button>
              <button
                type="button"
                onClick={() => {
                  setScopeMode('direct');
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                  scopeMode === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                My Direct Cities ({directCities.length})
              </button>
            </div>
          )}

          {isReadOnlyOversight && (
            <Link
              href="/admin/users/admins"
              className="px-3.5 py-2 bg-purple-600 text-white rounded-xl text-xs font-semibold hover:bg-purple-700 inline-flex items-center gap-1.5 shadow-sm"
            >
              <UserCog className="w-4 h-4" />
              Manage Admin Staff
            </Link>
          )}

          <button
            type="button"
            onClick={() => void fetchUsers()}
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Global Oversight Read-Only Notice */}
      {isReadOnlyOversight && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-2xl text-xs text-purple-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-purple-600 shrink-0" />
            <span>
              <strong>Global Oversight · View &amp; Search Only:</strong> Regional and City Admins
              handle account bans and non-admin role switches within their independent areas. Manage
              administrators in{' '}
              <Link href="/admin/users/admins" className="underline font-semibold">
                Admin Staff
              </Link>
              .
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

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, phone, or employee #..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
          >
            <option value="">All Roles</option>
            <option value="CUSTOMER">Customers</option>
            <option value="RESTAURANT_OWNER">Restaurant Owners</option>
            <option value="COURIER">Couriers</option>
            {isReadOnlyOversight && <option value="ADMIN">Administrators</option>}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="banned">Banned / Inactive</option>
          </select>

          {(isReadOnlyOversight || adminTier === 'REGION') && (
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => {
                setCityFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Filter city (e.g. Karabük)..."
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm w-44 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          )}

          <span className="text-xs font-semibold text-gray-500 ml-auto">
            {total.toLocaleString()} users
          </span>
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-400">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <div className="py-16 text-center text-gray-500">
            <Users className="w-10 h-10 mx-auto mb-2 text-gray-300" />
            <p className="font-medium">No users match your current scope and filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left">User</th>
                  <th className="px-4 py-3 text-left">Role</th>
                  <th className="px-4 py-3 text-left">City / Area</th>
                  <th className="px-4 py-3 text-left">Orders</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50/80">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">
                        {u.name}
                        {u.employeeNumber && (
                          <span className="ml-1.5 px-1.5 py-0.5 bg-purple-50 text-purple-700 rounded font-mono text-[10px]">
                            {u.employeeNumber}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">{u.email}</p>
                      {u.phone && <p className="text-[11px] text-gray-400">{u.phone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.role === 'ADMIN'
                            ? 'bg-purple-100 text-purple-700'
                            : u.role === 'RESTAURANT_OWNER'
                              ? 'bg-orange-100 text-orange-700'
                              : u.role === 'COURIER'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {u.role.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {u.primaryCity ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 rounded-full">
                          <MapPin className="w-3 h-3 text-gray-400" />
                          {u.primaryCity}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-700">{u._count.orders}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          u.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {u.isActive
                          ? 'Active'
                          : u.banExpiresAt
                            ? `Banned until ${new Date(u.banExpiresAt).toLocaleDateString()}`
                            : 'Banned (Forever)'}
                      </span>
                      {!u.isActive && u.banReason && (
                        <p className="text-[11px] text-red-600 mt-0.5 max-w-[200px] truncate" title={u.banReason}>
                          {u.banReason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedUserId(u.id)}
                          className="px-2.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                        {!isReadOnlyOversight && u.role !== 'ADMIN' && (
                          <button
                            type="button"
                            disabled={actionLoading === u.id}
                            onClick={() => void handleToggleBan(u)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 ${
                              u.isActive
                                ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                                : 'bg-green-600 text-white hover:bg-green-700'
                            }`}
                          >
                            {u.isActive ? (
                              <>
                                <Ban className="w-3.5 h-3.5" /> Ban
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="w-3.5 h-3.5" /> Unban
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedUserId && (
        <UserDetailsModal
          userId={selectedUserId}
          isOpen={Boolean(selectedUserId)}
          onClose={() => setSelectedUserId(null)}
          onUpdated={() => void fetchUsers()}
          readOnly={isReadOnlyOversight}
        />
      )}

      {banTarget && (
        <BanUserModal
          userName={banTarget.name}
          userEmail={banTarget.email}
          isOpen={Boolean(banTarget)}
          isSubmitting={actionLoading === banTarget.id}
          error={banError}
          onClose={() => setBanTarget(null)}
          onConfirm={handleConfirmBan}
        />
      )}
    </div>
  );
}
