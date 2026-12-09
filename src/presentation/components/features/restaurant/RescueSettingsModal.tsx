'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, Sparkles, AlertCircle, Clock, Check } from 'lucide-react';
import { RESCUE_REASON_LABELS, type RescueReason } from '@/types/rescue';

interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  isAvailable: boolean;
  maxDailyQuantity?: number | null;
}

interface ExistingRescueRecord {
  menuItemId: string;
  discountPercent: number;
  quantityAvailable: number;
  reason: RescueReason;
  status: string;
}

interface ItemRescueSetting {
  discount: number;
  quantity: number | '';
  reason: RescueReason;
}

interface RescueSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  restaurantId: string;
  menuItems: MenuItem[];
  onSuccess: () => void;
}

const RESCUE_REASONS: RescueReason[] = [
  'END_OF_DAY',
  'OVERPRODUCTION',
  'APPROACHING_EXPIRY',
  'EVENT_CANCELLATION',
  'SEASONAL_CLEARANCE',
  'OTHER',
];

export function RescueSettingsModal({
  isOpen,
  onClose,
  restaurantId,
  menuItems,
  onSuccess,
}: RescueSettingsModalProps) {
  const [selectedItems, setSelectedItems] = useState<Set<string>>(new Set());
  const [initiallyActiveIds, setInitiallyActiveIds] = useState<Set<string>>(new Set());
  const [itemSettings, setItemSettings] = useState<Record<string, ItemRescueSetting>>({});
  const [bulkDiscount, setBulkDiscount] = useState(50);
  const [bulkQuantity, setBulkQuantity] = useState<number | ''>(5);
  const [bulkReason, setBulkReason] = useState<RescueReason>('END_OF_DAY');
  const [pickupStart, setPickupStart] = useState('21:00');
  const [pickupEnd, setPickupEnd] = useState('02:00');
  const [isLoadingExisting, setIsLoadingExisting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preload currently active/scheduled rescue items whenever modal opens
  useEffect(() => {
    if (!isOpen || !restaurantId) return;
    let active = true;

    fetch(`/api/restaurant/rescue-bulk?restaurantId=${encodeURIComponent(restaurantId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.success || !Array.isArray(data.items)) return;
        const activeSet = new Set<string>();
        const loadedSettings: Record<string, ItemRescueSetting> = {};
        for (const rec of data.items as ExistingRescueRecord[]) {
          activeSet.add(rec.menuItemId);
          loadedSettings[rec.menuItemId] = {
            discount: rec.discountPercent,
            quantity: rec.quantityAvailable,
            reason: rec.reason || 'END_OF_DAY',
          };
        }
        setSelectedItems(activeSet);
        setInitiallyActiveIds(new Set(activeSet));
        setItemSettings(loadedSettings);
      })
      .catch(() => {
        // Allow fresh selection even if preload fails
      })
      .finally(() => {
        if (active) setIsLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, restaurantId]);

  const getItemSetting = (id: string): ItemRescueSetting => {
    return (
      itemSettings[id] || {
        discount: bulkDiscount,
        quantity: bulkQuantity,
        reason: bulkReason,
      }
    );
  };

  const updateItemSetting = <K extends keyof ItemRescueSetting>(
    id: string,
    field: K,
    value: ItemRescueSetting[K]
  ) => {
    setItemSettings((prev) => ({
      ...prev,
      [id]: {
        ...getItemSetting(id),
        [field]: value,
      },
    }));

    if (!selectedItems.has(id)) {
      const next = new Set(selectedItems);
      next.add(id);
      setSelectedItems(next);
    }
  };

  const toggleItem = (id: string) => {
    const next = new Set(selectedItems);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
      if (!itemSettings[id]) {
        setItemSettings((prev) => ({
          ...prev,
          [id]: { discount: bulkDiscount, quantity: bulkQuantity, reason: bulkReason },
        }));
      }
    }
    setSelectedItems(next);
  };

  const toggleAll = () => {
    if (selectedItems.size === menuItems.length) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(menuItems.map((item) => item.id)));
      const nextSettings = { ...itemSettings };
      menuItems.forEach((item) => {
        if (!nextSettings[item.id]) {
          nextSettings[item.id] = {
            discount: bulkDiscount,
            quantity: bulkQuantity,
            reason: bulkReason,
          };
        }
      });
      setItemSettings(nextSettings);
    }
  };

  const applyBulkSettings = () => {
    const nextSettings = { ...itemSettings };
    selectedItems.forEach((id) => {
      nextSettings[id] = { discount: bulkDiscount, quantity: bulkQuantity, reason: bulkReason };
    });
    setItemSettings(nextSettings);
  };

  const handleSubmit = async () => {
    // Include enabled items AND previously-active items that the partner unchecked (enabled: false)
    const disabledIds = Array.from(initiallyActiveIds).filter((id) => !selectedItems.has(id));
    if (selectedItems.size === 0 && disabledIds.length === 0) {
      setError('Select at least one item to activate, or uncheck an active item to disable.');
      return;
    }

    for (const id of selectedItems) {
      const setting = getItemSetting(id);
      const item = menuItems.find((i) => i.id === id);

      if (setting.discount < 10 || setting.discount > 90) {
        setError(`Discount for "${item?.name || 'item'}" must be between 10% and 90%.`);
        return;
      }
      if (
        item &&
        item.maxDailyQuantity &&
        typeof setting.quantity === 'number' &&
        setting.quantity > item.maxDailyQuantity
      ) {
        setError(
          `Rescue quantity for "${item.name}" cannot exceed daily stock limit (${item.maxDailyQuantity}).`
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      setError(null);

      const itemsToUpdate = [
        ...Array.from(selectedItems).map((id) => {
          const settings = getItemSetting(id);
          return {
            menuItemId: id,
            enabled: true,
            discount: settings.discount,
            quantity: typeof settings.quantity === 'number' ? settings.quantity : undefined,
            reason: settings.reason,
          };
        }),
        ...disabledIds.map((id) => ({
          menuItemId: id,
          enabled: false,
          discount: 50,
        })),
      ];

      const response = await fetch('/api/restaurant/rescue-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId,
          pickupStart,
          pickupEnd,
          items: itemsToUpdate,
        }),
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
      <div
        className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          onClick={(e) => e.stopPropagation()}
          className="bg-white rounded-2xl shadow-xl w-full max-w-5xl max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-5 border-b border-gray-100 flex items-center justify-between bg-gradient-to-r from-orange-50 to-amber-50 rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 rounded-lg">
                <Sparkles className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Nightly Rescue Menu Settings</h3>
                <p className="text-sm text-gray-600">
                  Toggle surplus dishes on/off, set discounts (10%–90%), reason &amp; pickup window
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close rescue settings"
              onClick={onClose}
              className="p-2 hover:bg-white/60 rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Bulk Controls & Pickup Window Toolbar */}
          <div className="p-4 bg-gray-50 border-b border-gray-100 grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Bulk Discount %</label>
              <input
                type="number"
                min="10"
                max="90"
                value={bulkDiscount}
                onChange={(e) => setBulkDiscount(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Bulk Qty</label>
              <input
                type="number"
                min="1"
                placeholder="10"
                value={bulkQuantity}
                onChange={(e) =>
                  setBulkQuantity(e.target.value === '' ? '' : Number(e.target.value))
                }
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Reason</label>
              <select
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value as RescueReason)}
                className="w-full px-2.5 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              >
                {RESCUE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {RESCUE_REASON_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Start (TR)
              </label>
              <input
                type="time"
                value={pickupStart}
                onChange={(e) => setPickupStart(e.target.value)}
                className="w-full px-2.5 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3" /> End (TR)
              </label>
              <input
                type="time"
                value={pickupEnd}
                onChange={(e) => setPickupEnd(e.target.value)}
                className="w-full px-2.5 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              />
            </div>
            <button
              type="button"
              onClick={applyBulkSettings}
              disabled={selectedItems.size === 0}
              className="px-3 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-100 disabled:opacity-50 transition-colors"
            >
              Apply Bulk
            </button>
          </div>

          {/* Table List */}
          <div className="flex-1 overflow-y-auto">
            {isLoadingExisting ? (
              <div className="p-12 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-orange-500 mx-auto" />
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-gray-50 sticky top-0 z-10 shadow-sm">
                  <tr>
                    <th className="p-3.5 w-12 border-b border-gray-100">
                      <input
                        type="checkbox"
                        aria-label="Toggle all menu items"
                        checked={menuItems.length > 0 && selectedItems.size === menuItems.length}
                        onChange={toggleAll}
                        className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500"
                      />
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100">
                      Item
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-24">
                      Price
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-28">
                      Discount %
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-28">
                      Rescue Price
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-24">
                      Qty
                    </th>
                    <th className="p-3.5 text-xs font-semibold text-gray-500 uppercase border-b border-gray-100 w-44">
                      Reason
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {menuItems.map((item) => {
                    const isSelected = selectedItems.has(item.id);
                    const wasActive = initiallyActiveIds.has(item.id);
                    const settings = getItemSetting(item.id);
                    const rescuePrice = (item.price * (1 - settings.discount / 100)).toFixed(2);

                    return (
                      <tr
                        key={item.id}
                        onClick={() => toggleItem(item.id)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-orange-50/40' : 'hover:bg-gray-50'
                        }`}
                      >
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500 pointer-events-none"
                          />
                        </td>
                        <td className="p-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-gray-900">{item.name}</span>
                            {wasActive && isSelected && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-green-100 text-green-700 rounded-full">
                                Active
                              </span>
                            )}
                            {wasActive && !isSelected && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-red-100 text-red-700 rounded-full">
                                Will Disable
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-500">{item.category}</div>
                        </td>
                        <td className="p-3.5 text-sm text-gray-600">₺{item.price.toFixed(2)}</td>
                        <td className="p-3.5">
                          <div className="relative" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="number"
                              min="10"
                              max="90"
                              disabled={!isSelected}
                              value={settings.discount}
                              onChange={(e) =>
                                updateItemSetting(item.id, 'discount', Number(e.target.value))
                              }
                              className={`w-full px-2.5 py-1.5 border rounded-lg text-sm ${
                                isSelected
                                  ? 'border-gray-300 bg-white focus:ring-2 focus:ring-orange-500'
                                  : 'border-transparent bg-transparent text-gray-400'
                              }`}
                            />
                          </div>
                        </td>
                        <td className="p-3.5 text-sm font-bold text-green-600">₺{rescuePrice}</td>
                        <td className="p-3.5">
                          <div onClick={(e) => e.stopPropagation()}>
                            <input
                              type="number"
                              min="1"
                              placeholder="10"
                              disabled={!isSelected}
                              value={settings.quantity}
                              onChange={(e) =>
                                updateItemSetting(
                                  item.id,
                                  'quantity',
                                  e.target.value === '' ? '' : Number(e.target.value)
                                )
                              }
                              className={`w-full px-2.5 py-1.5 border rounded-lg text-sm ${
                                isSelected
                                  ? 'border-gray-300 bg-white focus:ring-2 focus:ring-orange-500'
                                  : 'border-transparent bg-transparent text-gray-400'
                              }`}
                            />
                          </div>
                        </td>
                        <td className="p-3.5">
                          <div onClick={(e) => e.stopPropagation()}>
                            <select
                              disabled={!isSelected}
                              value={settings.reason}
                              onChange={(e) =>
                                updateItemSetting(
                                  item.id,
                                  'reason',
                                  e.target.value as RescueReason
                                )
                              }
                              className={`w-full px-2 py-1.5 border rounded-lg text-xs ${
                                isSelected
                                  ? 'border-gray-300 bg-white focus:ring-2 focus:ring-orange-500'
                                  : 'border-transparent bg-transparent text-gray-400'
                              }`}
                            >
                              {RESCUE_REASONS.map((r) => (
                                <option key={r} value={r}>
                                  {RESCUE_REASON_LABELS[r]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {menuItems.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p>No available menu items found</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex flex-wrap justify-between items-center gap-3">
            <span className="text-sm text-red-600 font-medium">{error}</span>
            <div className="flex gap-3 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl hover:bg-white transition-colors text-sm font-medium"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="px-6 py-2 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-xl text-sm font-semibold hover:from-orange-600 hover:to-red-700 transition-all shadow-lg shadow-orange-500/20 disabled:opacity-50 flex items-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Save Rescue Menu ({selectedItems.size} Active)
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
