// Waste Analytics Chart Component
'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, Leaf, DollarSign, Scale, Calendar } from 'lucide-react';

interface WasteDataPoint {
  date: string;
  foodSavedKg: number;
  moneySaved: number;
  co2Saved: number;
  itemsRescued: number;
}

interface WasteAnalyticsChartProps {
  data: WasteDataPoint[];
  period?: '7d' | '30d' | '90d';
  onPeriodChange?: (period: '7d' | '30d' | '90d') => void;
}

// Generate mock data
export function generateMockWasteData(days: number): WasteDataPoint[] {
  const data: WasteDataPoint[] = [];
  const now = new Date();
  
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    
    // Generate realistic-looking data with some variance
    const baseFood = 15 + Math.random() * 10;
    const baseMoney = baseFood * 8 + Math.random() * 50;
    
    data.push({
      date: date.toISOString().split('T')[0],
      foodSavedKg: Math.round(baseFood * 10) / 10,
      moneySaved: Math.round(baseMoney),
      co2Saved: Math.round(baseFood * 2.5 * 10) / 10, // ~2.5kg CO2 per kg food
      itemsRescued: Math.floor(5 + Math.random() * 15),
    });
  }
  
  return data;
}

export function WasteAnalyticsChart({ 
  data, 
  period = '7d', 
  onPeriodChange 
}: WasteAnalyticsChartProps) {
  // Calculate totals
  const totals = useMemo(() => {
    return data.reduce(
      (acc, day) => ({
        foodSavedKg: acc.foodSavedKg + day.foodSavedKg,
        moneySaved: acc.moneySaved + day.moneySaved,
        co2Saved: acc.co2Saved + day.co2Saved,
        itemsRescued: acc.itemsRescued + day.itemsRescued,
      }),
      { foodSavedKg: 0, moneySaved: 0, co2Saved: 0, itemsRescued: 0 }
    );
  }, [data]);

  // Calculate max for chart scaling
  const maxValue = useMemo(() => {
    return Math.max(...data.map(d => d.foodSavedKg));
  }, [data]);

  const periods: { value: '7d' | '30d' | '90d'; label: string }[] = [
    { value: '7d', label: '7 Days' },
    { value: '30d', label: '30 Days' },
    { value: '90d', label: '90 Days' },
  ];

  return (
    <div className="bg-white rounded-2xl shadow-lg p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Leaf className="w-6 h-6 text-green-500" />
            Waste Analytics
          </h2>
          <p className="text-sm text-gray-500">
            Food saved from going to waste
          </p>
        </div>
        
        {/* Period Selector */}
        <div className="flex bg-gray-100 rounded-xl p-1">
          {periods.map(p => (
            <button
              key={p.value}
              onClick={() => onPeriodChange?.(p.value)}
              className={`px-4 py-2 text-sm font-medium rounded-lg transition-all
                ${period === p.value 
                  ? 'bg-white text-gray-900 shadow' 
                  : 'text-gray-500 hover:text-gray-700'
                }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-4 border border-green-100"
        >
          <div className="flex items-center gap-2 text-green-600 mb-2">
            <Scale className="w-4 h-4" />
            <span className="text-xs font-medium">Food Saved</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {totals.foodSavedKg.toFixed(1)} kg
          </p>
          <p className="text-xs text-green-600 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            +12% vs last period
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-100"
        >
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <DollarSign className="w-4 h-4" />
            <span className="text-xs font-medium">Revenue Recovered</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            ${totals.moneySaved.toLocaleString()}
          </p>
          <p className="text-xs text-blue-600 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            +8% vs last period
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl p-4 border border-purple-100"
        >
          <div className="flex items-center gap-2 text-purple-600 mb-2">
            <Leaf className="w-4 h-4" />
            <span className="text-xs font-medium">CO₂ Prevented</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {totals.co2Saved.toFixed(1)} kg
          </p>
          <p className="text-xs text-purple-600 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            +15% vs last period
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-xl p-4 border border-orange-100"
        >
          <div className="flex items-center gap-2 text-orange-600 mb-2">
            <Calendar className="w-4 h-4" />
            <span className="text-xs font-medium">Items Rescued</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">
            {totals.itemsRescued}
          </p>
          <p className="text-xs text-orange-600 flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" />
            +20% vs last period
          </p>
        </motion.div>
      </div>

      {/* Bar Chart */}
      <div className="mt-6">
        <div className="flex items-end gap-1 h-48">
          {data.map((day, index) => {
            const height = (day.foodSavedKg / maxValue) * 100;
            const date = new Date(day.date);
            const dayLabel = date.toLocaleDateString('en-US', { weekday: 'short' });
            
            return (
              <motion.div
                key={day.date}
                initial={{ height: 0 }}
                animate={{ height: `${height}%` }}
                transition={{ delay: index * 0.05, duration: 0.5 }}
                className="flex-1 flex flex-col items-center group"
              >
                <div className="relative w-full flex-1 flex items-end">
                  <div
                    className="w-full bg-gradient-to-t from-green-500 to-emerald-400 rounded-t-lg transition-all group-hover:from-green-600 group-hover:to-emerald-500"
                    style={{ height: '100%' }}
                  />
                  
                  {/* Tooltip */}
                  <div className="absolute -top-16 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-xs px-2 py-1 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                    <p className="font-medium">{day.foodSavedKg} kg saved</p>
                    <p className="text-gray-400">${day.moneySaved} recovered</p>
                  </div>
                </div>
                <span className="text-xs text-gray-400 mt-2">{dayLabel}</span>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-6 mt-4 pt-4 border-t border-gray-100">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-gradient-to-r from-green-500 to-emerald-400" />
          <span className="text-xs text-gray-500">Food Saved (kg)</span>
        </div>
      </div>
    </div>
  );
}
