// Admin Dashboard Component
'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Shield, 
  Store, 
  ShoppingBag, 
  Users, 
  Mail,
  Phone,
  Check,
  X,
  Loader2,
  AlertCircle,
  Clock,
  DollarSign,
  TrendingUp,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  FileText,
  User as UserIcon
} from 'lucide-react';
import Link from 'next/link';
import { UserDetailsModal } from '@/presentation/components/features/admin/UserDetailsModal';

type Tab = 'stats' | 'pending' | 'changes' | 'orders';

interface Stats {
  totalUsers: number;
  totalRestaurants: number;
  pendingApprovals: number;
  totalOrders: number;
  totalRevenue: number;
  adminJurisdiction: string[];
  uncoveredRegions: string[];
}

interface PendingRestaurant {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  owner: { id: string; name: string; email: string };
  _count: { menuItems: number };
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  isRescueOrder: boolean;
  customer: { id: string; name: string; email: string };
  restaurant: { id: string; name: string };
  items: { name: string; quantity: number; totalPrice: number }[];
}

interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  createdAt: string;
}

interface Restaurant {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  owner: { name: string; email: string };
}

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'stats', label: 'Overview', icon: <TrendingUp className="w-5 h-5" /> },
  { id: 'pending', label: 'New Restaurants', icon: <Clock className="w-5 h-5" /> },
  { id: 'changes', label: 'Change Requests', icon: <FileText className="w-5 h-5" /> },
  { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-5 h-5" /> },
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('stats');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  
  // Global search states
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchResults, setGlobalSearchResults] = useState<{users: Array<{id: string; name: string; email: string}>, restaurants: Array<{id: string; name: string}>, orders: Array<{id: string; status: string; total: number}>}>({users: [], restaurants: [], orders: []});
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);

  // Modification requests state
  const [modRequests, setModRequests] = useState<any[]>([]);
  const [modLoading, setModLoading] = useState(false);
  
  // Data states
  const [stats, setStats] = useState<Stats | null>(null);
  const [pendingRestaurants, setPendingRestaurants] = useState<PendingRestaurant[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch data based on active tab
  const fetchData = useCallback(async (tab: Tab) => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(`/api/admin?tab=${tab}`);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch data');
      }

      switch (tab) {
        case 'stats':
          setStats(data.stats);
          break;
        case 'pending':
          setPendingRestaurants(data.pendingRestaurants || []);
          break;
        case 'orders':
          setOrders(data.orders || []);
          break;
        case 'changes':
          try {
            setModLoading(true);
            const reqRes = await fetch('/api/admin/modification-requests');
            const reqData = await reqRes.json();
            if (reqRes.ok) setModRequests(reqData.requests || []);
          } finally {
            setModLoading(false);
          }
          break;
      }
    } catch (err) {
      console.error('Fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(activeTab);
  }, [activeTab, fetchData]);

  // Handle admin actions
  const handleAction = async (action: string, id: string) => {
    setActionLoading(id);
    
    try {
      const response = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Action failed');
      }

      // Refresh current tab data
      fetchData(activeTab);
      
    } catch (err) {
      console.error('Action error:', err);
      alert(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionLoading(null);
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

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-16 z-40">
        <div className="container mx-auto px-4">
          <div className="flex items-center gap-4 py-4">
            <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-orange-500 rounded-xl flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">Admin Control Panel</h1>
              <p className="text-sm text-gray-500">Manage restaurants, orders, and users</p>
            </div>
          </div>

          {/* Global Search Bar */}
          <div className="relative flex-1 max-w-md mx-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={globalSearchQuery}
              onChange={async (e) => {
                const query = e.target.value;
                setGlobalSearchQuery(query);
                if (query.length >= 2) {
                  setIsSearching(true);
                  setShowSearchResults(true);
                  try {
                    const res = await fetch(`/api/admin/search?q=${encodeURIComponent(query)}`);
                    const data = await res.json();
                    if (res.ok) setGlobalSearchResults(data.results);
                  } catch (err) { console.error(err); }
                  setIsSearching(false);
                } else {
                  setShowSearchResults(false);
                }
              }}
              onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
              placeholder="Search users, restaurants, orders..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-transparent"
            />
            {/* Search Results Dropdown */}
            {showSearchResults && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-gray-100 max-h-96 overflow-y-auto z-50">
                {isSearching ? (
                  <div className="p-4 text-center"><Loader2 className="w-5 h-5 animate-spin mx-auto" /></div>
                ) : (
                  <>
                    {globalSearchResults.users?.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-xs font-semibold text-gray-500">USERS</p>
                        {globalSearchResults.users.map((u) => (
                          <div key={u.id} className="p-2 hover:bg-gray-50 rounded-lg cursor-pointer" onClick={async () => { setShowSearchResults(false); try { const res = await fetch(`/api/admin/users/${u.id}`); const data = await res.json(); if (res.ok) { setSelectedUser(data.user); setShowUserModal(true); } } catch (err) { console.error(err); } }}>
                            <p className="font-medium text-sm">{u.name}</p>
                            <p className="text-xs text-gray-500">{u.email}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {globalSearchResults.restaurants?.length > 0 && (
                      <div className="p-2 border-t">
                        <p className="px-2 py-1 text-xs font-semibold text-gray-500">RESTAURANTS</p>
                        {globalSearchResults.restaurants.map((r) => (
                          <div key={r.id} className="p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                            <p className="font-medium text-sm">{r.name}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {globalSearchResults.orders?.length > 0 && (
                      <div className="p-2 border-t">
                        <p className="px-2 py-1 text-xs font-semibold text-gray-500">ORDERS</p>
                        {globalSearchResults.orders.map((o) => (
                          <div key={o.id} className="p-2 hover:bg-gray-50 rounded-lg cursor-pointer">
                            <p className="font-medium text-sm font-mono">#{o.id.slice(0,8)}</p>
                            <p className="text-xs text-gray-500">{o.status} • ₺{o.total}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    {!globalSearchResults.users?.length && !globalSearchResults.restaurants?.length && !globalSearchResults.orders?.length && (
                      <div className="p-4 text-center text-gray-500 text-sm">No results found</div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Quick Links */}
          <div className="flex items-center gap-2">
            <Link href="/admin/support" className="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-600 rounded-xl hover:bg-blue-100">
              <MessageSquare className="w-4 h-4" /> Support
            </Link>
            <Link href="/admin/logs" className="flex items-center gap-2 px-3 py-2 bg-purple-50 text-purple-600 rounded-xl hover:bg-purple-100">
              <FileText className="w-4 h-4" /> Logs
            </Link>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 -mb-px overflow-x-auto">
            {TABS.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 font-medium text-sm border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-red-500 text-red-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                {tab.icon}
                {tab.label}
                {tab.id === 'pending' && pendingRestaurants.length > 0 && (
                  <span className="px-2 py-0.5 bg-red-100 text-red-600 text-xs rounded-full">
                    {pendingRestaurants.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="container mx-auto px-4 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-red-500 animate-spin" />
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
            <p className="text-red-700">{error}</p>
            <button 
              onClick={() => fetchData(activeTab)}
              className="mt-4 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600"
            >
              Retry
            </button>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              {/* Stats Tab */}
              {activeTab === 'stats' && stats && (
                <div className="space-y-6">
                  {/* Support Agent Focus Card - Always visible */}
                  <div className="bg-gradient-to-br from-red-500 to-orange-500 rounded-2xl p-6 text-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-white/80 text-sm">Action Required</p>
                        <p className="text-4xl font-bold">{stats.pendingApprovals}</p>
                        <p className="text-white/80 text-sm mt-1">Pending Restaurant Approvals</p>
                      </div>
                      <div className="p-4 bg-white/20 rounded-2xl">
                        <Clock className="w-8 h-8 text-white" />
                      </div>
                    </div>
                    {stats.pendingApprovals > 0 && (
                      <button 
                        onClick={() => setActiveTab('pending')}
                        className="mt-4 w-full py-2 bg-white/20 hover:bg-white/30 rounded-xl text-sm font-medium transition-colors"
                      >
                        Review Pending Requests →
                      </button>
                    )}
                  </div>

                  {/* Regional Dashboard Info */}
                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-6">
                    <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                      <Store className="w-5 h-5 text-red-500" />
                      Your Active Regions
                    </h3>
                    
                    {stats.adminJurisdiction && stats.adminJurisdiction.length > 0 ? (
                      <div className="flex flex-wrap gap-2 mb-4">
                        {stats.adminJurisdiction.map(region => (
                          <span key={region} className="px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium border border-blue-100 flex items-center gap-1">
                            <Check className="w-3 h-3" /> {region}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="mb-4 p-3 bg-purple-50 rounded-lg border border-purple-100 flex items-start gap-2">
                        <Shield className="w-5 h-5 text-purple-500 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-semibold text-purple-900">Global Admin Access</p>
                          <p className="text-xs text-purple-700">You are viewing data for all regions.</p>
                        </div>
                      </div>
                    )}

                    {stats.uncoveredRegions && stats.uncoveredRegions.length > 0 && (
                      <div className="mt-4 p-4 bg-orange-50 border border-orange-200 rounded-xl">
                        <div className="flex items-start gap-3">
                          <AlertCircle className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-bold text-orange-900 mb-1">Unassigned Regions Detected</p>
                            <p className="text-sm text-orange-700 mb-2">
                              The following regions have active restaurants but no dedicated admin. You are currently overseeing these as fallback.
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {stats.uncoveredRegions.map(region => (
                                <span key={region} className="px-2 py-1 bg-white text-orange-800 rounded text-xs font-medium border border-orange-200 shadow-sm">
                                  {region}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* High-level stats */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-gray-500">Total Users</p>
                            <p className="text-3xl font-bold text-gray-900">{stats.totalUsers}</p>
                          </div>
                          <div className="p-3 bg-blue-100 rounded-xl">
                            <Users className="w-6 h-6 text-blue-600" />
                          </div>
                        </div>
                      </div>
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-gray-500">Total Restaurants</p>
                            <p className="text-3xl font-bold text-gray-900">{stats.totalRestaurants}</p>
                          </div>
                          <div className="p-3 bg-orange-100 rounded-xl">
                            <Store className="w-6 h-6 text-orange-600" />
                          </div>
                        </div>
                      </div>
                      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm text-gray-500">Total Orders</p>
                            <p className="text-3xl font-bold text-gray-900">{stats.totalOrders}</p>
                          </div>
                          <div className="p-3 bg-purple-100 rounded-xl">
                            <ShoppingBag className="w-6 h-6 text-purple-600" />
                          </div>
                        </div>
                      </div>
                      {/* Revenue Card */}
                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-sm text-gray-500">Total Revenue</p>
                              <p className="text-3xl font-bold text-green-600">₺{stats.totalRevenue.toFixed(0)}</p>
                            </div>
                            <div className="p-3 bg-green-100 rounded-xl">
                              <DollarSign className="w-6 h-6 text-green-600" />
                            </div>
                          </div>
                        </div>
                    </div>

                  {/* Support Agent Info - shown when high-level stats are hidden */}

                </div>
              )}

              {/* Pending Requests Tab */}
              {activeTab === 'pending' && (
                <div className="space-y-4">
                  <h2 className="text-xl font-bold text-gray-900">
                    Pending Restaurant Approvals ({pendingRestaurants.length})
                  </h2>
                  
                  {pendingRestaurants.length === 0 ? (
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                      <Check className="w-12 h-12 text-green-500 mx-auto mb-4" />
                      <p className="text-gray-500">No pending approvals</p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {pendingRestaurants.map(restaurant => (
                        <div 
                          key={restaurant.id}
                          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-2">
                                <div className="w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center">
                                  <Store className="w-6 h-6 text-orange-600" />
                                </div>
                                <div>
                                  <h3 className="font-bold text-gray-900">{restaurant.name}</h3>
                                  <p className="text-sm text-gray-500">
                                    Owner: {restaurant.owner.name} ({restaurant.owner.email})
                                  </p>
                                </div>
                              </div>
                              <p className="text-gray-600 text-sm mb-3">
                                {restaurant.description || 'No description provided'}
                              </p>
                              <div className="flex items-center gap-4 text-sm text-gray-500">
                                <span>Menu Items: {restaurant._count.menuItems}</span>
                                <span>Applied: {new Date(restaurant.createdAt).toLocaleDateString()}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => handleAction('approve_restaurant', restaurant.id)}
                                disabled={actionLoading === restaurant.id}
                                className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-xl font-medium hover:bg-green-600 disabled:opacity-50"
                              >
                                {actionLoading === restaurant.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Check className="w-4 h-4" />
                                )}
                                Approve
                              </motion.button>
                              <motion.button
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                onClick={() => handleAction('reject_restaurant', restaurant.id)}
                                disabled={actionLoading === restaurant.id}
                                className="flex items-center gap-2 px-4 py-2 bg-red-500 text-white rounded-xl font-medium hover:bg-red-600 disabled:opacity-50"
                              >
                                <X className="w-4 h-4" />
                                Reject
                              </motion.button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Orders Tab */}
              {activeTab === 'orders' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-gray-900">
                      All Orders ({orders.length})
                    </h2>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        placeholder="Search orders..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10 pr-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-red-500"
                      />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-100">
                          <tr>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Order #</th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Customer</th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Restaurant</th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Total</th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                            <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                            <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {orders
                            .filter(order => 
                              order.orderNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              order.customer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              order.restaurant.name.toLowerCase().includes(searchQuery.toLowerCase())
                            )
                            .map(order => (
                              <tr key={order.id} className="hover:bg-gray-50">
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-sm font-medium">
                                      #{order.orderNumber.slice(0, 10)}
                                    </span>
                                    {order.isRescueOrder && (
                                      <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                                        Rescue
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4">
                                  <div>
                                    <p className="font-medium text-gray-900">{order.customer.name}</p>
                                    <p className="text-xs text-gray-500">{order.customer.email}</p>
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-sm text-gray-600">
                                  {order.restaurant.name}
                                </td>
                                <td className="px-6 py-4 font-semibold">
                                  ₺{order.total.toFixed(2)}
                                </td>
                                <td className="px-6 py-4">
                                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(order.status)}`}>
                                    {order.status.replace(/_/g, ' ')}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-sm text-gray-500">
                                  {new Date(order.createdAt).toLocaleString()}
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <div className="flex items-center gap-2 justify-end">
                                    {order.status !== 'CANCELLED' && order.status !== 'DELIVERED' && (
                                      <button
                                        onClick={() => handleAction('cancel_order', order.id)}
                                        disabled={actionLoading === order.id}
                                        className="text-red-600 hover:text-red-700 text-sm font-medium disabled:opacity-50"
                                      >
                                        {actionLoading === order.id ? 'Cancelling...' : 'Cancel'}
                                      </button>
                                    )}
                                    {(order.status === 'CANCELLED' || order.status === 'DELIVERED') && (
                                      <button
                                        onClick={() => handleAction('refund_order', order.id)}
                                        disabled={actionLoading === order.id}
                                        className="px-3 py-1 bg-amber-50 text-amber-700 border border-amber-200 rounded-lg text-sm font-medium hover:bg-amber-100 disabled:opacity-50"
                                      >
                                        {actionLoading === order.id ? 'Processing...' : '💰 Refund'}
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                      
                      {orders.length === 0 && (
                        <div className="p-12 text-center text-gray-500">
                          No orders found
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Changes Tab */}
              {activeTab === 'changes' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold text-gray-900">Restaurant Modification Requests</h2>
                  </div>

                  {modLoading ? (
                    <div className="flex justify-center p-12">
                      <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
                    </div>
                  ) : modRequests.length === 0 ? (
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-12 text-center">
                      <Check className="w-12 h-12 text-green-500 mx-auto mb-4" />
                      <p className="text-gray-500 font-medium text-lg">All caught up!</p>
                      <p className="text-gray-400">No pending modification requests.</p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {modRequests.map((request) => (
                        <div key={request.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                          <div className="flex flex-col md:flex-row gap-6">
                            {/* Request Info */}
                            <div className="flex-1">
                              <div className="flex items-center gap-3 mb-3">
                                <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                                  request.status === 'PENDING' ? 'bg-blue-100 text-blue-700' :
                                  request.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                  request.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                  'bg-orange-100 text-orange-700'
                                }`}>
                                  {request.status.replace('_', ' ')}
                                </span>
                                <span className="text-xs text-gray-500">
                                  {new Date(request.createdAt).toLocaleString()}
                                </span>
                                {request.assignedAdminId && (
                                  <span className="flex items-center gap-1 text-xs font-medium text-indigo-600 bg-indigo-50 px-2 py-1 rounded-full">
                                    <UserIcon className="w-3 h-3" />
                                    Claimed by Admin
                                  </span>
                                )}
                              </div>
                              
                              <h3 className="font-bold text-gray-900 text-lg mb-1">{request.restaurant.name}</h3>
                              <p className="text-sm text-gray-500 mb-4">Request Type: <span className="font-medium text-gray-700">{request.type.replace('_', ' ')}</span></p>

                              {/* Diff View */}
                              <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                                <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3">Proposed Changes</h4>
                                <div className="space-y-3">
                                  {Object.entries(request.data as Record<string, any>).map(([key, value]) => {
                                    if (key === 'address' && typeof value === 'object') {
                                      const oldAddr = (request.originalData as any)?.[key] || {};
                                      return Object.entries(value).map(([addrKey, addrVal]) => {
                                        const oldVal = oldAddr[addrKey];
                                        if (oldVal === addrVal || (!oldVal && !addrVal)) return null;
                                        return (
                                          <div key={`addr-${addrKey}`} className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
                                            <span className="font-medium text-gray-700 w-32 capitalize">Address {addrKey}:</span>
                                            <div className="flex-1 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                                              <span className="line-through text-red-500/70 bg-red-50 px-2 py-1 rounded truncate max-w-xs">{oldVal || '(empty)'}</span>
                                              <span className="hidden sm:inline text-gray-400">→</span>
                                              <span className="text-green-700 bg-green-50 px-2 py-1 rounded truncate max-w-xs">{String(addrVal)}</span>
                                            </div>
                                          </div>
                                        );
                                      });
                                    }
                                    
                                    const oldVal = (request.originalData as any)?.[key];
                                    if (oldVal === value || (key === 'operatingHours')) return null; // Simplify view

                                    return (
                                      <div key={key} className="flex flex-col sm:flex-row sm:items-center gap-2 text-sm">
                                        <span className="font-medium text-gray-700 w-32 capitalize">{key.replace(/([A-Z])/g, ' $1')}:</span>
                                        <div className="flex-1 flex flex-col sm:flex-row items-start sm:items-center gap-2">
                                          <span className="line-through text-red-500/70 bg-red-50 px-2 py-1 rounded truncate max-w-xs">{String(oldVal || '(empty)')}</span>
                                          <span className="hidden sm:inline text-gray-400">→</span>
                                          <span className="text-green-700 bg-green-50 px-2 py-1 rounded truncate max-w-xs">{String(value)}</span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-col gap-2 min-w-[160px] justify-center md:justify-start pt-2 border-t md:border-t-0 md:border-l border-gray-100 md:pl-6">
                              {!request.assignedAdminId ? (
                                <button
                                  onClick={async () => {
                                    try {
                                      setModLoading(true);
                                      const res = await fetch(`/api/admin/modification-requests/${request.id}`, {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ action: 'CLAIM' })
                                      });
                                      if (res.ok) fetchData('changes');
                                    } finally {
                                      setModLoading(false);
                                    }
                                  }}
                                  className="w-full px-4 py-2 bg-indigo-50 text-indigo-700 font-medium rounded-xl hover:bg-indigo-100 transition-colors flex items-center justify-center gap-2"
                                >
                                  <UserIcon className="w-4 h-4" />
                                  Claim Request
                                </button>
                              ) : (
                                <>
                                  <button
                                    onClick={async () => {
                                      if (confirm('Approve these changes?')) {
                                        try {
                                          setModLoading(true);
                                          const res = await fetch(`/api/admin/modification-requests/${request.id}`, {
                                            method: 'PATCH',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ action: 'APPROVE' })
                                          });
                                          if (res.ok) fetchData('changes');
                                        } finally {
                                          setModLoading(false);
                                        }
                                      }
                                    }}
                                    className="w-full px-4 py-2 bg-green-500 text-white font-medium rounded-xl hover:bg-green-600 transition-colors flex items-center justify-center gap-2"
                                  >
                                    <Check className="w-4 h-4" /> Approve
                                  </button>
                                  
                                  <button
                                    onClick={async () => {
                                      const reason = prompt('Reason for rejection:');
                                      if (reason !== null) {
                                        try {
                                          setModLoading(true);
                                          const res = await fetch(`/api/admin/modification-requests/${request.id}`, {
                                            method: 'PATCH',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ action: 'REJECT', adminNote: reason })
                                          });
                                          if (res.ok) fetchData('changes');
                                        } finally {
                                          setModLoading(false);
                                        }
                                      }
                                    }}
                                    className="w-full px-4 py-2 bg-red-50 text-red-600 font-medium rounded-xl hover:bg-red-100 transition-colors flex items-center justify-center gap-2"
                                  >
                                    <X className="w-4 h-4" /> Reject
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {showUserModal && selectedUser && (
        <UserDetailsModal
          userId={selectedUser.id}
          isOpen={showUserModal}
          onClose={() => setShowUserModal(false)}
        />
      )}
    </div>
  );
}
