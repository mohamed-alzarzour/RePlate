// User Details Modal Component for Admin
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
  ExternalLink
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { OrderDetailModal } from '@/presentation/components/features/admin/OrderDetailModal';

interface UserDetails {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  role: string;
  emailVerified: boolean;
  isActive: boolean;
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
}

export function UserDetailsModal({ userId, isOpen, onClose, onStartChat }: UserDetailsModalProps) {
  const [user, setUser] = useState<UserDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'orders' | 'support'>('profile');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && userId) {
      fetchUserDetails();
    }
  }, [isOpen, userId]);

  const fetchUserDetails = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users/${userId}`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to load user');
      }
      
      setUser(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user details');
    } finally {
      setIsLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'DELIVERED': return 'bg-green-100 text-green-700';
      case 'CANCELLED': return 'bg-red-100 text-red-700';
      case 'PENDING': return 'bg-yellow-100 text-yellow-700';
      case 'PREPARING': return 'bg-blue-100 text-blue-700';
      default: return 'bg-gray-100 text-gray-700';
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
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            className="bg-white rounded-2xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b">
              <h2 className="text-xl font-bold text-gray-900">User Details</h2>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="overflow-y-auto max-h-[calc(90vh-80px)]">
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
                  {/* User Header Card */}
                  <div className="p-6 bg-gradient-to-br from-gray-50 to-white border-b">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                          {user.avatar ? (
                            <Image src={user.avatar} alt={user.name} width={64} height={64} className="w-full h-full rounded-full object-cover" unoptimized />
                          ) : (
                            <User className="w-8 h-8 text-green-600" />
                          )}
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-gray-900">{user.name}</h3>
                          <p className="text-gray-500 flex items-center gap-1">
                            <Mail className="w-4 h-4" />
                            {user.email}
                          </p>
                          {user.phone && (
                            <p className="text-gray-500 flex items-center gap-1">
                              <Phone className="w-4 h-4" />
                              {user.phone}
                            </p>
                          )}
                        </div>
                      </div>
                      
                      {/* Status Badges */}
                      <div className="flex flex-col gap-2">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          user.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}>
                          {user.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium capitalize">
                          {user.role.toLowerCase().replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-4 mt-6">
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                          <ShoppingBag className="w-4 h-4" />
                          Total Orders
                        </div>
                        <p className="text-2xl font-bold text-gray-900">{user.stats.totalOrders}</p>
                      </div>
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                          <CheckCircle className="w-4 h-4" />
                          Completed
                        </div>
                        <p className="text-2xl font-bold text-green-600">{user.stats.completedOrders}</p>
                      </div>
                      <div className="bg-white rounded-xl p-4 border shadow-sm">
                        <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                          <DollarSign className="w-4 h-4" />
                          Total Spent
                        </div>
                        <p className="text-2xl font-bold text-gray-900">₺{user.stats.totalSpent.toFixed(2)}</p>
                      </div>
                    </div>

                    {/* Start Chat Button */}
                    {onStartChat && (
                      <button
                        onClick={() => onStartChat(user.id)}
                        className="mt-4 w-full flex items-center justify-center gap-2 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors"
                      >
                        <MessageSquare className="w-5 h-5" />
                        Start Support Chat
                      </button>
                    )}
                  </div>

                  {/* Tabs */}
                  <div className="flex border-b">
                    {(['profile', 'orders', 'support'] as const).map((tab) => (
                      <button
                        key={tab}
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

                  {/* Tab Content */}
                  <div className="p-6">
                    {activeTab === 'profile' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <p className="text-sm text-gray-500">Joined</p>
                            <p className="font-medium flex items-center gap-1">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              {new Date(user.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <div>
                            <p className="text-sm text-gray-500">Last Login</p>
                            <p className="font-medium flex items-center gap-1">
                              <Clock className="w-4 h-4 text-gray-400" />
                              {user.lastLoginAt 
                                ? new Date(user.lastLoginAt).toLocaleDateString()
                                : 'Never'}
                            </p>
                          </div>
                        </div>

                        {/* Addresses */}
                        <div className="mt-6">
                          <h4 className="font-semibold text-gray-900 mb-3">Saved Addresses</h4>
                          {user.addresses.length === 0 ? (
                            <p className="text-gray-500 text-sm">No saved addresses</p>
                          ) : (
                            <div className="space-y-2">
                              {user.addresses.map((addr) => (
                                <div key={addr.id} className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg">
                                  <MapPin className="w-4 h-4 text-gray-400 mt-0.5" />
                                  <div>
                                    <p className="font-medium text-sm">
                                      {addr.label || 'Address'}
                                      {addr.isDefault && (
                                        <span className="ml-2 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                                          Default
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-gray-500 text-sm">{addr.street}, {addr.city}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {activeTab === 'orders' && (
                      <div className="space-y-3">
                        {user.orders.length === 0 ? (
                          <p className="text-center text-gray-500 py-8">No orders yet</p>
                        ) : (
                          user.orders.map((order) => (
                            <button 
                              key={order.id} 
                              onClick={() => setSelectedOrderId(order.id)}
                              className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-blue-50 transition-colors rounded-lg border border-transparent hover:border-blue-100 text-left"
                            >
                              <div>
                                <p className="font-mono font-medium text-sm">#{order.orderNumber.slice(0, 10)}</p>
                                <p className="text-gray-500 text-sm">
                                  {order.restaurant?.name || 'Unknown'} • {new Date(order.createdAt).toLocaleDateString()}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(order.status)}`}>
                                  {order.status}
                                </span>
                                <span className="font-semibold text-gray-900">₺{order.total.toFixed(2)}</span>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {activeTab === 'support' && (
                      <div className="space-y-3">
                        {user.supportTickets.length === 0 ? (
                          <p className="text-center text-gray-500 py-8">No support tickets</p>
                        ) : (
                          user.supportTickets.map((ticket) => (
                            <Link 
                              key={ticket.id} 
                              href={`/admin/support?ticket=${ticket.id}`}
                              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                            >
                              <div>
                                <p className="font-medium text-sm">{ticket.subject}</p>
                                <p className="text-gray-500 text-sm">
                                  {new Date(ticket.createdAt).toLocaleDateString()}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  ticket.status === 'OPEN' ? 'bg-yellow-100 text-yellow-700' :
                                  ticket.status === 'RESOLVED' ? 'bg-green-100 text-green-700' :
                                  'bg-gray-100 text-gray-700'
                                }`}>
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

      <OrderDetailModal 
        orderId={selectedOrderId!} 
        isOpen={!!selectedOrderId} 
        onClose={() => setSelectedOrderId(null)} 
      />
    </>
  );
}
