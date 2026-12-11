// User Details Modal Component for Admin - Inspect, Ban/Unban, and Role Management
'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Loader2,
  User,
  Mail,
  Phone,
  Calendar,
  ShoppingBag,
  DollarSign,
  MapPin,
  MessageSquare,
  AlertCircle,
  CheckCircle,
  Clock,
  ExternalLink,
  Ban,
  ShieldCheck,
  LogOut,
  MailCheck,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';
import {
  BanUserModal,
  type BanDurationChoice,
} from '@/presentation/components/features/admin/BanUserModal';

interface UserDetails {
  id: string;
  name: string;
  surname?: string | null;
  email: string;
  phone: string | null;
  avatar: string | null;
  role: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'COURIER' | 'ADMIN';
  employeeNumber?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  adminJurisdiction?: string[];
  emailVerified: boolean;
  isActive: boolean;
  bannedAt?: string | null;
  banExpiresAt?: string | null;
  banReason?: string | null;
  bannedByAdmin?: {
    id: string;
    name: string;
    email: string;
    employeeNumber: string | null;
  } | null;
  createdAt: string;
  lastLoginAt: string | null;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    total: number;
    createdAt: string;
    isRescueOrder: boolean;
    restaurant: { id: string; name: string; slug: string } | null;
  }>;
  addresses: Array<{
    id: string;
    label: string | null;
    street: string;
    city: string;
    isDefault: boolean;
  }>;
  supportTickets: Array<{
    id: string;
    subject: string;
    status: string;
    createdAt: string;
  }>;
  stats: {
    totalOrders: number;
    completedOrders: number;
    totalSpent: number;
  };
}

interface UserDetailsModalProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  onStartChat?: (userId: string) => void;
  onUpdated?: () => void;
  readOnly?: boolean;
}

