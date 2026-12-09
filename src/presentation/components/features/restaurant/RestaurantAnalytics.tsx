'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  TrendingUp, 
  DollarSign, 
  ShoppingBag, 
  AlertOctagon, 
  Leaf,
  Loader2,
  ArrowUpRight,
  Clock,
  Calendar
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';

interface AnalyticsData {
  period: { from: string; to: string };
  sales: { gross: number; net: number; count: number };
  rescue: { listed: number; sold: number; rate: number };
  topItems: { 
    byRevenue: { name: string; revenue: number }[];
    byQuantity: { name: string; quantity: number }[];
  };
  peakTimes: { hour: string; orders: number }[];
  avgPrepTime: number;
  trend: { date: string; revenue: number; orders: number }[];
  cancelledCount: number;
}

const RANGE_OPTIONS = [
  { label: 'Last 7 Days', days: 7 },
  { label: 'Last 30 Days', days: 30 },
  { label: 'Last 90 Days', days: 90 },
];

export function RestaurantAnalytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRange, setSelectedRange] = useState(30);

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        setIsLoading(true);
        const to = new Date();
        const from = subDays(to, selectedRange);
        
        const res = await fetch(`/api/restaurant/analytics?from=${from.toISOString()}&to=${to.toISOString()}`);
        if (!res.ok) throw new Error('Failed to fetch analytics');
        const json = await res.json();
        setData(json);
      } catch (err) {
        console.error(err);
        setError('Failed to load analytics data');
      } finally {
        setIsLoading(false);
      }
    };

    fetchAnalytics();
  }, [selectedRange]);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-center text-red-500 bg-red-50 rounded-2xl">
        <AlertOctagon className="w-8 h-8 mx-auto mb-2" />
        <p>{error || 'No data available'}</p>
      </div>
    );
  }

  const COLORS = ['#22c55e', '#e5e7eb']; // Green for sold, gray for remaining

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
           <h2 className="text-2xl font-bold text-gray-900">Performance Analytics</h2>
           <p className="text-sm text-gray-500">Deep insights into your restaurant's performance</p>
        </div>
        
        <div className="flex bg-white rounded-xl border border-gray-200 p-1">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.days}
              onClick={() => setSelectedRange(opt.days)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                selectedRange === opt.days 
                  ? 'bg-orange-500 text-white shadow-sm' 
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Net Revenue */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Net Revenue</span>
            <DollarSign className="w-4 h-4 text-green-500" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">₺{data.sales.net.toFixed(2)}</h3>
          <p className="text-xs text-gray-400 mt-1">Gross: ${data.sales.gross.toFixed(2)}</p>
        </motion.div>

        {/* Total Orders */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Total Orders</span>
            <ShoppingBag className="w-4 h-4 text-blue-500" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{data.sales.count}</h3>
          <p className="text-xs text-gray-400 mt-1">{data.cancelledCount} Cancellations</p>
        </motion.div>

        {/* Prep Time */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Avg Prep Time</span>
            <Clock className="w-4 h-4 text-orange-500" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{data.avgPrepTime} min</h3>
          <p className="text-xs text-gray-400 mt-1">Target: &lt; 20 min</p>
        </motion.div>

        {/* Rescue Rate */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Rescue Efficiency</span>
            <Leaf className="w-4 h-4 text-green-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{data.rescue.rate.toFixed(1)}%</h3>
          <p className="text-xs text-gray-400 mt-1">{data.rescue.sold} / {data.rescue.listed} Items Sold</p>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sales Trend Chart */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-6">Sales Trend</h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trend}>
                <defs>
                  <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.1}/>
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#6B7280' }}
                  tickFormatter={(t) => t.slice(5)}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fontSize: 12, fill: '#6B7280' }}
                  tickFormatter={(v) => `₺${v}`}
                />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  formatter={((value: number) => [`₺${value.toFixed(2)}`, 'Revenue']) as any}
                />
                <Area type="monotone" dataKey="revenue" stroke="#f97316" fillOpacity={1} fill="url(#colorRev)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Rescue Efficiency Pie */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
            <h3 className="text-lg font-bold text-gray-900 mb-2 w-full text-left">Rescue Efficiency</h3>
            <div className="h-64 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={[
                                { name: 'Sold', value: data.rescue.sold },
                                { name: 'Unsold', value: Math.max(0, data.rescue.listed - data.rescue.sold) }
                            ]}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                        >
                            {/* 0: Sold (Green), 1: Unsold (Gray) */}
                            <Cell fill="#22c55e" />
                            <Cell fill="#e5e7eb" />
                        </Pie>
                        <Tooltip />
                        <Legend verticalAlign="bottom" height={36}/>
                    </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="text-center">
                        <span className="block text-3xl font-bold text-gray-900">{data.rescue.rate.toFixed(0)}%</span>
                        <span className="text-xs text-gray-500">Sold Rate</span>
                    </div>
                </div>
            </div>
        </div>
      </div>

       {/* Peak Times Heatmap (Bar) */}
       <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-6">Peak Order Times</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.peakTimes}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="hour" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} interval={2} />
                <YAxis axisLine={false} tickLine={false} hide />
                <Tooltip cursor={{ fill: '#f3f4f6' }} contentStyle={{ borderRadius: '8px' }} />
                <Bar dataKey="orders" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
       </div>

      {/* Top Items List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* By Revenue */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Top Items by Revenue</h3>
            <div className="space-y-4">
                {data.topItems.byRevenue.map((item, i) => (
                    <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <span className="w-6 h-6 flex items-center justify-center bg-orange-100 text-orange-600 rounded-full text-xs font-bold">{i + 1}</span>
                            <span className="text-sm font-medium text-gray-700">{item.name}</span>
                        </div>
                        <span className="font-bold text-gray-900">₺{item.revenue.toFixed(2)}</span>
                    </div>
                ))}
            </div>
        </div>

        {/* By Quantity */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Top Items by Quantity</h3>
            <div className="space-y-4">
                {data.topItems.byQuantity.map((item, i) => (
                    <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <span className="w-6 h-6 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full text-xs font-bold">{i + 1}</span>
                            <span className="text-sm font-medium text-gray-700">{item.name}</span>
                        </div>
                        <span className="font-bold text-gray-900">{item.quantity} sold</span>
                    </div>
                ))}
            </div>
        </div>
      </div>

    </div>
  );
}
