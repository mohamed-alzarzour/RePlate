'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Loader2, Sparkles, AlertCircle } from 'lucide-react';

interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  isAvailable: boolean;
  maxDailyQuantity?: number;
}

interface RescueSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurantId: string;
  menuItems: MenuItem[];
  onSuccess: () => void;
}

export function RescueSettingsModal({ 
  isOpen, 
  onClose, 
  restaurantId, 
  menuItems,
  onSuccess 
}: RescueSettingsModalProps) {
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [itemSettings, setItemSettings] = useState<Record<string, { discount: number; quantity: number | '' }>>({});
  const [bulkDiscount, setBulkDiscount] = useState(50);
  const [bulkQuantity, setBulkQuantity] = useState<number | ''>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize settings for an item if not present
  const getItemSetting = (id: string) => {
    return itemSettings[id] || { discount: 50, quantity: '' };
  };

  // Update specific item setting
  const updateItemSetting = (id: string, field: 'discount' | 'quantity', value: number | '') => {
    setItemSettings(prev => ({
      ...prev,
      [id]: {
        ...getItemSetting(id),
        [field]: value
      }
    }));
    
    // Auto-select item when modified
    if (!selectedItems.has(id)) {
      const newSelected = new Set(selectedItems);
      newSelected.add(id);
      setSelectedItems(newSelected);
    }
  };

  // Toggle item selection
  const toggleItem = (id: string) => {
    const newSelected = new Set(selectedItems);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
      // Ensure setting exists
      if (!itemSettings[id]) {
        setItemSettings(prev => ({
          ...prev,
          [id]: { discount: bulkDiscount, quantity: bulkQuantity }
        }));
      }
    }
    setSelectedItems(newSelected);
  };

  // Select all items
  const toggleAll = () => {
    if (selectedItems.size === menuItems.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(menuItems.map(item => item.id)));
      // Initialize all with current bulk settings if not set
      const newSettings = { ...itemSettings };
      menuItems.forEach(item => {
        if (!newSettings[item.id]) {
          newSettings[item.id] = { discount: bulkDiscount, quantity: bulkQuantity };
        }
      });
      setItemSettings(newSettings);
    }
  };

  // Apply bulk settings to selected
  const applyBulkSettings = () => {
    const newSettings = { ...itemSettings };
    selectedItems.forEach(id => {
      newSettings[id] = { discount: bulkDiscount, quantity: bulkQuantity };
    });
    setItemSettings(newSettings);
  };

  // Submit bulk update
  const handleSubmit = async () => {
    if (selectedItems.size === 0) {
      setError('Please select at least one item');
      return;
    }

    // Client-side validation
    for (const id of selectedItems) {
      const setting = getItemSetting(id);
      const item = menuItems.find(i => i.id === id);
      
      if (item && item.maxDailyQuantity && (typeof setting.quantity === 'number') && setting.quantity > item.maxDailyQuantity) {
        setError(`Rescue quantity for "${item.name}" cannot exceed the maximum daily stock limit of ${item.maxDailyQuantity}`);
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const itemsToUpdate = Array.from(selectedItems).map(id => {
        const settings = getItemSetting(id);
        return {
          menuItemId: id,
          enabled: true,
          discount: settings.discount,
          quantity: typeof settings.quantity === 'number' ? settings.quantity : undefined
        };
      });

      const response = await fetch('/api/restaurant/rescue-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToUpdate, restaurantId }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update rescue settings');
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error('Bulk rescue update error:', err);
      setError(err instanceof Error ? err.message : 'Failed to save settings. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-orange-50 to-red-50 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 rounded-lg">
                <Sparkles className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Rescue Menu Settings</h3>
                <p className="text-sm text-gray-500">Configure discount and quantity for each item</p>
              </div>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-white/50 rounded-lg transition-colors">
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Bulk Controls Toolbar */}
          <div className="p-4 bg-gray-50 border-b border-gray-100 flex flex-wrap items-end gap-4">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bulk Discount %</label>
              <input
                type="number"
                min="10" 
                max="90"
                value={bulkDiscount}
                onChange={(e) => setBulkDiscount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-xs font-medium text-gray-600 mb-1">Bulk Quantity Limit</label>
              <input
                type="number"
                min="1"
                placeholder="Unlimited"
                value={bulkQuantity}
                onChange={(e) => setBulkQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
            </div>
            <button
              onClick={applyBulkSettings}
              disabled={selectedItems.size === 0}
              className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              Apply to Selected
            </button>
          </div>

          {/* Table List */}
          <div className="flex-1 overflow-y-auto p-0">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                <tr>
                  <th className="p-4 w-12 border-b border-gray-100">
                    <input 
                      type="checkbox" 
                      checked={selectedItems.size > 0 && selectedItems.size === menuItems.length}
                      onChange={toggleAll}
                      className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500"
                    />
                  </th>
                  <th className="p-4 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100">Item</th>
                  <th className="p-4 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-24">Price</th>
                  <th className="p-4 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-32">Discount %</th>
                  <th className="p-4 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-32">Rescue Price</th>
                  <th className="p-4 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-32">Qty Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {menuItems.map(item => {
                  const isSelected = selectedItems.has(item.id);
                  const settings = getItemSetting(item.id);
                  const rescuePrice = (item.price * (1 - settings.discount / 100)).toFixed(2);

                  return (
                    <tr 
                      key={item.id} 
                      onClick={() => toggleItem(item.id)}
                      className={`transition-colors cursor-pointer ${isSelected ? 'bg-orange-50/30' : 'hover:bg-gray-50'}`}
                    >
                      <td className="p-4">
                        <input 
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // Handle click via row
                          className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 pointer-events-none"
                        />
                      </td>
                      <td className="p-4">
                        <div className="font-medium text-gray-900">{item.name}</div>
                        <div className="text-xs text-gray-500">{item.category}</div>
                      </td>
                      <td className="p-4 text-gray-600">${item.price.toFixed(2)}</td>
                      <td className="p-4">
                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            min="10"
                            max="90"
                            disabled={!isSelected}
                            value={settings.discount}
                            onChange={(e) => updateItemSetting(item.id, 'discount', Number(e.target.value))}
                            className={`w-full px-3 py-1.5 border rounded-lg text-sm ${
                              isSelected 
                                ? 'border-gray-300 bg-white focus:ring-2 focus:ring-orange-500' 
                                : 'border-transparent bg-transparent text-gray-400'
                            }`}
                          />
                          {isSelected && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">%</span>}
                        </div>
                      </td>
                      <td className="p-4 font-medium text-green-600">
                        ${rescuePrice}
                      </td>
                      <td className="p-4">
                        <div onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            min="1"
                            placeholder="Unl."
                            disabled={!isSelected}
                            value={settings.quantity}
                            onChange={(e) => updateItemSetting(item.id, 'quantity', e.target.value === '' ? '' : Number(e.target.value))}
                            className={`w-full px-3 py-1.5 border rounded-lg text-sm ${
                              isSelected 
                                ? 'border-gray-300 bg-white focus:ring-2 focus:ring-orange-500' 
                                : 'border-transparent bg-transparent text-gray-400'
                            }`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            
            {menuItems.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p>No available menu items found</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex justify-between items-center">
            <span className="text-sm text-red-500 font-medium">{error}</span>
            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl hover:bg-white transition-colors"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting || selectedItems.size === 0}
                className="px-6 py-2 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-xl font-medium hover:from-orange-600 hover:to-red-700 transition-all shadow-lg shadow-orange-500/20 disabled:opacity-50 disabled:shadow-none flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    Actiavet {selectedItems.size} Items
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