export function UserDetailsModal({
  userId,
  isOpen,
  onClose,
  onStartChat,
  onUpdated,
  readOnly = false,
}: UserDetailsModalProps) {
  const [user, setUser] = useState<UserDetails | null>(null);
  const [callerIsGlobalAdmin, setCallerIsGlobalAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'support'>('profile');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [banModalOpen, setBanModalOpen] = useState(false);

  useEffect(() => {
    if (!isOpen || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`);
        const data = await response.json();
        if (cancelled) return;
        if (!response.ok) throw new Error(data.error || 'Failed to load user');
        setUser(data.user);
        setCallerIsGlobalAdmin(Boolean(data.callerIsGlobalAdmin));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load user details');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, userId]);

  const handlePatchUser = async (payload: {
    isActive?: boolean;
    role?: UserDetails['role'];
    emailVerified?: boolean;
    forceSignOut?: boolean;
    banDuration?: BanDurationChoice;
    banExpiresAt?: string | null;
    reason?: string;
  }) => {
    if (!user) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed');
      setUser((prev) =>
        prev
          ? {
              ...prev,
              isActive: data.user.isActive,
              role: data.user.role,
              emailVerified: data.user.emailVerified,
              bannedAt: data.user.bannedAt ?? null,
              banExpiresAt: data.user.banExpiresAt ?? null,
              banReason: data.user.banReason ?? null,
              bannedByAdmin: data.user.bannedByAdmin ?? null,
            }
          : null
      );
      setBanModalOpen(false);
      setActionFeedback(
        payload.forceSignOut
          ? 'All active sessions revoked (force sign-out) and audit logged.'
          : 'User account updated and audit logged.'
      );
      onUpdated?.();
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setActionBusy(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'DELIVERED':
        return 'bg-green-100 text-green-700';
      case 'CANCELLED':
        return 'bg-red-100 text-red-700';
      case 'PENDING':
        return 'bg-yellow-100 text-yellow-700';
      case 'PREPARING':
        return 'bg-blue-100 text-blue-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b">
              <h2 className="text-lg font-bold text-gray-900">User Account &amp; Controls</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close user modal"
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto max-h-[calc(90vh-70px)]">
              {isLoading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 text-green-500 animate-spin" />
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center py-12 text-red-500">
                  <AlertCircle className="w-8 h-8 mb-2" />
                  <p>{error}</p>
                </div>
              ) : user ? (
                <>
                  <div className="p-6 bg-gradient-to-br from-gray-50 to-white border-b space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center overflow-hidden">
                          {user.avatar ? (
                            <Image
                              src={user.avatar}
                              alt={user.name}
                              width={64}
                              height={64}
                              className="w-full h-full rounded-full object-cover"
                              unoptimized
                            />
                          ) : (
                            <User className="w-8 h-8 text-green-600" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-gray-900">{user.name}</h3>
                          <p className="text-sm text-gray-500 flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5" />
                            {user.email}
                          </p>
                          {user.phone && (
                            <p className="text-sm text-gray-500 flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5" />
                              {user.phone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {readOnly || callerIsGlobalAdmin ? (
                          <span className="px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold">
                            Global Oversight · View Only
                          </span>
                        ) : user.role === 'ADMIN' ? (
                          <span className="px-3 py-1.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold">
                            ADMIN · Managed by Super Admin Only
                          </span>
                        ) : (
                          <>
                            <select
                              aria-label="User role"
                              value={user.role}
                              disabled={actionBusy}
                              onChange={(e) => {
                                const nextRole = e.target.value as UserDetails['role'];
                                if (nextRole === user.role) return;
                                if (user.role === 'COURIER' && nextRole === 'CUSTOMER') {
                                  const reason = prompt(
                                    `Reason for suspending courier access for ${user.name} (this message will appear in their "Become a Courier" page):`
                                  );
                                  if (reason === null) return;
                                  void handlePatchUser({
                                    role: nextRole,
                                    reason: reason.trim() || undefined,
                                  });
                                } else if (confirm(`Change ${user.name}'s role to ${nextRole}?`)) {
                                  void handlePatchUser({ role: nextRole });
                                }
                              }}
                              className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold bg-white"
                            >
                              <option value="CUSTOMER">CUSTOMER</option>
                              <option value="RESTAURANT_OWNER">RESTAURANT OWNER</option>
                              <option value="COURIER">COURIER</option>
                              {callerIsGlobalAdmin && <option value="ADMIN">ADMIN</option>}
                            </select>

                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => {
                                const nextVerified = !user.emailVerified;
                                if (
                                  confirm(
                                    nextVerified
                                      ? `Manually verify email address for ${user.name}?`
                                      : `Mark email as unverified for ${user.name}?`
                                  )
                                ) {
                                  void handlePatchUser({ emailVerified: nextVerified });
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
                                user.emailVerified
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                              }`}
                            >
                              <MailCheck className="w-3.5 h-3.5" />
                              {user.emailVerified ? 'Email Verified' : 'Verify Email'}
                            </button>

                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => {
                                const reason = prompt(
                                  `Force sign-out all devices for ${user.name}? Optional reason:`
                                );
                                if (reason === null) return;
                                void handlePatchUser({
                                  forceSignOut: true,
                                  reason: reason.trim() || undefined,
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200 transition-colors disabled:opacity-50"
                            >
                              <LogOut className="w-3.5 h-3.5" /> Force Sign-Out
                            </button>

                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() => {
                                if (user.isActive) {
                                  setBanModalOpen(true);
                                } else {
                                  void handlePatchUser({ isActive: true });
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${
                                user.isActive
                                  ? 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
                                  : 'bg-green-600 text-white hover:bg-green-700'
                              }`}
                            >
                              {user.isActive ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" /> Ban Account
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" /> Reinstate
                                </>
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {!user.isActive && (
                      <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-1.5 text-xs text-red-900">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-red-800 inline-flex items-center gap-1.5">
                            <Ban className="w-4 h-4 text-red-600" />
                            Account Banned
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full font-bold bg-red-100 text-red-800 border border-red-200">
                            {user.banExpiresAt
                              ? `Temporary · Expires ${new Date(user.banExpiresAt).toLocaleString()}`
                              : 'Permanent Ban (Forever)'}
                          </span>
                        </div>
                        <p className="text-red-900">
                          <strong>Reason:</strong>{' '}
                          {user.banReason || 'No specific reason was recorded.'}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-red-700">
                          {user.bannedByAdmin && (
                            <span>
                              <strong>Banned by:</strong> {user.bannedByAdmin.name}
                              {user.bannedByAdmin.employeeNumber
                                ? ` (${user.bannedByAdmin.employeeNumber})`
                                : ''}
                            </span>
                          )}
                          {user.bannedAt && (
                            <span>
                              <strong>Banned on:</strong> {new Date(user.bannedAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {actionFeedback && (
                      <p className="text-xs font-medium text-blue-700 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                        {actionFeedback}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                          <ShoppingBag className="w-4 h-4" /> Total Orders
                        </div>
                        <p className="text-2xl font-bold text-gray-900">{user.stats.totalOrders}</p>
                      </div>
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                          <CheckCircle className="w-4 h-4" /> Completed
                        </div>
                        <p className="text-2xl font-bold text-green-600">
                          {user.stats.completedOrders}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-xs mb-1">
                          <DollarSign className="w-4 h-4" /> Total Spent
                        </div>
                        <p className="text-2xl font-bold text-gray-900">
                          ₺{user.stats.totalSpent.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    {onStartChat && !readOnly && !callerIsGlobalAdmin && (
                      <button
                        type="button"
                        onClick={() => onStartChat(user.id)}
                        className="w-full flex items-center justify-center gap-2 py-2.5 bg-green-600 text-white rounded-xl hover:bg-green-700 text-sm font-semibold"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Start Support Chat
                      </button>
                    )}
                  </div>

                  <div className="flex border-b">
                    {(['profile', 'orders', 'support'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={`flex-1 py-3 text-sm font-medium transition-colors ${
                          activeTab === tab
                            ? 'text-green-600 border-b-2 border-green-600'
                            : 'text-gray-500 hover:text-gray-900'
                        }`}
                      >
                        {tab.charAt(0).toUpperCase() + tab.slice(1)}
                      </button>
                    ))}
                  </div>

                  <div className="p-6">
                    {activeTab === 'profile' && (
                      <div className="space-y-4">
                        {user.role === 'ADMIN' && (
                          <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2 text-sm">
                            <p className="text-xs font-bold uppercase text-purple-800">
                              Administrator Staff Profile
                            </p>
                            <div className="grid sm:grid-cols-3 gap-3 text-xs">
                              <div>
                                <p className="text-gray-500">Employee #</p>
                                <p className="font-mono font-semibold text-gray-900">
                                  {user.employeeNumber || '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-gray-500">Department</p>
                                <p className="font-semibold text-gray-900">
                                  {user.department || '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-gray-500">Job Title</p>
                                <p className="font-semibold text-gray-900">
                                  {user.jobTitle || '—'}
                                </p>
                              </div>
                            </div>
                            <div className="pt-1">
                              <p className="text-xs text-gray-500 mb-1">Jurisdiction</p>
                              <div className="flex flex-wrap gap-1">
                                {!user.adminJurisdiction || user.adminJurisdiction.length === 0 ? (
                                  <span className="px-2 py-0.5 bg-purple-100 text-purple-800 rounded text-xs font-semibold">
                                    Global Super Admin (All World Cities)
                                  </span>
                                ) : (
                                  user.adminJurisdiction.map((c) => (
                                    <span
                                      key={c}
                                      className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-medium"
                                    >
                                      {c}
                                    </span>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          <div>
                            <p className="text-xs text-gray-500">Joined</p>
                            <p className="font-medium flex items-center gap-1">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              {new Date(user.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Last Login</p>
                            <p className="font-medium flex items-center gap-1">
                              <Clock className="w-4 h-4 text-gray-400" />
                              {user.lastLoginAt
                                ? new Date(user.lastLoginAt).toLocaleDateString()
                                : 'Never'}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4">
                          <h4 className="font-semibold text-gray-900 mb-3 text-sm">
                            Saved Addresses
                          </h4>
                          {user.addresses.length === 0 ? (
                            <p className="text-gray-500 text-sm">No saved addresses</p>
                          ) : (
                            <div className="space-y-2">
                              {user.addresses.map((addr) => (
                                <div
                                  key={addr.id}
                                  className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg text-sm"
                                >
                                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
                                  <div>
                                    <p className="font-medium">
                                      {addr.label || 'Address'}
                                      {addr.isDefault && (
                                        <span className="ml-2 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                          Default
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-gray-500 text-xs">
                                      {addr.street}, {addr.city}
                                    </p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {activeTab === 'orders' && (
                      <div className="space-y-2.5">
                        {user.orders.length === 0 ? (
                          <p className="text-center text-gray-500 py-8 text-sm">No orders yet</p>
                        ) : (
                          user.orders.map((order) => (
                            <button
                              key={order.id}
                              type="button"
                              onClick={() => setSelectedOrderId(order.id)}
                              className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-blue-50 transition-colors rounded-lg text-left"
                            >
                              <div>
                                <p className="font-mono font-medium text-sm">
                                  #{order.orderNumber.slice(0, 12)}
                                </p>
                                <p className="text-gray-500 text-xs">
                                  {order.restaurant?.name || 'Unknown'} •{' '}
                                  {new Date(order.createdAt).toLocaleDateString()}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(order.status)}`}
                                >
                                  {order.status}
                                </span>
                                <span className="font-semibold text-gray-900 text-sm">
                                  ₺{order.total.toFixed(2)}
                                </span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {activeTab === 'support' && (
                      <div className="space-y-2.5">
                        {user.supportTickets.length === 0 ? (
                          <p className="text-center text-gray-500 py-8 text-sm">
                            No support tickets
                          </p>
                        ) : (
                          user.supportTickets.map((ticket) => (
                            <Link
                              key={ticket.id}
                              href={`/admin/support?ticket=${encodeURIComponent(ticket.id)}`}
                              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                            >
                              <div>
                                <p className="font-medium text-sm">{ticket.subject}</p>
                                <p className="text-gray-500 text-xs">
                                  {new Date(ticket.createdAt).toLocaleDateString()}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-200 text-gray-700">
                                  {ticket.status}
                                </span>
                                <ExternalLink className="w-4 h-4 text-gray-400" />
                              </div>
                            </Link>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {selectedOrderId && (
        <OrderDetailModal
          orderId={selectedOrderId}
          isOpen={Boolean(selectedOrderId)}
          onClose={() => setSelectedOrderId(null)}
        />
      )}

      {user && (
        <BanUserModal
          userName={user.name}
          userEmail={user.email}
          isOpen={banModalOpen}
          isSubmitting={actionBusy}
          error={actionFeedback}
          onClose={() => setBanModalOpen(false)}
          onConfirm={(payload) =>
            handlePatchUser({
              isActive: false,
              banDuration: payload.banDuration,
              banExpiresAt: payload.banExpiresAt,
              reason: payload.reason,
            })
          }
        />
      )}
    </>
  );
}
