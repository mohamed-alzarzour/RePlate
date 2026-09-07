// Restaurant Overview Component with Real Analytics
'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  ShoppingBag, 
  Users, 
  Star,
  Leaf,
  Clock,
  Calendar,
  Loader2,
  AlertCircle
} from 'lucide-react';
import Link from 'next/link';

interface StatCardProps {
  title: string;
  value: string;
  subValue?: string;
  icon: React.ReactNode;
  color: string;
}

function StatCard({ title, value, subValue, icon, color }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6"
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-gray-500 mb-1">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
          {subValue && (
            <p className="text-sm text-gray-500 mt-1">{subValue}</p>
          )}
        </div>
        <div className={`p-3 rounded-xl ${color}`}>
          {icon}
        </div>
      </div>
    </motion.div>
  );
}

interface Analytics {
  stats: {
    orders: {
      total: number;
      today: number;
      week: number;
      pending: number;
      completed: number;
      rescue: number;
    };
    revenue: {
      total: number;
      today: number;
      week: number;
    };
    menu: {
      itemCount: number;
    };
    reviews: {
      average: number;
      count: number;
    };
  };
  recentOrders: {
    id: string;
    orderNumber: string;
    status: string;
    total: number;
    createdAt: string;
    isRescueOrder: boolean;
    items: { name: string; quantity: number }[];
  }[];
}

interface RestaurantOverviewProps {
  onNavigate?: (tab: 'orders' | 'menu' | 'settings') => void;
}

export function RestaurantOverview({ onNavigate }: RestaurantOverviewProps = {}) {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchAnalytics() {
      try {
        setIsLoading(true);
        const response = await fetch('/api/restaurant/analytics');
        const data = await response.json();
        
        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch analytics');
        }
        
        setAnalytics(data);
      } catch (err) {
        console.error('Analytics fetch error:', err);
        setError(err instanceof Error ? err.message : 'Failed to load analytics');
      } finally {
        setIsLoading(false);
      }
    }
    
    fetchAnalytics();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
        <p className="text-red-700">{error}</p>
      </div>
    );
  }

  const stats = analytics?.stats;
  const recentOrders = analytics?.recentOrders || [];

  return (
    <div className="space-y-6">
      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
          title="Total Revenue" 
          value={`₺${(stats?.revenue.total || 0).toFixed(2)}`}
          subValue={`Today: ₺${(stats?.revenue.today || 0).toFixed(2)}`}
          icon={<DollarSign className="w-6 h-6 text-green-600" />} 
          color="bg-green-100" 
        />
        <StatCard 
          title="Total Orders" 
          value={String(stats?.orders.total || 0)}
          subValue={`Today: ${stats?.orders.today || 0} | Pending: ${stats?.orders.pending || 0}`}
          icon={<ShoppingBag className="w-6 h-6 text-blue-600" />} 
          color="bg-blue-100" 
        />
        <StatCard 
          title="Menu Items" 
          value={String(stats?.menu.itemCount || 0)}
          subValue="Active items"
          icon={<Users className="w-6 h-6 text-purple-600" />} 
          color="bg-purple-100" 
        />
        <StatCard 
          title="Average Rating" 
          value={(stats?.reviews.average || 0).toFixed(1)}
          subValue={`${stats?.reviews.count || 0} reviews`}
          icon={<Star className="w-6 h-6 text-yellow-600" />} 
          color="bg-yellow-100" 
        />
      </div>

      {/* Rescue Stats Banner */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="bg-gradient-to-r from-green-500 to-emerald-600 rounded-2xl p-6 text-white"
      >
        <div className="flex items-center gap-3 mb-4">
          <Leaf className="w-8 h-8" />
          <h3 className="text-xl font-bold">Nightly Rescue Impact</h3>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="text-green-100 text-sm">Rescue Orders</p>
            <p className="text-3xl font-bold">{stats?.orders.rescue || 0}</p>
          </div>
          <div>
            <p className="text-green-100 text-sm">This Week Orders</p>
            <p className="text-3xl font-bold">{stats?.orders.week || 0}</p>
          </div>
          <div>
            <p className="text-green-100 text-sm">Completed Orders</p>
            <p className="text-3xl font-bold">{stats?.orders.completed || 0}</p>
          </div>
          <div>
            <p className="text-green-100 text-sm">Week Revenue</p>
            <p className="text-3xl font-bold">₺{(stats?.revenue.week || 0).toFixed(0)}</p>
          </div>
        </div>
      </motion.div>

      {/* Recent Orders & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Orders */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-900">Recent Orders</h3>
            <Link 
              href="/restaurant/dashboard?tab=orders"
              className="text-sm text-green-600 hover:text-green-700 font-medium"
            >
              View All
            </Link>
          </div>
          
          {recentOrders.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <ShoppingBag className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>No orders yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col">
                      <span className="font-medium text-gray-900 flex items-center gap-2">
                        #{order.orderNumber.slice(0, 10)}
                        {order.isRescueOrder && (
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full">
                            Rescue
                          </span>
                        )}
                      </span>
                      <span className="text-sm text-gray-500">
                        {order.items.length} items • {new Date(order.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">₺{order.total.toFixed(2)}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${
                      order.status === 'DELIVERED' ? 'bg-green-100 text-green-700' :
                      order.status === 'READY_FOR_PICKUP' ? 'bg-blue-100 text-blue-700' :
                      order.status === 'CANCELLED' ? 'bg-red-100 text-red-700' :
                      'bg-orange-100 text-orange-700'
                    }`}>
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-bold text-gray-900 mb-4">Quick Actions</h3>
          
          <div className="space-y-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate?.('menu')}
              className="w-full p-4 bg-green-50 border border-green-200 rounded-xl text-left hover:bg-green-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Leaf className="w-5 h-5 text-green-600" />
                <div>
                  <p className="font-medium text-green-700">Manage Rescue Items</p>
                  <p className="text-xs text-green-600">Add surplus food to menu</p>
                </div>
              </div>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate?.('settings')}
              className="w-full p-4 bg-blue-50 border border-blue-200 rounded-xl text-left hover:bg-blue-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Clock className="w-5 h-5 text-blue-600" />
                <div>
                  <p className="font-medium text-blue-700">Update Hours</p>
                  <p className="text-xs text-blue-600">Modify operating hours</p>
                </div>
              </div>
            </motion.button>

            <Link
              href="/restaurant/dashboard?tab=settings"
              className="block w-full"
            >
              <motion.div
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full p-4 bg-purple-50 border border-purple-200 rounded-xl text-left hover:bg-purple-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-purple-600" />
                  <div>
                    <p className="font-medium text-purple-700">View Full Analytics</p>
                    <p className="text-xs text-purple-600">Detailed reports & insights</p>
                  </div>
                </div>
              </motion.div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
