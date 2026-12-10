'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  DollarSign,
  ShoppingBag,
  AlertOctagon,
  Leaf,
  Loader2,
  Clock,
  Download,
  Percent,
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
  Legend,
} from 'recharts';
import { subDays } from 'date-fns';
import { formatMoney } from '@/lib/currency';

interface AnalyticsData {
  period: { from: string; to: string };
  currency?: string;
  sales: {
    gross: number;
    net: number;
    netPayout: number;
    commission: number;
    commissionRate: number;
    discounts: number;
    deliveryAndTax: number;
    customerTotal: number;
    count: number;
    codRevenue?: number;
    codCustomerTotal?: number;
    codOrdersCount?: number;
    codCommissionOwed?: number;
    cardRevenue?: number;
    cardCustomerTotal?: number;
    cardOrdersCount?: number;
    cardNetPayout?: number;
    netPlatformSettlement?: number;
  };
  rescue: { listed: number; sold: number; rate: number };
  topItems: {
    byRevenue: { name: string; revenue: number }[];
    byQuantity: { name: string; quantity: number }[];
  };
  peakTimes: { hour: string; orders: number }[];
  avgPrepTime: number;
  trend: { date: string; revenue: number; netPayout: number; orders: number }[];
  cancelledCount: number;
}

const RANGE_OPTIONS = [
  { label: 'Last 7 Days', days: 7 },
  { label: 'Last 30 Days', days: 30 },
  { label: 'Last 90 Days', days: 90 },
];

interface RestaurantAnalyticsProps {
  restaurantId?: string;
}

