// Rescue Mode Toggle Component - Quick toggle for menu items
'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Moon, Sun, Clock, DollarSign, Package, ChevronDown, ChevronUp } from 'lucide-react';

interface MenuItem {
  id: string;
  name: string;
  originalPrice: number;
  rescuePrice: number;
  quantity: number;
  imageUrl?: string;
  isRescueEnabled: boolean;
}

interface RescueModeToggleProps {
  items: MenuItem[];
  onToggleItem: (itemId: string, enabled: boolean) => void;
  onToggleAll: (enabled: boolean) => void;
  onQuantityChange: (itemId: string, quantity: number) => void;
  onPriceChange: (itemId: string, price: number) => void;
}

// Mock menu items
export function generateMockMenuItems(): MenuItem[] {
  return [
    { id: '1', name: 'Grilled Salmon', originalPrice: 24.99, rescuePrice: 12.49, quantity: 5, isRescueEnabled: true },
    { id: '2', name: 'Truffle Risotto', originalPrice: 18.50, rescuePrice: 9.25, quantity: 3, isRescueEnabled: true },
    { id: '3', name: 'Caesar Salad', originalPrice: 14.00, rescuePrice: 7.00, quantity: 8, isRescueEnabled: false },
    { id: '4', name: 'Beef Tenderloin', originalPrice: 32.00, rescuePrice: 16.00, quantity: 2, isRescueEnabled: false },
    { id: '5', name: 'Chocolate Lava Cake', originalPrice: 12.00, rescuePrice: 6.00, quantity: 6, isRescueEnabled: true },
    { id: '6', name: 'Lobster Bisque', originalPrice: 16.00, rescuePrice: 8.00, quantity: 4, isRescueEnabled: false },
  ];
}

function ToggleSwitch({ 
  enabled, 
  onChange, 
  size = 'md' 
}: { 
  enabled: boolean; 
  onChange: (enabled: boolean) => void;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: { track: 'w-10 h-5', thumb: 'w-4 h-4', translate: 'translate-x-5' },
    md: { track: 'w-14 h-7', thumb: 'w-6 h-6', translate: 'translate-x-7' },
    lg: { track: 'w-20 h-10', thumb: 'w-8 h-8', translate: 'translate-x-10' },
  };
  
  const s = sizes[size];

  return (
    <button
      onClick={() => onChange(!enabled)}
      className={`
        ${s.track} rounded-full p-0.5 transition-colors duration-300
        ${enabled 
          ? 'bg-gradient-to-r from-green-500 to-emerald-500' 
          : 'bg-gray-300'
        }
      `}
    >
      <motion.div
        animate={{ x: enabled ? (size === 'lg' ? 40 : size === 'md' ? 28 : 20) : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        className={`${s.thumb} bg-white rounded-full shadow-lg flex items-center justify-center`}
      >
        {enabled ? (
          <Moon className={`${size === 'lg' ? 'w-4 h-4' : 'w-3 h-3'} text-green-500`} />
        ) : (
          <Sun className={`${size === 'lg' ? 'w-4 h-4' : 'w-3 h-3'} text-gray-400`} />
        )}
      </motion.div>
    </button>
  );
}

export function RescueModeToggle({
  items,
  onToggleItem,
  onToggleAll,
  onQuantityChange,
  onPriceChange,
}: RescueModeToggleProps) {
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  
  const enabledCount = items.filter(i => i.isRescueEnabled).length;
  const allEnabled = enabledCount === items.length;
  const noneEnabled = enabledCount === 0;
  
  const toggleExpanded = useCallback((id: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  return (
    <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
      {/* Header with Master Toggle */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Moon className="w-6 h-6" />
              Rescue Mode
            </h2>
            <p className="text-indigo-200 text-sm mt-1">
              {enabledCount} of {items.length} items enabled for tonight
            </p>
          </div>
          
          {/* Master Toggle */}
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium">
              {allEnabled ? 'All On' : noneEnabled ? 'All Off' : 'Partial'}
            </span>
            <ToggleSwitch
              enabled={allEnabled}
              onChange={(enabled) => onToggleAll(enabled)}
              size="lg"
            />
          </div>
        </div>
        
        {/* Time Window */}
        <div className="mt-4 flex items-center gap-2 bg-white/10 rounded-xl px-4 py-2 w-fit">
          <Clock className="w-4 h-4" />
          <span className="text-sm">Active window: 9:00 PM - 2:00 AM</span>
        </div>
      </div>

      {/* Items List */}
      <div className="divide-y divide-gray-100">
        {items.map((item, index) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            className={`transition-colors ${item.isRescueEnabled ? 'bg-green-50' : ''}`}
          >
            {/* Main Row */}
            <div className="p-4 flex items-center gap-4">
              {/* Image */}
              <div
                className="w-16 h-16 rounded-xl bg-cover bg-center flex-shrink-0"
                style={{
                  backgroundImage: `url(${item.imageUrl || '/images/placeholder-food.jpg'})`,
                  backgroundColor: '#f3f4f6',
                }}
              />
              
              {/* Info */}
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-gray-900">{item.name}</h3>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-sm text-gray-500 line-through">
                    ${item.originalPrice.toFixed(2)}
                  </span>
                  <span className="text-sm font-bold text-green-600">
                    ${item.rescuePrice.toFixed(2)}
                  </span>
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                    50% off
                  </span>
                </div>
              </div>
              
              {/* Quantity Badge */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-gray-100 rounded-lg px-3 py-1">
                  <Package className="w-4 h-4 text-gray-500" />
                  <span className="font-medium text-gray-700">{item.quantity}</span>
                </div>
              </div>
              
              {/* Toggle */}
              <ToggleSwitch
                enabled={item.isRescueEnabled}
                onChange={(enabled) => onToggleItem(item.id, enabled)}
                size="md"
              />
              
              {/* Expand Button */}
              <button
                onClick={() => toggleExpanded(item.id)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                {expandedItems.has(item.id) ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>
            </div>
            
            {/* Expanded Controls */}
            <AnimatePresence>
              {expandedItems.has(item.id) && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="px-4 pb-4 overflow-hidden"
                >
                  <div className="bg-gray-50 rounded-xl p-4 flex flex-wrap gap-4">
                    {/* Quantity Control */}
                    <div>
                      <label className="text-xs text-gray-500 mb-1 block">Quantity Available</label>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onQuantityChange(item.id, Math.max(0, item.quantity - 1))}
                          className="w-8 h-8 bg-white rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => onQuantityChange(item.id, parseInt(e.target.value) || 0)}
                          className="w-16 h-8 text-center border border-gray-200 rounded-lg"
                        />
                        <button
                          onClick={() => onQuantityChange(item.id, item.quantity + 1)}
                          className="w-8 h-8 bg-white rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    
                    {/* Price Control */}
                    <div>
                      <label className="text-xs text-gray-500 mb-1 block">Rescue Price</label>
                      <div className="relative">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                          type="number"
                          step="0.01"
                          value={item.rescuePrice}
                          onChange={(e) => onPriceChange(item.id, parseFloat(e.target.value) || 0)}
                          className="w-24 h-8 pl-8 border border-gray-200 rounded-lg"
                        />
                      </div>
                    </div>
                    
                    {/* Discount Preview */}
                    <div>
                      <label className="text-xs text-gray-500 mb-1 block">Discount</label>
                      <div className="h-8 flex items-center">
                        <span className="text-lg font-bold text-green-600">
                          {Math.round((1 - item.rescuePrice / item.originalPrice) * 100)}% off
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