export function RestaurantAnalytics({ restaurantId }: RestaurantAnalyticsProps = {}) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedRange, setSelectedRange] = useState(30);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const to = new Date();
        const from = subDays(to, selectedRange);
        const params = new URLSearchParams({
          from: from.toISOString(),
          to: to.toISOString(),
        });
        if (restaurantId) params.set('restaurantId', restaurantId);

        const res = await fetch(`/api/restaurant/analytics?${params.toString()}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(json.error || 'Failed to fetch analytics');
        setData(json);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load analytics data');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedRange, restaurantId]);

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Date', 'Orders', 'Gross Sales (TRY)', 'Net Payout (TRY)'],
      ...data.trend.map((t) => [
        t.date,
        String(t.orders),
        t.revenue.toFixed(2),
        t.netPayout.toFixed(2),
      ]),
      [],
      ['Summary Metric', 'Value'],
      ['Gross Sales (TRY)', data.sales.gross.toFixed(2)],
      ['Discounts (TRY)', data.sales.discounts.toFixed(2)],
      [
        `Platform Commission (${Math.round(data.sales.commissionRate * 100)}%)`,
        data.sales.commission.toFixed(2),
      ],
      ['Delivery & Tax Collected (TRY)', data.sales.deliveryAndTax.toFixed(2)],
      ['True Net Payout (TRY)', data.sales.netPayout.toFixed(2)],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `replate-analytics-${selectedRange}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Financial &amp; Operations Analytics</h2>
          <p className="text-sm text-gray-500">
            Gross sales, platform commission, true net payouts, and kitchen throughput
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white rounded-xl border border-gray-200 p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => {
                  setIsLoading(true);
                  setSelectedRange(opt.days);
                }}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-colors ${
                  selectedRange === opt.days
                    ? 'bg-orange-500 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Financial Breakdown KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">True Net Payout</span>
            <DollarSign className="w-4 h-4 text-green-600" />
          </div>
          <h3 className="text-2xl font-bold text-green-600">
            {formatMoney(data.sales.netPayout, data.currency || 'TRY')}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Gross: {formatMoney(data.sales.gross, data.currency || 'TRY')} • Discounts: -
            {formatMoney(data.sales.discounts, data.currency || 'TRY')}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">
              Platform Commission ({Math.round(data.sales.commissionRate * 100)}%)
            </span>
            <Percent className="w-4 h-4 text-purple-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">
            {formatMoney(data.sales.commission, data.currency || 'TRY')}
          </h3>
          <p className="text-xs text-gray-500 mt-1">
            Delivery &amp; Tax: {formatMoney(data.sales.deliveryAndTax, data.currency || 'TRY')}
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Completed Orders</span>
            <ShoppingBag className="w-4 h-4 text-blue-500" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{data.sales.count}</h3>
          <p className="text-xs text-gray-500 mt-1">
            {data.cancelledCount} Cancelled • Avg Prep: {data.avgPrepTime} min
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-500">Rescue Sell-Through</span>
            <Leaf className="w-4 h-4 text-green-600" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">{data.rescue.rate.toFixed(1)}%</h3>
          <p className="text-xs text-gray-500 mt-1">
            {data.rescue.sold} sold / {data.rescue.listed} rescue listings
          </p>
        </motion.div>
      </div>

      {/* COD vs. Stripe Card Payout Reconciliation */}
      {typeof data.sales.cardRevenue === 'number' && typeof data.sales.codRevenue === 'number' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 mb-1">
              Stripe Card Sales ({data.sales.cardOrdersCount ?? 0} orders)
            </p>
            <p className="text-xl font-bold text-gray-900">
              {formatMoney(data.sales.cardRevenue, data.currency || 'TRY')}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Net Card Payout: {formatMoney(data.sales.cardNetPayout ?? 0, data.currency || 'TRY')}
            </p>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-600 mb-1">
              Cash on Delivery / Pickup ({data.sales.codOrdersCount ?? 0} orders)
            </p>
            <p className="text-xl font-bold text-gray-900">
              {formatMoney(data.sales.codRevenue, data.currency || 'TRY')}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Commission on Cash: -
              {formatMoney(data.sales.codCommissionOwed ?? 0, data.currency || 'TRY')}
            </p>
          </div>
          <div className="bg-emerald-50/70 p-5 rounded-2xl shadow-sm border border-emerald-200">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 mb-1">
              Net Platform Settlement
            </p>
            <p className="text-xl font-bold text-emerald-800">
              {formatMoney(data.sales.netPlatformSettlement ?? 0, data.currency || 'TRY')}
            </p>
            <p className="text-xs text-emerald-700 mt-1">
              Card Net Payout minus Cash Commission Owed
            </p>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-6">Gross Sales vs. Net Payout Trend</h3>
          <div className="h-80 w-full min-w-0">
            <ResponsiveContainer width="100%" height={320} minWidth={0}>
              <AreaChart data={data.trend}>
                <defs>
                  <linearGradient id="colorGross" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorNet" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6B7280' }}
                  tickFormatter={(t: string) => t.slice(5)}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6B7280' }}
                  tickFormatter={(v: number) => `₺${v}`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  }}
                  formatter={(value) => [`₺${Number(value ?? 0).toFixed(2)}`]}
                />
                <Legend />
                <Area
                  type="monotone"
                  name="Gross Sales"
                  dataKey="revenue"
                  stroke="#f97316"
                  fillOpacity={1}
                  fill="url(#colorGross)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  name="Net Payout"
                  dataKey="netPayout"
                  stroke="#22c55e"
                  fillOpacity={1}
                  fill="url(#colorNet)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Rescue Efficiency Pie */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center">
          <h3 className="text-lg font-bold text-gray-900 mb-2 w-full text-left">
            Rescue Sell-Through
          </h3>
          <div className="h-64 w-full min-w-0 relative">
            <ResponsiveContainer width="100%" height={256} minWidth={0}>
              <PieChart>
                <Pie
                  data={[
                    { name: 'Sold', value: data.rescue.sold },
                    { name: 'Unsold', value: Math.max(0, data.rescue.listed - data.rescue.sold) },
                  ]}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  <Cell fill="#22c55e" />
                  <Cell fill="#e5e7eb" />
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-center">
                <span className="block text-3xl font-bold text-gray-900">
                  {data.rescue.rate.toFixed(0)}%
                </span>
                <span className="text-xs text-gray-500">Sold Rate</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Peak Times */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-gray-900">Peak Order Hours</h3>
          <span className="text-xs text-gray-500 inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Avg Kitchen Prep: {data.avgPrepTime} min
          </span>
        </div>
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height={256} minWidth={0}>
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

      {/* Top Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Top Items by Revenue</h3>
          {data.topItems.byRevenue.length === 0 ? (
            <p className="text-sm text-gray-400">No sales in this date range yet.</p>
          ) : (
            <div className="space-y-3">
              {data.topItems.byRevenue.map((item, i) => (
                <div key={item.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 flex items-center justify-center bg-orange-100 text-orange-600 rounded-full text-xs font-bold">
                      {i + 1}
                    </span>
                    <span className="text-sm font-medium text-gray-700">{item.name}</span>
                  </div>
                  <span className="font-bold text-gray-900">₺{item.revenue.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <h3 className="text-lg font-bold text-gray-900 mb-4">Top Items by Quantity</h3>
          {data.topItems.byQuantity.length === 0 ? (
            <p className="text-sm text-gray-400">No sales in this date range yet.</p>
          ) : (
            <div className="space-y-3">
              {data.topItems.byQuantity.map((item, i) => (
                <div key={item.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 flex items-center justify-center bg-blue-100 text-blue-600 rounded-full text-xs font-bold">
                      {i + 1}
                    </span>
                    <span className="text-sm font-medium text-gray-700">{item.name}</span>
                  </div>
                  <span className="font-bold text-gray-900">{item.quantity} sold</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
